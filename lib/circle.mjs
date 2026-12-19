import { check } from "./commerce.mjs";
export const tiers = [
  ["Member", 0],
  ["Gold", 500000],
  ["Platinum", 1500000],
  ["Black", 3000000],
];
export function tierFor(spend) {
  const current = tiers.findLastIndex(([, min]) => spend >= min);
  const next = tiers[current + 1];
  return {
    tier: tiers[current]?.[0] ?? "Member",
    next: next?.[0] ?? null,
    remaining: next ? next[1] - spend : 0,
  };
}
export const earned = (net) => Math.floor(Math.max(0, net) / 5000);
export const limitFor = (balance, subtotal) =>
  Math.max(0, Math.min(balance, Math.floor(subtotal / 500)));
export async function balance(tx, memberId) {
  const totals = await tx.circleEntry.aggregate({
    where: { memberId },
    _sum: { points: true, spend: true },
  });
  return { points: totals._sum.points || 0, spend: totals._sum.spend || 0 };
}
export async function enabled(tx) {
  return !!(await tx.circleSettings.findUnique({ where: { id: 1 } }))
    ?.redemption;
}
export async function rewardSaving(tx, owner, points, subtotal, coupon) {
  if (points === undefined || points === 0) return 0;
  check(
    Number.isSafeInteger(points) &&
      points > 0 &&
      owner?.verifiedAt &&
      owner.role === "CUSTOMER",
    "Check your Circle membership and points.",
  );
  check(!coupon, "Use a coupon or Circle points per order.");
  check(await enabled(tx), "Redemption is paused.");
  const account = await balance(tx, owner.id);
  check(
    points <= limitFor(account.points, subtotal),
    "Points exceed your balance or the 20% order limit. Refresh your bag.",
  );
  return points * 100;
}
export function restored(points, refunded, total, cancelled) {
  if (cancelled || refunded >= total) return points;
  return Math.floor((points * refunded) / total);
}

// Called in the same transaction that changes payment, delivery, cancellation or refund state.
export async function syncCircle(tx, orderId) {
  const o = await tx.purchase.findUnique({ where: { id: orderId } });
  if (!o?.userId) return;
  const memberId = o.userId;
  const member = await tx.circleMember.findUnique({
    where: { userId: memberId },
  });
  if (!member || member.joinedAt > o.createdAt) return;
  const rows = await tx.circleEntry.findMany({ where: { orderId } });
  const add = (key, kind, points, spend = 0, recipient = memberId) =>
    tx.circleEntry.create({
      data: {
        id: key + ":" + orderId,
        memberId: recipient,
        orderId,
        kind,
        points,
        spend,
      },
    });
  const cancelled = o.status === "CANCELLED";
  const debit = rows.find((r) => r.kind === "Redeemed");
  if (debit && (cancelled || o.refunded)) {
    const previous = rows
      .filter((r) => r.kind === "Restored")
      .reduce((n, r) => n + r.points, 0);
    const due =
      restored(-debit.points, o.refunded, o.totalPaise, cancelled) - previous;
    if (due > 0)
      await add(
        "restore-" + (cancelled ? "cancel" : o.refunded),
        "Restored",
        due,
      );
  }
  if (!o.paidAt || !o.deliveredAt || cancelled) return;
  const net = o.totalPaise - o.refunded;
  const credits = rows.filter(
    (r) => r.kind === "Purchase" || r.kind === "Refund",
  );
  const spend = credits.reduce((n, r) => n + r.spend, 0);
  const points = credits.reduce((n, r) => n + r.points, 0);
  if (net !== spend) {
    await add(
      "net-" + o.refunded,
      credits.length ? "Refund" : "Purchase",
      earned(net) - points,
      net - spend,
    );
  }
  if (!member.sponsorId) return;
  const sponsor = await tx.circleMember.findUnique({
    where: { userId: member.sponsorId },
  });
  if (net >= 50000 && !member.referralOrder && sponsor) {
    const claimed = await tx.circleMember.updateMany({
      where: { userId: memberId, referralOrder: null },
      data: { referralOrder: orderId },
    });
    if (claimed.count) {
      await add("welcome", "Welcome bonus", 25);
      await add("invite", "Referral bonus", 25, 0, member.sponsorId);
    }
  }
  if (
    net < 50000 &&
    member.referralOrder === orderId &&
    !rows.some((r) => r.kind === "Welcome reversal")
  ) {
    await add("welcome-back", "Welcome reversal", -25);
    if (sponsor)
      await add("invite-back", "Referral reversal", -25, 0, member.sponsorId);
  }
}
