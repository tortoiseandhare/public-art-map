function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() ? value : undefined;
}

function normalizeOrigin(raw: string): string {
  // Keep only scheme + host (+ port). Also strips trailing slash.
  try {
    return new URL(raw).origin;
  } catch {
    // Allow passing bare domains like "map.creativewaco.org"
    const withScheme = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
    return new URL(withScheme).origin;
  }
}

/**
 * Public `/submit` + home submit CTA. **Default on** (no Vercel env required).
 * Set `NEXT_PUBLIC_SUBMIT_ENABLED` to `false` or `0` to disable and redirect `/submit` → `/`.
 * Safe in client components (only reads `NEXT_PUBLIC_*`).
 */
export function isSubmitPublicArtEnabled(): boolean {
  const v = optional("NEXT_PUBLIC_SUBMIT_ENABLED");
  if (v === "false" || v === "0") return false;
  return true;
}

function cloudinarySubmitConfigured(): boolean {
  return Boolean(
    optional("CLOUDINARY_CLOUD_NAME") &&
      optional("CLOUDINARY_API_KEY") &&
      optional("CLOUDINARY_API_SECRET"),
  );
}

let warnedProductionSubmitDryRun = false;

/** `SUBMIT_DRY_RUN=1` never applies when `VERCEL_ENV === "production"`. */
function submitDryRunEnabled(): boolean {
  if (optional("SUBMIT_DRY_RUN") !== "1") return false;
  if (process.env.VERCEL_ENV === "production") {
    if (!warnedProductionSubmitDryRun) {
      warnedProductionSubmitDryRun = true;
      console.warn(
        "[submit] SUBMIT_DRY_RUN is set on production and is ignored.",
      );
    }
    return false;
  }
  return true;
}

/**
 * Native `/submit` form + `/api/submit*`. True when Cloudinary credentials are
 * set and either `AIRTABLE_SUBMIT_TOKEN` is present or `SUBMIT_DRY_RUN=1`
 * (dry-run is ignored in production).
 * When false, `/submit` falls back to the embedded Airtable form.
 */
export function nativeSubmitFormEnabled(): boolean {
  if (!cloudinarySubmitConfigured()) return false;
  if (submitDryRunEnabled()) return true;
  return Boolean(optional("AIRTABLE_SUBMIT_TOKEN"));
}

export const env = {
  /** `sheet` (default) or `airtable` for artwork read source. */
  DATA_PROVIDER: (): "sheet" | "airtable" =>
    optional("DATA_PROVIDER") === "airtable" ? "airtable" : "sheet",
  NEXT_PUBLIC_SITE_URL: () =>
    normalizeOrigin(
      optional("NEXT_PUBLIC_SITE_URL") ??
        (process.env.VERCEL_ENV === "production"
          ? // Prefer the custom domain for canonical URLs on production.
            // (VERCEL_URL is the deployment *.vercel.app URL.)
            optional("VERCEL_PROJECT_PRODUCTION_URL") ?? "https://map.creativewaco.org"
          : // Vercel provides VERCEL_URL as "<project>.vercel.app" (no scheme)
            optional("VERCEL_URL") ??
            (process.env.NODE_ENV === "production"
              ? "https://map.creativewaco.org"
              : "http://localhost:3000")),
    ),
  SHEET_CSV_URL: () => optional("SHEET_CSV_URL") ?? "",
  AIRTABLE_API_TOKEN: () => optional("AIRTABLE_API_TOKEN") ?? "",
  AIRTABLE_BASE_ID: () => optional("AIRTABLE_BASE_ID") ?? "",
  AIRTABLE_TABLE: () => optional("AIRTABLE_TABLE") ?? "Artworks",
  AIRTABLE_VIEW: () => optional("AIRTABLE_VIEW") ?? "",
  NEXT_PUBLIC_MAPBOX_TOKEN: () => optional("NEXT_PUBLIC_MAPBOX_TOKEN") ?? "",
  /**
   * Mapbox Studio default for this app. Override with `NEXT_PUBLIC_MAPBOX_STYLE_URL` (e.g. on Vercel).
   * https://studio.mapbox.com
   */
  NEXT_PUBLIC_MAPBOX_STYLE_URL: () =>
    optional("NEXT_PUBLIC_MAPBOX_STYLE_URL") ??
    "mapbox://styles/joshrizzocw/cmodpjicm00bv01scddibghqk",
  /** If true, attempt to geocode address when lat/lng missing. */
  GEOCODE_MISSING_COORDS: () => {
    const raw = optional("GEOCODE_MISSING_COORDS");
    if (!raw) return false;
    return raw === "1" || raw.toLowerCase() === "true" || raw.toLowerCase() === "yes";
  },
  /** 0 = fetch CSV on every request (no Next.js fetch cache). */
  REVALIDATE_SECONDS: () => {
    const raw = process.env.REVALIDATE_SECONDS;
    if (!raw) return 300;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 300;
    if (parsed === 0) return 0;
    return parsed > 0 ? parsed : 300;
  },
  /**
   * Revalidate window for Airtable API reads.
   * Same as `REVALIDATE_SECONDS`, but floors `0` to **300** so Airtable never uses
   * `cache: "no-store"` (sheet CSV may still honor `0`).
   */
  AIRTABLE_REVALIDATE_SECONDS: (): number => {
    const seconds = env.REVALIDATE_SECONDS();
    return seconds === 0 ? 300 : seconds;
  },
  EMBED_ALLOWED_ORIGINS: () =>
    (process.env.EMBED_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),

  /** Google Sheet ID (from the spreadsheet URL). Required for admin row updates. */
  SHEET_ID: () => optional("SHEET_ID") ?? "",
  /**
   * Same tab/range as scripts (e.g. `'Live Sheet'!A:Z`). Must include header row + data.
   */
  SHEET_ADMIN_RANGE: () =>
    optional("SHEET_ADMIN_RANGE") ?? "'Live Sheet'!A:Z",
  /** Tab/range for public submission rows (`append` after finalize). Header row required. */
  SHEET_SUBMISSIONS_RANGE: () =>
    optional("SHEET_SUBMISSIONS_RANGE") ?? "'Submissions'!A:Z",
  /** Full JSON for a Google Cloud service account that has Editor access to the sheet. */
  GOOGLE_SERVICE_ACCOUNT_JSON: () =>
    optional("GOOGLE_SERVICE_ACCOUNT_JSON") ?? "",
  /** Apps Script URL for sheet row updates (used when SHEET_ID / GOOGLE_SERVICE_ACCOUNT_JSON incomplete). */
  SHEET_EDIT_API_URL: () => optional("SHEET_EDIT_API_URL") ?? "",
  /** Token your Apps Script validates (sent only server-side in the POST body). */
  SHEET_EDIT_API_TOKEN: () => optional("SHEET_EDIT_API_TOKEN") ?? "",

  /** Plain password for `/admin` UI + `/api/admin/*`. Set in production (e.g. Vercel). */
  ADMIN_PASSWORD: () => optional("ADMIN_PASSWORD") ?? "",
  /**
   * Public `/submit` + home submit CTA. **Default on** (no env needed on Vercel).
   * Set `NEXT_PUBLIC_SUBMIT_ENABLED` to `false` or `0` to disable and redirect `/submit` → `/`.
   */
  submitPublicArtEnabled: () => isSubmitPublicArtEnabled(),
  nativeSubmitFormEnabled: () => nativeSubmitFormEnabled(),
  AIRTABLE_SUBMIT_TOKEN: () => optional("AIRTABLE_SUBMIT_TOKEN") ?? "",
  /**
   * Airtable Email field for the submitter address.
   * Unset → `"Submitter email"`. Literal `"off"` skips the field write.
   */
  AIRTABLE_SUBMIT_EMAIL_FIELD: () => {
    const raw = optional("AIRTABLE_SUBMIT_EMAIL_FIELD");
    if (!raw) return "Submitter email";
    if (raw === "off") return "";
    return raw;
  },
  /**
   * Airtable checkbox field for submitter contact consent.
   * Unset → `"Contact consent"`. Literal `"off"` skips the checkbox write.
   */
  AIRTABLE_SUBMIT_CONSENT_FIELD: () => {
    const raw = optional("AIRTABLE_SUBMIT_CONSENT_FIELD");
    if (!raw) return "Contact consent";
    if (raw === "off") return "";
    return raw;
  },
  SUBMIT_DRY_RUN: () => submitDryRunEnabled(),
  /**
   * Confirmation email after a native `/submit`. Unset or any value other
   * than `test` / `live` → `"off"`.
   */
  SUBMIT_EMAIL_MODE: (): "off" | "test" | "live" => {
    const raw = optional("SUBMIT_EMAIL_MODE")?.trim().toLowerCase();
    if (raw === "test" || raw === "live") return raw;
    return "off";
  },
  RESEND_API_KEY: () => optional("RESEND_API_KEY") ?? "",
  /**
   * From address for the submit confirmation email.
   * Unset or empty → `"Creative Waco <josh@creativewaco.org>"`.
   * Set `SUBMIT_EMAIL_FROM` to override.
   */
  SUBMIT_EMAIL_FROM: () =>
    optional("SUBMIT_EMAIL_FROM") ?? "Creative Waco <josh@creativewaco.org>",
  /**
   * Reply-to address for the submit confirmation email.
   * Unset or empty → `"josh@creativewaco.org"`.
   * Set `SUBMIT_EMAIL_REPLY_TO` to override.
   */
  SUBMIT_EMAIL_REPLY_TO: () =>
    optional("SUBMIT_EMAIL_REPLY_TO") ?? "josh@creativewaco.org",
  SUBMIT_EMAIL_TEST_TO: () => optional("SUBMIT_EMAIL_TEST_TO") ?? "",
};
