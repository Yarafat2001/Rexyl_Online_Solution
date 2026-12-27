import { config } from "@/lib/config";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

export type EmailResult = { provider: string; id?: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseFromHeader(raw: string): { name: string; email: string } {
  const match = /^(.*)<([^>]+)>$/.exec(raw.trim());
  if (match && match[2]) {
    return {
      name: (match[1] ?? "").trim().replace(/^"|"$/g, "") || "Rexyl Sourcing Desk",
      email: match[2].trim(),
    };
  }
  return { name: "Rexyl Sourcing Desk", email: raw.trim() || "sourcing@rexyl.net" };
}

/**
 * Converts a plain-text transactional email into a clean, branded Rexyl HTML
 * email with clickable action links so Gmail/Outlook deliver crisp formatting.
 */
function renderBrandedHtml(subject: string, text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n").map((line) => {
        const escaped = escapeHtml(line);
        const linked = escaped.replace(
          /(https?:\/\/[^\s<]+)/g,
          '<a href="$1" style="color:#d31826;font-weight:600;word-break:break-all;">$1</a>',
        );
        return linked;
      });
      return `<p style="margin:0 0 14px;line-height:1.6;color:#22252a;font-size:15px;">${lines.join("<br />")}</p>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f5f3ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #ddd6ca;border-top:4px solid #d31826;border-radius:8px;overflow:hidden;">
    <tr>
      <td style="padding:22px 28px 14px;border-bottom:1px solid #ece7de;">
        <div style="font-size:16px;font-weight:800;letter-spacing:0.04em;color:#14171a;">REXYL TEXTILE LTD.</div>
        <div style="font-size:12px;color:#6c737c;margin-top:2px;">${escapeHtml(subject)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px 12px;">
        ${paragraphs}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 28px 20px;background:#fbf8f2;border-top:1px solid #ece7de;font-size:12px;color:#6c737c;">
        Rexyl Sourcing Desk · Dhaka, Bangladesh · Reply directly or write to sourcing@rexyl.net
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Transactional email transport.
 *
 * Supported providers (configured via EMAIL_PROVIDER + EMAIL_API_KEY + EMAIL_FROM):
 *   • "resend"   — Resend API (recommended for custom domain & cloud deploys)
 *   • "brevo"    — Brevo Transactional API (great free tier, single verified sender)
 *   • "postmark" — Postmark Server API (enterprise transactional deliverability)
 *   • empty      — Structured console log for local development & automated tests
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  if (!message.to || !message.to.includes("@")) {
    throw new Error(`Invalid recipient: ${message.to || "(empty)"}`);
  }

  const provider = config.email.provider;
  const apiKey = config.email.apiKey;
  const html = message.html ?? renderBrandedHtml(message.subject, message.text);

  if (provider === "resend" && apiKey) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: config.email.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html,
        reply_to: message.replyTo,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Resend rejected the message (${response.status}): ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as { id?: string };
    return { provider: "resend", id: data.id };
  }

  if (provider === "brevo" && apiKey) {
    const sender = parseFromHeader(config.email.from);
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: html,
        ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Brevo rejected the message (${response.status}): ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as { messageId?: string };
    return { provider: "brevo", id: data.messageId };
  }

  if (provider === "postmark" && apiKey) {
    const response = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: {
        "X-Postmark-Server-Token": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        From: config.email.from,
        To: message.to,
        Subject: message.subject,
        TextBody: message.text,
        HtmlBody: html,
        ...(message.replyTo ? { ReplyTo: message.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Postmark rejected the message (${response.status}): ${(await response.text()).slice(0, 300)}`);
    }
    const data = (await response.json()) as { MessageID?: string };
    return { provider: "postmark", id: data.MessageID };
  }

  // Console provider: structured, single line, no PII beyond the recipient.
  console.info(
    JSON.stringify({
      level: "info",
      msg: "email.console",
      to: message.to,
      subject: message.subject,
      preview: message.text,
    }),
  );
  return { provider: "console" };
}

export function acknowledgmentEmail(input: { reference: string; buyerName: string; appUrl: string; token?: string; portalUrl?: string; portalPending?: boolean }): EmailMessage {
  return {
    to: "",
    subject: `Brief received — ${input.reference}`,
    text: [
      `Hello ${input.buyerName},`,
      "",
      `Thank you for your sourcing brief. Your reference is ${input.reference}.`,
      "",
      "A named Rexyl coordinator will review it and reply in writing. Our current response aim is two business days (Dhaka business hours, Sunday to Thursday).",
      input.token ? `You can view the status of your brief here: ${input.appUrl}/status/${input.token}` : "",
      input.portalPending
        ? "Your customer portal access is pending review by the Rexyl desk. Portal access will be emailed after Rexyl desk review."
        : input.portalUrl ? `Your secure customer portal is ready. Verify your email and open it here: ${input.portalUrl}` : "",
      "",
      "This is an automated acknowledgment. A person will follow up in writing.",
      "",
      "Rexyl Sourcing Desk",
      "sourcing@rexyl.net",
    ]
      .filter((line) => line !== "")
      .join("\n"),
  };
}

export function customerMagicLinkEmail(input: { name: string; url: string; expiresAt?: string; isVerification?: boolean }): EmailMessage {
  const firstName = input.name.split(" ")[0] || "there";
  return {
    to: "",
    subject: input.isVerification
      ? "Your Rexyl buyer portal is approved — complete your profile"
      : "Your Rexyl customer portal sign-in link",
    text: [
      `Hello ${firstName},`,
      "",
      input.isVerification
        ? "Your sourcing brief has been reviewed and your Rexyl customer portal access is now approved. Verify your email and complete your buyer profile using this single-use link:"
        : "Use this single-use link to sign in to your Rexyl customer portal:",
      input.url,
      "",
      input.expiresAt ? `This link expires at ${input.expiresAt}. It can only be used once.` : "This link can only be used once.",
      "If you did not request this link, you can ignore this email.",
      "",
      "Rexyl Sourcing Desk",
      "sourcing@rexyl.net",
    ].join("\n"),
  };
}

export function staffInvitationEmail(input: { name: string; role: string; inviterName?: string; url: string; expiresAt: string }): EmailMessage {
  const firstName = input.name.split(" ")[0] || "there";
  return {
    to: "",
    subject: "You are invited to join the Rexyl Sourcing Desk",
    text: [
      `Hello ${firstName},`,
      "",
      `${input.inviterName ?? "A Rexyl administrator"} has invited you to join the Rexyl Sourcing Desk as ${input.role}.`,
      "",
      `Accept the invitation and set your password using this single-use link: ${input.url}`,
      `This invitation expires at ${input.expiresAt}.`,
      "",
      "If you were not expecting this invitation, you can ignore this email.",
      "",
      "Rexyl Sourcing Desk",
      "sourcing@rexyl.net",
    ].join("\n"),
  };
}

export function needsInfoEmail(input: { reference: string; buyerName: string; reason: string; appUrl: string; token?: string }): EmailMessage {
  return {
    to: "",
    subject: `Information needed — ${input.reference}`,
    text: [
      `Hello ${input.buyerName},`,
      "",
      `We need a little more information before we can review ${input.reference}.`,
      "",
      input.reason,
      "",
      input.token ? `Reply or view the brief here: ${input.appUrl}/status/${input.token}` : "Reply to this email with the details.",
      "",
      "Rexyl Sourcing Desk",
      "sourcing@rexyl.net",
    ].join("\n"),
  };
}
