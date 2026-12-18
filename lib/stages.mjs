export const stages = [
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export function nextStage(current) {
  const i = stages.indexOf(current);
  return i < 0 ? undefined : stages[i + 1];
}
