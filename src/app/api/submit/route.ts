import {
  buildAirtableSubmitFields,
  clientIpFromRequest,
  consumeSubmitRateLimit,
  createDraftArtworkRecord,
  fieldErrorsFromZod,
  honeypotFilled,
  isAllowedSubmissionPhotoUrl,
  jsonSubmitError,
  submitApiUnavailableResponse,
  submittedTooFast,
  submitFormSchema,
} from "@/lib/airtable-submit";
import { env } from "@/lib/env";
import {
  buildConfirmationEmail,
  sendConfirmationEmail,
} from "@/lib/submit-confirmation-email";

export async function POST(request: Request) {
  const unavailable = submitApiUnavailableResponse();
  if (unavailable) return unavailable;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonSubmitError("Could not send your submission. Please try again.");
  }

  if (
    body &&
    typeof body === "object" &&
    honeypotFilled((body as { company?: unknown }).company)
  ) {
    return jsonSubmitError("Could not send your submission. Please try again.");
  }

  const parsed = submitFormSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFromZod(parsed.error);
    return jsonSubmitError(
      "Check the highlighted fields and try again.",
      400,
      fieldErrors,
    );
  }

  const data = parsed.data;

  if (submittedTooFast(data.startedAt)) {
    return jsonSubmitError("Please wait a moment and try sending again.");
  }

  for (const url of data.photoUrls) {
    if (!isAllowedSubmissionPhotoUrl(url, data.submissionId)) {
      return jsonSubmitError("Please upload your photos again.", 400, {
        photoUrls: "Please upload your photos again.",
      });
    }
  }

  const ip = clientIpFromRequest(request);
  if (!consumeSubmitRateLimit(ip)) {
    return jsonSubmitError(
      "Too many submissions from this device. Please wait a few minutes and try again.",
      429,
    );
  }

  const fieldSet = buildAirtableSubmitFields(data);
  const created = await createDraftArtworkRecord(fieldSet);
  if (!created.ok) {
    return jsonSubmitError(
      "Could not save your submission. Please try again.",
      500,
    );
  }

  const confirmation = buildConfirmationEmail({
    name: data.name,
    title: data.title,
    relationship: data.relationship,
    address: data.address,
    photoCount: data.photoUrls.length,
  });

  if (env.SUBMIT_DRY_RUN()) {
    console.info(
      `[submit] confirmation email: dry-run (mode=${env.SUBMIT_EMAIL_MODE()}) subject="${confirmation.subject}"`,
    );
  } else {
    try {
      const result = await sendConfirmationEmail({
        to: data.email,
        email: confirmation,
        idempotencyKey: `submission-${data.submissionId}`,
      });
      const reason = result.reason ? ` (${result.reason})` : "";
      console.info(`[submit] confirmation email: ${result.status}${reason}`);
    } catch {
      console.info("[submit] confirmation email: failed (unexpected error)");
    }
  }

  return Response.json({ ok: true });
}
