import { z } from "zod";
import { env, nativeSubmitFormEnabled } from "@/lib/env";

export const SUBMIT_CATEGORIES = [
  "Murals",
  "Sculptures",
  "Fountains",
  "Other",
] as const;

export type SubmitCategory = (typeof SUBMIT_CATEGORIES)[number];

export const WACO_LAT_MIN = 31.2;
export const WACO_LAT_MAX = 31.9;
export const WACO_LNG_MIN = -97.5;
export const WACO_LNG_MAX = -96.8;

const MIN_SUBMIT_MS = 3000;
const RATE_LIMIT_MAX = 5;
const UPLOAD_SLOTS_RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const NOTES_MAX = 255;

const rateHits = new Map<string, number[]>();
const uploadSlotsRateHits = new Map<string, number[]>();

const optionalTrimmed = (max: number) =>
  z.preprocess((val) => {
    if (val == null) return undefined;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(max).optional());

const optionalNumber = z.preprocess((val) => {
  if (val == null || val === "") return undefined;
  if (typeof val === "number") return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    return Number.isFinite(n) ? n : val;
  }
  return val;
}, z.number().finite().optional());

export const uploadSlotsSchema = z.object({
  count: z.coerce.number().int().min(1).max(5),
  company: z.string().optional(),
});

export const submitFormSchema = z.object({
  relationship: z.enum(["own", "found"], {
    error: "Choose whether you made it or found it.",
  }),
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(120, "Name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .max(254, "Email must be 254 characters or fewer.")
    .refine((value) => z.email().safeParse(value).success, "Enter a valid email."),
  phone: z.preprocess((val) => {
    if (val == null) return undefined;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(40, "Phone must be 40 characters or fewer.").optional()),
  title: z
    .string()
    .trim()
    .min(1, "Enter a title.")
    .max(200, "Title must be 200 characters or fewer."),
  artist: z.preprocess((val) => {
    if (val == null) return undefined;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(200, "Artist must be 200 characters or fewer.").optional()),
  year: z.preprocess((val) => {
    if (val == null) return undefined;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(32, "Year must be 32 characters or fewer.").optional()),
  category: z.preprocess((val) => {
    if (val == null || val === "") return undefined;
    return val;
  }, z.enum(SUBMIT_CATEGORIES).optional()),
  address: z
    .string()
    .trim()
    .min(1, "Enter a street address, cross streets, or a description of the spot.")
    .max(500, "Location must be 500 characters or fewer."),
  latitude: optionalNumber,
  longitude: optionalNumber,
  description: z.preprocess((val) => {
    if (val == null) return undefined;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(4000, "Description must be 4000 characters or fewer.").optional()),
  submissionId: z.uuid({ error: "Upload your photos again." }),
  photoUrls: z
    .array(z.string().min(1))
    .min(1, "Add at least one photo.")
    .max(5, "Add at most 5 photos."),
  from: optionalTrimmed(200),
  consent: z.literal(true, {
    error: "Please confirm we may contact you and show approved photos.",
  }),
  company: z.string().optional(),
  startedAt: z.coerce.number().finite(),
});

export type SubmitFormInput = z.infer<typeof submitFormSchema>;

export type SubmitFieldErrors = Record<string, string>;

export function jsonSubmitError(
  error: string,
  status = 400,
  fieldErrors?: SubmitFieldErrors,
) {
  return Response.json(
    fieldErrors && Object.keys(fieldErrors).length > 0
      ? { ok: false, error, fieldErrors }
      : { ok: false, error },
    { status },
  );
}

export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function consumeRateLimit(
  hits: Map<string, number[]>,
  ip: string,
  max: number,
): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= max) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

/** Best-effort in-memory limit: 5 submissions per 10 minutes per IP per instance. */
export function consumeSubmitRateLimit(ip: string): boolean {
  return consumeRateLimit(rateHits, ip, RATE_LIMIT_MAX);
}

/** Best-effort in-memory limit: 10 upload-slot requests per 10 minutes per IP per instance. */
export function consumeUploadSlotsRateLimit(ip: string): boolean {
  return consumeRateLimit(uploadSlotsRateHits, ip, UPLOAD_SLOTS_RATE_LIMIT_MAX);
}

export function honeypotFilled(company: unknown): boolean {
  return typeof company === "string" && company.trim() !== "";
}

export function submittedTooFast(startedAt: number): boolean {
  return Date.now() - startedAt < MIN_SUBMIT_MS;
}

function cloudName(): string {
  return process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
}

export function isAllowedSubmissionPhotoUrl(
  url: string,
  submissionId: string,
): boolean {
  const cloud = cloudName();
  if (!cloud || !submissionId) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.hostname !== "res.cloudinary.com") return false;
  const prefix = `/${cloud}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return false;
  return parsed.pathname.includes(`/submissions/${submissionId}/`);
}

export function coordsInWacoBounds(
  lat: number | undefined,
  lng: number | undefined,
): { latitude?: number; longitude?: number } {
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return {};
  }
  if (
    lat < WACO_LAT_MIN ||
    lat > WACO_LAT_MAX ||
    lng < WACO_LNG_MIN ||
    lng > WACO_LNG_MAX
  ) {
    return {};
  }
  return { latitude: lat, longitude: lng };
}

export function fieldErrorsFromZod(error: z.ZodError): SubmitFieldErrors {
  const out: SubmitFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key !== "string" || out[key]) continue;
    out[key] = issue.message || "Check this field.";
  }
  return out;
}

function clipNotes(value: string): string {
  if (value.length <= NOTES_MAX) return value;
  return value.slice(0, NOTES_MAX);
}

export function buildSubmissionNotes(input: {
  relationship: "own" | "found";
  phone?: string;
  from?: string;
  submittedAt: string;
}): string {
  const kind = input.relationship === "own" ? "own work" : "found piece";
  const parts = [`Map form`, kind];
  if (input.phone) parts.push(`phone: ${input.phone}`);
  if (input.from) parts.push(`from: ${input.from}`);
  parts.push("consent: yes");
  parts.push(input.submittedAt);
  return clipNotes(parts.join(" · "));
}

export type AirtableSubmitFieldSet = {
  fields: Record<string, unknown>;
  optionalFieldNames: string[];
};

export function buildAirtableSubmitFields(
  input: SubmitFormInput,
): AirtableSubmitFieldSet {
  const artist =
    input.artist?.trim() ||
    (input.relationship === "own" ? input.name : undefined);
  const { latitude, longitude } = coordsInWacoBounds(
    input.latitude,
    input.longitude,
  );
  const submittedAt = new Date().toISOString();

  const fields: Record<string, unknown> = {
    Title: input.title,
    status: "Draft",
    Address: input.address,
    "Submitted By": `${input.name} <${input.email}>`,
    Image: input.photoUrls.map((url) => ({ url })),
    notes: buildSubmissionNotes({
      relationship: input.relationship,
      phone: input.phone,
      from: input.from,
      submittedAt,
    }),
  };
  const optionalFieldNames: string[] = [];

  if (input.year) fields.Year = input.year;
  if (typeof latitude === "number") fields.Latitude = latitude;
  if (typeof longitude === "number") fields.Longitude = longitude;
  if (artist) fields.Artist = artist;
  if (input.description) fields.Description = input.description;
  if (input.category) fields.Category = input.category;

  const emailField = env.AIRTABLE_SUBMIT_EMAIL_FIELD();
  if (emailField) {
    fields[emailField] = input.email;
    optionalFieldNames.push(emailField);
  }

  const consentField = env.AIRTABLE_SUBMIT_CONSENT_FIELD();
  if (consentField) {
    fields[consentField] = true;
    optionalFieldNames.push(consentField);
  }

  return { fields, optionalFieldNames };
}

export function stripOptionalAirtableFields(
  fields: Record<string, unknown>,
  optionalFieldNames: string[],
): Record<string, unknown> {
  if (optionalFieldNames.length === 0) return { ...fields };
  const next = { ...fields };
  for (const name of optionalFieldNames) {
    delete next[name];
  }
  return next;
}

export function unknownAirtableFieldName(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as {
      error?: { type?: string; message?: string } | string;
    };
    const error = parsed.error;
    const type = typeof error === "string" ? error : error?.type;
    if (type !== "UNKNOWN_FIELD_NAME") return null;
    const message = typeof error === "object" ? (error.message ?? "") : "";
    const match = message.match(/Unknown field name:\s*"([^"]+)"/i);
    return match?.[1] ?? "";
  } catch {
    return null;
  }
}

type AirtableCreateFetch = typeof fetch;

async function postAirtableCreate(
  url: string,
  token: string,
  fields: Record<string, unknown>,
  fetchImpl: AirtableCreateFetch,
): Promise<Response> {
  return fetchImpl(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ typecast: true, fields }),
  });
}

export async function createDraftArtworkRecord(
  fieldSet: AirtableSubmitFieldSet,
  fetchImpl: AirtableCreateFetch = fetch,
): Promise<{ ok: true } | { ok: false }> {
  const { fields, optionalFieldNames } = fieldSet;

  if (env.SUBMIT_DRY_RUN()) {
    console.info("[submit] dry-run Airtable payload", { fields });
    return { ok: true };
  }

  const token = env.AIRTABLE_SUBMIT_TOKEN();
  const baseId = env.AIRTABLE_BASE_ID();
  const table = env.AIRTABLE_TABLE();
  if (!token || !baseId || !table) {
    console.error("[submit] Airtable write is not configured.");
    return { ok: false };
  }

  const url = `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`;

  let res: Response;
  try {
    res = await postAirtableCreate(url, token, fields, fetchImpl);
  } catch (error) {
    console.error("[submit] Airtable create request failed:", error);
    return { ok: false };
  }

  if (res.ok) return { ok: true };

  const body = await res.text().catch(() => "");
  const unknownField = unknownAirtableFieldName(body);
  const canRetryUnknownField =
    res.status === 422 &&
    unknownField !== null &&
    optionalFieldNames.length > 0;

  if (!canRetryUnknownField) {
    console.error("[submit] Airtable create failed:", res.status, body);
    return { ok: false };
  }

  console.warn(
    `[submit] Airtable does not know field ${unknownField || "(unnamed)"}`,
  );

  const retryFields = stripOptionalAirtableFields(fields, optionalFieldNames);
  let retryRes: Response;
  try {
    retryRes = await postAirtableCreate(url, token, retryFields, fetchImpl);
  } catch (error) {
    console.error("[submit] Airtable create request failed:", error);
    return { ok: false };
  }

  if (!retryRes.ok) {
    const retryBody = await retryRes.text().catch(() => "");
    console.error(
      "[submit] Airtable create failed:",
      retryRes.status,
      retryBody,
    );
    return { ok: false };
  }

  return { ok: true };
}

export function submitApiUnavailableResponse() {
  if (!nativeSubmitFormEnabled()) {
    return jsonSubmitError("Submissions are temporarily unavailable.", 503);
  }
  return null;
}
