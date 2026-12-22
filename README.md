## Public Art Map

Next.js app that renders:
- **Full map experience** at `/`
- **Artwork directory** at `/art` (search + category filter + sort)
- **Collections index** at `/collections` (search + open collection pages)
- **Collection map pages** at `/collections/[slug]` (fullscreen map + bottom carousel)
- **Waco Murals** at `/waco-murals` (SEO landing page + fullscreen map of all **Murals** category artworks; detail links preserve `cat=murals` map context)
- **SEO detail pages** at `/art/[slug]`
- **Public submission** intake at `/submit` (native form when `AIRTABLE_SUBMIT_TOKEN` or `SUBMIT_DRY_RUN=1` and Cloudinary are set; otherwise the **embedded Airtable form**). `SUBMIT_DRY_RUN` is ignored when `VERCEL_ENV=production`. Enabled by default; set `NEXT_PUBLIC_SUBMIT_ENABLED=false` to hide. Every artwork page links here; after submit the app goes to `/submit/thanks`
- **Embeddable map** at `/embed` (iframe-friendly; supports the same `cat/comm/coll/ymin/ymax/fs/art` query params as `/`; without `art=` it selects the first catalog artwork on load)
- **Webflow-safe artwork embeds** at `/embed/art/[slug]` (noindex + canonical to `/art/[slug]`)

Data can come from either:
- **Published Google Sheet CSV** (`DATA_PROVIDER=sheet`, default; no Google credentials required for reads)
- **Airtable API** (`DATA_PROVIDER=airtable`)

## Legacy URL redirects

The production app permanently redirects these legacy paths before filesystem routing:

| Legacy path | Canonical destination |
|---|---|
| `/utilities` | `/collections/utility-box-art` |
| `/art/art-center-waco` | `/collections/art-center-of-waco` |
| `/art/art-center-waco-5` | `/collections/art-center-of-waco` |
| `/art/art-center-waco-6` | `/collections/art-center-of-waco` |
| `/art/heart-of-texas` | `/art/heart-of-texas-wrap` |

These redirects use HTTP `301`, preserve incoming query parameters, and avoid redirect chains. Unverified artwork matches are intentionally not redirected to generic collection or homepage destinations.

## UI notes

- **Theming:** the app uses **Tailwind CSS v4**, **shadcn/ui** primitives, and a shared **semantic palette** (CSS variables in `src/app/globals.css`) so the floating panel, detail pages, embed shell, **map preview** card, and Mapbox **marker** chrome stay visually consistent.
- **Branding:** fixed **top-left** chrome ([Creative Waco](https://creativewaco.org/) logo + **Public Art Map**) via shared **`SiteBrandBar`** on the **home map**, **`/art/[slug]`**, and **404**; copy and root metadata titles read from **`src/lib/site.ts`**. On the map, the bar sits clear of the **left** list panel. **Embed** artwork pages show a header link to the full map using the same product name. The logo image is a plain **`<img>`** (Supabase-hosted asset).
- **Remote images:** artwork UI uses `next/image` with a **custom loader** (`src/lib/image-loader.ts`): **Airtable** and **Cloudinary** delivery URLs are fetched from their CDNs instead of Vercel’s `/_next/image` path where possible (fewer billed image transformations while keeping responsive `srcset`). Other HTTPS hosts still fall back to the built-in optimizer.
- **Home landing (`/`):** software-style intro (headline, short description, CTAs) above a **rounded-corner** map card. The interactive Mapbox map is optimized for performance:
  - **Desktop/tablet:** the interactive map mounts automatically.
  - **Mobile (narrow viewports):** the map loads on demand (tap **Explore the map** / **Tap to load map**); once loaded, the map switches into a **full-viewport** layout.
- **Artwork detail (`/art/[slug]`):** a **frosted, centered** card; the page **scrolls** when content is long. When `NEXT_PUBLIC_MAPBOX_TOKEN` and valid coordinates are set, a **Mapbox Static** map image of the **artwork’s location** is used as the full-page background, with a **dark** scrim; otherwise a **gradient** fallback. **View Transitions** animate between the map and the detail page (see `next.config.ts` and `src/app/globals.css`). **SEO:** `<title>` is **`{title} - {artist} - Waco Public Art Map`** (drops the artist segment when missing); **meta description** is built from **category**, **year**, and **description** (`src/lib/artwork-metadata.ts`). When submit is enabled, the card ends with **Know a piece that's missing?** and a **Submit public art** button to `/submit?from=<slug>`.
- **Collection SEO (`/collections/[slug]`):** titles use **`{Collection Name} Collection - Waco Public Art Map`** and descriptions are sourced from Airtable’s **`Public Art Map Collections`** table (with fallback text when description is missing).
- **Waco Murals SEO (`/waco-murals`):** title **`Waco Murals - Waco Public Art Map`**, keyword-focused description, structured data, and sitemap priority; copy lives in **`src/lib/waco-murals.ts`** (not the Airtable collections table).
- **Desktop:** the map is **fullscreen**, with the list panel **floating over** the map on the **left** (vertically centered, compact). With **no** artwork preview, the map **eases to `fitBounds`** on the current marker set (full sheet or filtered/search) using padding that leaves room for the panel. With a **narrowed** list and a **selected** row, URL **`art=`**, or the **auto-first** row after changing filters, the camera is driven by **`flyTo`** to that pin (wide **`fitBounds`** is skipped so the active artwork stays in view). After you **clear** the preview (**×** or empty map), the map **`fitBounds`** again to **all markers for the current filter**. Facet state follows the query string **without treating `art=` as a filter change**, so syncing the selected slug to the URL does not rebuild the list/map twice.
- **Mobile (narrow viewports):** **fullscreen map** with a **floating bottom sheet** (~30% of the viewport) for the panel. Same camera rules as desktop: **overview `fitBounds`** when nothing is selected, **`flyTo`** when a pin is selected (including narrowed lists), **overview again** after clearing the preview. **`art=`** tracks selection without re-running facet derivation for unrelated churn.
- **Search + filters:** the panel includes a **search bar** (refines map + list) and a toggle button that switches the panel between **Filters** and **List** modes (only one visible at a time). Filters include **category** (pill colors match map markers), **commission**, **collection**, and optional **year** range. **Active filters are reflected in the URL** (query keys `cat`, `comm`, `coll`, `ymin`, `ymax`, plus **`fs=1`** when the map is in full-viewport mode, and optional **`art=<slug>`** for the selected artwork) for sharing and browser history; opening a pasted link restores that state on first load. Facet values in the query string are compared case-insensitively, and **`+`** is treated like a space so encoded names (e.g. multi-word collections) still match the sheet.
- **Single-collection mode:** when exactly one **collection** chip is selected, the panel shows a short **Curated collection by** line and the **Creative Waco** logo under the list.
- **Collections routes:** `/collections` lists all collection groupings (with search), including a featured **Waco Murals** card linking to `/waco-murals`, plus thumbnails and descriptions on curated collection cards. `/collections/[slug]` opens a collection-first fullscreen map with a bottom artwork carousel, prev/next collection controls, detail links that preserve collection map context, and an inline-expandable collection description in the footer experience.
- **Exit fullscreen map:** when the map is expanded to full viewport, an **Exit map** button appears and **Escape** exits as well.
- Choosing an artwork from the list row (main hit target) or from a map dot opens a **preview card** (rendered above the map, with the **map area dimmed**) showing the title, **artist/year** (when available), an image preview that shows the **full photo** (no crop), and **Details →**. The card includes a small **arrow** pointing to the selected location, and the map camera keeps the selected dot aligned under it (smooth `flyTo`). Each row has a **Details** control that opens **`/art/[slug]`** with the same motion as choosing **Details →** in the preview. Artwork detail pages also include a **Nearby art** section (sorted by distance) to jump to nearby works; thumbnails show the **full photo** (no crop).
- Click empty map area to clear the preview selection.

## Sheet contract (columns)

Your Google Sheet must have a header row and (at minimum) these columns:

| Column | Required | Notes |
|---|---:|---|
| `slug` | no | URL-safe, unique. If omitted/blank, the app derives one from `title` (may change if the title changes). |
| `title` | yes | |
| `lat` | yes | decimal degrees |
| `lng` | yes | decimal degrees |
| `description` | no | plain text |
| `image` | no | https URL |
| `address` | no | |
| `category` | no | Map/list marker color; filterable on home |
| `artist` | no | Artwork detail **Artist** row (structured block) |
| `year` | no | Artwork detail **Year** row + filterable range on home |
| `Commissioned By` | no | Shown under **Placement** → Commission |
| `Collection` | no | Shown under **Placement** → Collection |
| `URL` / `link` / `website` | no | **Website →** link in the **map popup** when valid https URL (not rendered on the detail card) |
| `image_id` | no | Use with **`NEXT_PUBLIC_ARTWORK_IMAGE_URL_TEMPLATE`** if no direct image URL column |

Invalid rows (missing required fields / invalid coords) are skipped. Runtime geocoding fallback is disabled, so coordinates must be present in your source data.

The CSV parser also accepts common variants like `latitude`/`longitude` and `name` (as `title`). Column headers are matched case-insensitively after normalizing spaces.

## Airtable contract (locked schema)

When `DATA_PROVIDER=airtable`, lock your Airtable table to these field names for read + admin edit compatibility:

`slug`, `title`, `lat`, `lng`, `description`, `image`, `address`, `category`, `artist`, `year`, `commission`, `collection`, `externalUrl`, `image_id`.

Notes:
- `slug` should be unique.
- `lat`/`lng` should be Number fields.
- `image` can be a URL field (preferred) or an Attachment field (attachments are read by URL).
- Optional moderation workflow: add `status` and use `AIRTABLE_VIEW` to filter published records.
- Collection metadata table: `Public Art Map Collections` is used for collection descriptions/SEO copy and to resolve Airtable linked-record collection names.

## Submission form

`/submit` uses Creative Waco’s own form when the native path is enabled. The browser asks `/api/submit/upload-slots` for signed Cloudinary uploads (1–5 photos, folder `…/submissions/<submissionId>`), posts each file directly to Cloudinary, then `POST /api/submit` creates one **Draft** row on **Public Art Map Live Sheet**. Reads still use the read-only `AIRTABLE_API_TOKEN`. Writes use **`AIRTABLE_SUBMIT_TOKEN`** (write-scoped). Required Cloudinary vars: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (`CLOUDINARY_FOLDER` defaults to `public-art-map`).

- **`SUBMIT_DRY_RUN=1`:** the API validates the payload, logs it with `console.info` (no secrets), skips the Airtable create, and still returns success. Use this on previews. It never applies in production (`VERCEL_ENV=production`): the flag is treated as off, and a `console.warn` is logged once if it is set there.
- **Fallback:** if `AIRTABLE_SUBMIT_TOKEN` is unset and dry-run is off (or Cloudinary is incomplete), `/submit` keeps the embedded Airtable form.
- **Email field:** **Submitted By** stores `Name <email>`. Native writes also fill Airtable Email field **`AIRTABLE_SUBMIT_EMAIL_FIELD`** (default **`Submitter email`**). Set that env var to **`off`** to skip the Email field write. If Airtable returns 422 `UNKNOWN_FIELD_NAME` for an optional field (consent or email), the create retries once without those optional fields and logs the unknown field name only.
- **Confirmation email:** after a successful native save, the API can send a Resend confirmation to the submitter. **`SUBMIT_EMAIL_MODE`** defaults to **`off`**. **`test`** sends only to **`SUBMIT_EMAIL_TEST_TO`** when that address ends with `@resend.dev`. **`live`** sends to the submitter. For now the email is sent from and replies go to **`josh@creativewaco.org`** (**`Creative Waco <josh@creativewaco.org>`**), overridable with **`SUBMIT_EMAIL_FROM`** and **`SUBMIT_EMAIL_REPLY_TO`**. Needs **`RESEND_API_KEY`**. To enable on Vercel Production, set **`RESEND_API_KEY`** and **`SUBMIT_EMAIL_MODE=live`**, and add the Airtable Email field **`Submitter email`**. Skip or send failure never changes the success response. Dry-run does not call Resend. The “your art is on the map” email is not built yet. See [`docs/submission-notifications.md`](docs/submission-notifications.md).
- **Consent:** every successful native submission has contact consent. The API writes checkbox **`true`** to **`AIRTABLE_SUBMIT_CONSENT_FIELD`** (default **`Contact consent`**). Set that env var to **`off`** to skip the checkbox. Notes always include `consent: yes` before the timestamp. If Airtable returns 422 `UNKNOWN_FIELD_NAME` for an optional field (consent or email), the create retries once without those optional fields and logs the unknown field name only.

After a successful send, the form opens `/submit/thanks`. `?from=<slug>` is preserved for the back link.

## Environment variables

Create `.env.local`:

```bash
NEXT_PUBLIC_SITE_URL="https://map.creativewaco.org"
# Optional read provider switch: `sheet` (default) or `airtable`
# DATA_PROVIDER="sheet"
SHEET_CSV_URL="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
# Airtable read provider (required only when DATA_PROVIDER=airtable)
# AIRTABLE_API_TOKEN="pat..."
# AIRTABLE_BASE_ID="appXXXXXXXXXXXXXX"
# AIRTABLE_TABLE="Artworks"
# AIRTABLE_VIEW="Published"
NEXT_PUBLIC_MAPBOX_TOKEN="pk.XXXX"

# Optional (defaults to the Creative Waco Mapbox Studio style when unset)
NEXT_PUBLIC_MAPBOX_STYLE_URL="mapbox://styles/..."
# Seconds between data refetches (ISR). Use 0 for no cache on sheet CSV (always fresh).
# Airtable reads floor 0 → 300s (never no-store); see env.AIRTABLE_REVALIDATE_SECONDS().
REVALIDATE_SECONDS="300"
# NEXT_PUBLIC_ARTWORK_IMAGE_URL_TEMPLATE="https://cdn.example.com/img/{id}.webp"
# NOTE: `/embed/*` uses `Content-Security-Policy: frame-ancestors *` (any site may iframe embed routes).

# Optional (scripts only): Cloudinary migration
# CLOUDINARY_CLOUD_NAME="..."
# CLOUDINARY_API_KEY="..."
# CLOUDINARY_API_SECRET="..."
# CLOUDINARY_FOLDER="public-art-map"

# Native /submit form: write-scoped Airtable token + Cloudinary. SUBMIT_DRY_RUN=1 skips the Airtable create (ignored when VERCEL_ENV=production).
# AIRTABLE_SUBMIT_TOKEN=
# AIRTABLE_SUBMIT_EMAIL_FIELD=Submitter email
# AIRTABLE_SUBMIT_CONSENT_FIELD=Contact consent
# SUBMIT_DRY_RUN=1
# Confirmation email (Resend). Default off. test sends only to a @resend.dev sandbox.
# SUBMIT_EMAIL_MODE=off
# RESEND_API_KEY=
# Optional overrides. Unset or empty defaults to Creative Waco <josh@creativewaco.org> / josh@creativewaco.org.
# SUBMIT_EMAIL_FROM="Creative Waco <josh@creativewaco.org>"
# SUBMIT_EMAIL_REPLY_TO=josh@creativewaco.org
# SUBMIT_EMAIL_TEST_TO=
# If the native form is not enabled, /submit falls back to the embedded Airtable form.
# Optional legacy submission APIs: SUBMISSIONS_PREPARE_SECRET; Cloudinary; SHEET_ID +
# GOOGLE_SERVICE_ACCOUNT_JSON + Submissions tab (see scripts/submissions-sheet-header-row.csv) for
# POST /api/submissions/prepare|finalize if you use that pipeline outside the public page.
# Optional: SHEET_SUBMISSIONS_RANGE='Submissions'!A:Z

# Admin UI: password login; required to use /admin and /api/admin/* (except /api/admin/auth).
# ADMIN_PASSWORD="your-secret"

# Submit is on by default. Set false to disable /submit (redirects to /) and hide Submit CTAs.
# NEXT_PUBLIC_SUBMIT_ENABLED=false
```

Notes:

- `NEXT_PUBLIC_SITE_URL` is used to build absolute URLs (OpenGraph/Twitter images, canonical URLs, `robots.txt`, `sitemap.xml`). In production it falls back to `https://map.creativewaco.org` when unset (and on Vercel will also use `VERCEL_URL`).
- When `DATA_PROVIDER=airtable`, artwork reads are served from Airtable (paginated API fetch via `src/lib/airtable-client.ts`, optional `AIRTABLE_VIEW` filter). List reads use Next fetch revalidation + `unstable_cache`, and `getArtworks()` is request-deduped with React `cache()`. `REVALIDATE_SECONDS=0` still means always-fresh **sheet** CSV; for Airtable it floors to **300s**.

## Admin + API

- **Admin** routes require **`ADMIN_PASSWORD`**: sign in at `/admin/login` (HTTP-only session cookie). **Middleware** blocks `/admin` and `/api/admin/*` without a valid session (**`/api/admin/auth`** is public for login/logout). The admin layout includes a small top **nav** (Map, Art, optional Submit, Admin).
- Admin page: `http://localhost:3000/admin` — **Public submissions** (rows loaded from the Google Sheet **Submissions** tab when Sheets API credentials are configured) and **Map info viewer** (browse/search artwork data in admin; map writes are disabled).
- Submit flow (**on by default**; disable with **`NEXT_PUBLIC_SUBMIT_ENABLED=false`**): `http://localhost:3000/submit` shows a short intro and either the **native submission form** or the **embedded Airtable** fallback (see [Submission form](#submission-form)). Artwork pages link to `/submit?from=<slug>`; when that slug is a published artwork, `/submit` offers **← Back to** that artwork’s title. After a successful send, the app opens **`/submit/thanks`**. That page is **noindex** and shows a confirmation. If the Airtable embed is in use and redirects inside the iframe, a small client helper lifts the thanks URL to the top window; set that form’s redirect to `https://map.creativewaco.org/submit/thanks`. When submit is disabled, `/submit` and `/submit/thanks` redirect to `/`. Embed routes keep submit CTAs off. After a successful native submit, a confirmation email can go out through Resend when **`SUBMIT_EMAIL_MODE`** is `test` or `live` (default **`off`**); skip or send failure still returns success. The “your art is on the map” email is not built yet; see [`docs/submission-notifications.md`](docs/submission-notifications.md). **`POST /api/submissions/prepare`** / **`POST /api/submissions/finalize`** remain available for a **legacy** Cloudinary + Google Sheet submission pipeline (configure Cloudinary, `SUBMISSIONS_PREPARE_SECRET`, and sheet credentials if you call those routes); they are **not** used by the public `/submit` page.
- Health check: `http://localhost:3000/api/health`
- Artworks JSON: `http://localhost:3000/api/artworks`
- Single artwork JSON: `http://localhost:3000/api/artworks/<slug>`
- `POST /api/admin/sheet-row` is disabled (returns `410`) because admin map writes are turned off.

### Cloudinary server routes (scripts + integrations)

These are **not** linked from `/admin` by default but remain available for uploads and tooling (scoped to `CLOUDINARY_FOLDER` when set). Requires Cloudinary credentials server-side.

- Upload (convert + upload): `POST /api/admin/cloudinary`
- List library: `GET /api/admin/cloudinary/library`

The artworks endpoint supports:

- `?q=<text>`: case-insensitive substring search across common fields
- `?category=<Category>`: exact category match (case-insensitive)
- `?limit=<n>`: cap results (max 10,000)

## Webflow embed

Use an Embed element:

```html
<iframe
  src="https://map.creativewaco.org/embed?fs=1"
  style="width:100%;height:700px;border:0;"
  loading="lazy"
  referrerpolicy="no-referrer-when-downgrade"
></iframe>
```

Notes:

- `/embed/*` routes send `Content-Security-Policy: frame-ancestors *` so **any** parent origin can iframe embed routes (**clickjacking risk** — intentional for widest embed compatibility).

- To deep link to a selected artwork, include `art=<slug>` in the query string.
- With **no** `art=` (and no facet/year share params), `/embed` loads with the **first artwork** in the list selected so the iframe shows a map preview immediately.
- To embed a single artwork detail page, use `/embed/art/<slug>`.

## Dev

Use **pnpm** for installs (`pnpm-lock.yaml` is committed). Do not commit `package-lock.json` (ignored); mixing npm + pnpm lockfiles can break deterministic installs on CI/Vercel.

```bash
pnpm dev
```

Visit `http://localhost:3000`.

## Troubleshooting

- **Vercel install / dependency mismatch**: ensure Vercel installs with **pnpm** (this repo sets `"packageManager"` in `package.json`) and that `pnpm-lock.yaml` is present and **committed whenever `package.json` dependencies change** — otherwise `pnpm install --frozen-lockfile` (common on CI/Vercel) fails. Avoid reintroducing a root `package-lock.json` from `npm install`.
- **Build error about two pages resolving to the same path**: ensure there is only one route for each path (for example, don’t keep a parallel route group like `/(site)` defining `art/[slug]` alongside `src/app/art/[slug]`).
- **Build error about `@tailwindcss/postcss` missing**: run `pnpm install` so `tailwindcss`, `@tailwindcss/postcss`, and `postcss` are present; keep `postcss.config.mjs` at the repo root (Tailwind v4 uses the PostCSS plugin).
- **Vercel shows “This page couldn’t load”**: make sure `NEXT_PUBLIC_MAPBOX_TOKEN` is set in Vercel Environment Variables (Preview + Production as needed). A missing token causes Mapbox GL JS to throw on load and the app won’t render.

## Deploy (Vercel)

- Add a domain like `map.creativewaco.org` in Vercel.
- Set the env vars above in Vercel (Production + Preview if desired).
- Enable **Web Analytics** in the Vercel project (the app includes `@vercel/analytics/next` in the root layout).
- Root-level Lighthouse, PageSpeed, and audit screenshot artifacts are excluded from deployment uploads through `.vercelignore`; the local audit files are retained.

## Scripts (image migration)

These scripts help migrate externally-hosted images to Cloudinary. They require the Cloudinary env vars in `.env.local` (or your shell) and write CSV output files at the repo root.

### Download Google Drive photos (requires login)

Downloads private (non-public) Google Drive image links from your sheet by using OAuth (you’ll log in once; the token is cached locally).

- Create a Google Cloud OAuth Client (**Desktop app**) and download the JSON to `scripts/google/credentials.json` (this repo ignores it).
- Then run:

```bash
SHEET_ID="your-sheet-id" \
SHEET_RANGE="Sheet1!A:Z" \
IMAGE_COLUMN="Image URL" \
TITLE_COLUMN="Title" \
pnpm download:drive-photos
```

Output goes to `downloads/drive-photos/` and reruns skip already-downloaded files (tracked in `scripts/google/download-manifest.json`).

### MapHub → Cloudinary

Uploads `image_url` values from `maphub-image-urls.csv` directly (Cloudinary fetches the remote URL).

```bash
node scripts/migrate-maphub-to-cloudinary.mjs maphub-image-urls.csv
```

Output: `cloudinary-image-urls.csv`

### Google Drive → Cloudinary (macOS)

Downloads Google Drive `drive.google.com/file/d/...` URLs from your published sheet, then uploads to Cloudinary. Large/HEIC images may be converted via `sips` (macOS).

```bash
node scripts/migrate-drive-to-cloudinary.mjs
```

Output: `gdrive-cloudinary-image-urls.csv`

### Web-ready pipeline (pnpm)

See `package.json` for full script names. Typical flow: download Drive assets → generate web-ready images → upload to Cloudinary (optionally refresh sheet references).

```bash
pnpm download:drive-photos
pnpm images:web-ready
pnpm cloudinary:upload-web-ready
```

### Sheet env smoke test

```bash
pnpm test:sheet
```

Loads `.env.local` when present and checks published CSV access, optional Apps Script reachability, and read-only Sheets API access when service-account env is set.
