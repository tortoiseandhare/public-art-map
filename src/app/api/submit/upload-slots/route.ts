import { createImageDirectUploadSlot } from "@/lib/cloudinary";
import {
  newSubmissionId,
  submissionFolderFor,
} from "@/lib/submissions-admin";
import {
  clientIpFromRequest,
  consumeUploadSlotsRateLimit,
  honeypotFilled,
  jsonSubmitError,
  submitApiUnavailableResponse,
  uploadSlotsSchema,
} from "@/lib/airtable-submit";

export async function POST(request: Request) {
  const unavailable = submitApiUnavailableResponse();
  if (unavailable) return unavailable;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonSubmitError("Could not start photo upload. Please try again.");
  }

  const parsed = uploadSlotsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonSubmitError("Add 1 to 5 photos and try again.");
  }

  if (honeypotFilled(parsed.data.company)) {
    return jsonSubmitError("Could not start photo upload. Please try again.");
  }

  const ip = clientIpFromRequest(request);
  if (!consumeUploadSlotsRateLimit(ip)) {
    return jsonSubmitError(
      "Too many upload requests from this device. Please wait a few minutes and try again.",
      429,
    );
  }

  try {
    const submissionId = newSubmissionId();
    const submissionFolder = submissionFolderFor(submissionId);
    const slots = [];
    for (let i = 1; i <= parsed.data.count; i++) {
      const slot = createImageDirectUploadSlot({
        submissionFolder,
        photoBasename: `photo-${i}`,
      });
      slots.push({
        uploadUrl: slot.uploadUrl,
        fields: slot.fields,
        expectedPublicId: slot.expectedPublicId,
      });
    }

    return Response.json({ submissionId, slots });
  } catch (error) {
    console.error("[submit/upload-slots] Could not create upload slots:", error);
    return jsonSubmitError("Submissions are temporarily unavailable.", 503);
  }
}
