import nodemailer from "nodemailer";

export function mailConfig(env) {
  const origin = env.APP_ORIGIN;
  const resendKey = env.RESEND_API_KEY?.trim() || env.RESENDMAIL?.trim();
  const mode = env.MAIL_MODE || (resendKey ? "resend" : "smtp");
  if (mode === "local") {
    return /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin || "")
      ? { mode, origin }
      : null;
  }
  if (
    !origin?.startsWith("https://") ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !env.MAIL_FROM?.trim()
  )
    return null;

  const resend = mode === "resend";
  if (!resend && mode !== "smtp") return null;
  const host = resend ? "smtp.resend.com" : env.SMTP_HOST;
  const port = resend ? 465 : Number(env.SMTP_PORT || 465);
  const user = resend ? "resend" : env.SMTP_USER;
  const pass = resend ? resendKey : env.SMTP_PASSWORD;
  if (
    !host ||
    !user ||
    !pass?.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    return null;

  return {
    mode,
    origin,
    from: env.MAIL_FROM,
    options: {
      host,
      port,
      secure: port === 465 || port === 2465,
      requireTLS: true,
      auth: { user, pass },
      connectionTimeout: 10000,
      socketTimeout: 15000,
    },
  };
}

export async function sendAccountMail(
  config,
  { email, subject, text, eventId, unsubscribe },
  createTransport = nodemailer.createTransport,
) {
  if (!config?.options) throw new Error("External mail disabled");
  const transport = createTransport(config.options);
  await transport.sendMail({
    from: config.from,
    to: { address: email, name: "" },
    subject,
    text,
    ...(unsubscribe || (eventId && config.mode === "resend")
      ? {
          headers: {
            ...(eventId && config.mode === "resend"
              ? {
                  "Resend-Idempotency-Key":
                    (unsubscribe ? "campaign/" : "order/") + eventId,
                }
              : {}),
            ...(unsubscribe
              ? {
                  "List-Unsubscribe": "<" + unsubscribe + ">",
                  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                }
              : {}),
          },
        }
      : {}),
  });
}
