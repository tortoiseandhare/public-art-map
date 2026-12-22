import { env } from "@/lib/env";

const TITLE_MAX = 80;
const ADDRESS_MAX = 200;
const SEND_TIMEOUT_MS = 10_000;
const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export type ConfirmationEmailInput = {
  name: string;
  title: string;
  relationship: "own" | "found";
  address: string;
  photoCount: number;
};

export type ConfirmationEmailContent = {
  subject: string;
  text: string;
  html: string;
};

export type SendConfirmationEmailResult = {
  status: "sent" | "skipped" | "failed";
  reason?: string;
};

function firstNameFrom(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || "there";
}

function truncateTitle(title: string): string {
  if (title.length <= TITLE_MAX) return title;
  return `${title.slice(0, TITLE_MAX - 1).trimEnd()}…`;
}

function truncateAddress(address: string): string {
  if (address.length <= ADDRESS_MAX) return address;
  return address.slice(0, ADDRESS_MAX);
}

function photoLabel(photoCount: number): string {
  return `${photoCount} photo${photoCount === 1 ? "" : "s"}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailDomain(address: string): string {
  const at = address.lastIndexOf("@");
  if (at < 0 || at === address.length - 1) return "(unknown)";
  return address.slice(at + 1).toLowerCase();
}

export function buildConfirmationEmail(
  input: ConfirmationEmailInput,
): ConfirmationEmailContent {
  const firstName = firstNameFrom(input.name);
  const titleForSubject = truncateTitle(input.title);
  const address = truncateAddress(input.address);
  const relationshipLine =
    input.relationship === "own"
      ? "It's great to see your work."
      : "Thanks for spotting it.";
  const kindLine =
    input.relationship === "own" ? "Your own work" : "A piece you found";
  const photos = photoLabel(input.photoCount);

  const subject = `Thanks for sending us "${titleForSubject}"`;

  const text = [
    `Hi ${firstName},`,
    "",
    `Thanks for sending "${input.title}" to the Waco Public Art Map. ${relationshipLine}`,
    "",
    "What you sent:",
    `- ${kindLine}`,
    `- Where: ${address}`,
    `- ${photos}`,
    "",
    "What happens next: someone at Creative Waco reviews every submission before it shows on the map. If we have a question, we'll reply to this email. Once it's approved, you'll find it at https://map.creativewaco.org.",
    "",
    "Thanks for helping map Waco's public art.",
    "Creative Waco",
    "",
    "You're getting this because this address was used on map.creativewaco.org/submit. If that wasn't you, just reply and let us know.",
  ].join("\n");

  const html = [
    `<div style="max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#222222;">`,
    `<p>Hi ${escapeHtml(firstName)},</p>`,
    `<p>Thanks for sending "${escapeHtml(input.title)}" to the Waco Public Art Map. ${escapeHtml(relationshipLine)}</p>`,
    `<p>What you sent:</p>`,
    `<ul>`,
    `<li>${escapeHtml(kindLine)}</li>`,
    `<li>Where: ${escapeHtml(address)}</li>`,
    `<li>${escapeHtml(photos)}</li>`,
    `</ul>`,
    `<p>What happens next: someone at Creative Waco reviews every submission before it shows on the map. If we have a question, we'll reply to this email. Once it's approved, you'll find it at <a href="https://map.creativewaco.org">https://map.creativewaco.org</a>.</p>`,
    `<p>Thanks for helping map Waco's public art.<br>Creative Waco</p>`,
    `<p>You're getting this because this address was used on map.creativewaco.org/submit. If that wasn't you, just reply and let us know.</p>`,
    `</div>`,
  ].join("");

  return { subject, text, html };
}

async function resendErrorName(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      name?: unknown;
      error?: { name?: unknown } | string;
    };
    if (typeof body.name === "string" && body.name.trim()) return body.name;
    if (
      body.error &&
      typeof body.error === "object" &&
      typeof body.error.name === "string" &&
      body.error.name.trim()
    ) {
      return body.error.name;
    }
  } catch {
    // Ignore parse failures; status is enough.
  }
  return "(unknown)";
}

export async function sendConfirmationEmail(
  params: {
    to: string;
    email: ConfirmationEmailContent;
    idempotencyKey: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<SendConfirmationEmailResult> {
  const mode = env.SUBMIT_EMAIL_MODE();
  if (mode === "off") {
    return { status: "skipped", reason: "off" };
  }

  let to = params.to.trim();
  if (mode === "test") {
    const testTo = env.SUBMIT_EMAIL_TEST_TO().trim();
    if (!testTo.toLowerCase().endsWith("@resend.dev")) {
      return {
        status: "skipped",
        reason: "test address not a resend.dev sandbox",
      };
    }
    to = testTo;
  }

  const apiKey = env.RESEND_API_KEY().trim();
  const from = env.SUBMIT_EMAIL_FROM().trim();
  if (!apiKey || !from) {
    return { status: "skipped", reason: "not configured" };
  }

  const replyTo = env.SUBMIT_EMAIL_REPLY_TO().trim();
  const payload: Record<string, unknown> = {
    from,
    to: [to],
    subject: params.email.subject,
    text: params.email.text,
    html: params.email.html,
  };
  if (replyTo) payload.reply_to = replyTo;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetchImpl(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": params.idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted =
      (error instanceof Error && error.name === "AbortError") ||
      controller.signal.aborted;
    console.error(
      `[submit] confirmation email request failed for domain ${emailDomain(to)}:`,
      aborted ? "timeout" : "request failed",
    );
    return {
      status: "failed",
      reason: aborted ? "timeout" : "request failed",
    };
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const errorName = await resendErrorName(res);
    console.error(
      "[submit] confirmation email send failed:",
      res.status,
      errorName,
    );
    return { status: "failed", reason: `status ${res.status}` };
  }

  return { status: "sent" };
}
