# Submission notifications

The native `/submit` form now collects the submitter email (stored in **Submitted By** as `Name <email>`, and in the Airtable field named by `AIRTABLE_SUBMIT_EMAIL_FIELD` when that env var is set). A confirmation email can be sent from `/api/submit` later. This note does not implement that mail.

This note is a plan, not a product change. When the native form is not enabled, `/submit` still uses an embedded Airtable form. New rows land as drafts on **Public Art Map Live Sheet** for staff review. Submitters are not emailed when a record is created or published.

## What we want

When someone submits public art, they should hear that Creative Waco received it. Later, if the piece is approved and appears on the map, they should hear that too.

## (a) No-code: Airtable automations

The simplest path stays inside Airtable.

1. Add a real **Email** field for the submitter (see gaps below).
2. Create an automation **When a record is created**. Action: **Send email** to that Email field. Say thanks, that staff will review the row, and that approved art shows on [map.creativewaco.org](https://map.creativewaco.org).
3. Create a second automation **When a record matches conditions** (for example `status` becomes published). Action: **Send email** with a link to `/art/<slug>` once the slug exists.

**Limits.** Airtable “Send email” uses Airtable’s mailer, not `creativewaco.org`, unless the workspace is on a plan that supports a custom from-address. Daily send caps and branding can feel unlike Creative Waco. Templates are basic. There is no first-class unsubscribe flow for people who are not Airtable collaborators. Automations also fire for staff-created rows unless the trigger is scoped (for example only when the Email field is filled, or only records from the public form). Failed sends are easy to miss.

This option is enough for a first version if staff accept Airtable branding and send limits.

## (b) Code: webhook or automation script → this app → email provider

Keep Airtable as the source of truth. When a record is created, or when status becomes published, Airtable calls a new Next.js route such as `POST /api/submissions/notify`. That route:

- Checks a shared secret (header or query) so random callers cannot send mail.
- Loads the record (record id from the webhook) and reads the submitter email, title, and slug.
- Sends mail through a provider such as **Resend**.
- Returns quickly; Airtable retries on failure, so the handler must be safe to run twice (store “received email sent” / “approved email sent” flags on the record).

Airtable can trigger this with **When a record is created** / **When a record is updated**, then **Run a script** or a webhook. A script is useful if the base already has automations; a native webhook is simpler if the plan includes it.

This path gives Creative Waco branding, delivery logs, and two clear templates. It needs code, secrets, and monitoring.

## (c) What is missing today

- **A proper Email field.** The live table’s submitter contact is only **Submitted By**, a single-line text field (checked against the Airtable table schema on 2026-12-21; the table has no Email-type field). Free text cannot be trusted as an address. The form should require an **Email** field. `Submitted By` can stay as a name.
- **Verified sending domain.** For branded mail, add Resend (or similar) DNS records on **Creative Waco’s own Cloudflare** account for `creativewaco.org` (SPF, DKIM, and usually a return-path / DMARC record). Do not use studio Cloudflare credentials for this client domain.
- **Provider API key** as a Vercel env var (Preview + Production). Never commit it.
- **Two templates:** “we received your submission” and “your artwork is on the map,” with the public URL when a slug exists.
- **Consent and unsubscribe wording** on the form and in both emails (why we are writing, how to ask us to stop). Public-art follow-up is transactional, but people still need a clear way to opt out of further mail.
- **Spam protection** on the form (Airtable already has some; a custom API would also need rate limits and the shared secret). Do not send mail to addresses that fail a basic email check.

Also missing: a stable “published” signal. Confirm the field staff actually flip when a draft goes live (`status` or the published view) before wiring the second email.

## (d) Recommended order and effort

1. Add and require an **Email** field on the Airtable form; keep **Submitted By** as the name. **About 30–60 minutes.**
2. Turn on Airtable **Send email** for “record created” and “status published,” scoped to rows that have an email. Test with a staff address. **About half a day,** including copy.
3. If branding or send limits are a problem, verify `creativewaco.org` in Resend on Creative Waco Cloudflare, add the API key in Vercel, and build the notify route plus two templates. **About 1–2 days,** including retries, idempotency flags, and a dry-run with staff inboxes.
4. Add form copy for consent, then watch the first real submissions for bounces and empty emails. **A few hours.**

Start with the Airtable automation. Move to the coded path only if Creative Waco needs mail from its own domain or more control than Airtable provides.
