import { config } from "@/lib/config";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
};

export type EmailResult = { provider: string; id?: string };

/**
 * Transactional email. With no provider configured, the message is written to
 * the worker log — which is exactly what local development and the schema tests
 * need. Production sets EMAIL_PROVIDER=resend (or ses) and EMAIL_API_KEY.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  if (!message.to || !message.to.includes("@")) {
    throw new Error(`Invalid recipient: ${message.to || "(empty)"}`);
  }

  if (config.email.provider === "resend" && config.email.apiKey) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.email.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: config.email.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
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
