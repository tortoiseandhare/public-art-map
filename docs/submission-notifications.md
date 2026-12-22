# Submission notifications

After a successful native `/submit`, the app can email the person who sent the artwork. Sending is **off by default**. A second message, “your art is on the map,” is **not** built yet.

When the native form is not enabled, `/submit` still uses an embedded Airtable form. Those rows land as drafts on **Public Art Map Live Sheet** for staff review. The embed path does not send confirmation mail from this app.

## What is built

On a successful native submission, `POST /api/submit` writes one **Draft** row, then tries to send a short confirmation through **Resend**. The visitor still sees success if the email is skipped or fails. The handler awaits the send so a serverless function does not exit before Resend responds; the HTTP call is capped at 10 seconds.

Dry-run (`SUBMIT_DRY_RUN=1`, ignored when `VERCEL_ENV=production`) never calls Resend. It logs the confirmation subject instead.

### Switch: `SUBMIT_EMAIL_MODE`

| Value | Behavior |
|---|---|
| unset, `off`, or anything else | Skip send. Log `skipped (off)`. |
| `test` | Send only to `SUBMIT_EMAIL_TEST_TO`, and only if that address ends with `@resend.dev` (Resend sandbox inboxes). The real submitter address is never used. Any other test address skips with `test address not a resend.dev sandbox`. |
| `live` | Send to the submitter email from the form. |

The email is sent from and replies go to `josh@creativewaco.org` for now (`Creative Waco <josh@creativewaco.org>`). Override those with `SUBMIT_EMAIL_FROM` and `SUBMIT_EMAIL_REPLY_TO` if needed. `RESEND_API_KEY` is required to send; if it is missing, the send is skipped with `not configured`. `SUBMIT_EMAIL_REPLY_TO` is passed as Resend `reply_to`.

To turn mail on in production, create the Airtable Email field **Submitter email**, then set `RESEND_API_KEY` and `SUBMIT_EMAIL_MODE=live` in Vercel Production.

Each send uses idempotency key `submission-<submissionId>` so a retried request does not mail twice.

Logs never include the API key or the full recipient address. A failed Resend response logs the HTTP status and Resend error name only. The route logs one line: `[submit] confirmation email: <status>[ (<reason>)]`.

### Airtable field **Submitter email**

**Submitted By** still stores `Name <email>`. Native writes also set an Email-type field named **`Submitter email`** by default (`AIRTABLE_SUBMIT_EMAIL_FIELD` when unset). Set that env var to another field name, or to the literal string `off` to skip the write. The field is optional: if Airtable returns 422 `UNKNOWN_FIELD_NAME`, the create retries once without optional fields (email and consent), same as before.

Create the field in Airtable as type **Email** named **Submitter email** before turning mail on, so the address is stored in a real Email column.

### Confirmation copy

Subject: `Thanks for sending us "<title>"` (title truncated to 80 characters with an ellipsis).

The body greets the submitter by first name (or “there”), restates the title, whether they made it or found it, the location (truncated to 200 characters), and the photo count. It says Creative Waco reviews every submission before it shows on the map, that questions come as a reply to this email, and that approved work appears at https://map.creativewaco.org. It explains why the address received the message and asks the reader to reply if the submission was not theirs.

HTML is the same content with simple inline styles (about 560px wide, system fonts, no images, no tracking pixels). Interpolated values are HTML-escaped.

## Environment variables

| Variable | Role |
|---|---|
| `SUBMIT_EMAIL_MODE` | `off` (default), `test`, or `live`. |
| `RESEND_API_KEY` | Resend API key. Server only. Never commit it. |
| `SUBMIT_EMAIL_FROM` | From address. Default `Creative Waco <josh@creativewaco.org>`. Override by setting this env var. The domain must be verified in Resend for `live`. |
| `SUBMIT_EMAIL_REPLY_TO` | Reply-to address. Default `josh@creativewaco.org`. Override by setting this env var. |
| `SUBMIT_EMAIL_TEST_TO` | Required in `test` mode. Must be a `@resend.dev` sandbox inbox. |
| `AIRTABLE_SUBMIT_EMAIL_FIELD` | Airtable Email field. Default `Submitter email`. `off` skips the write. |

For branded mail, add Resend DNS records on **Creative Waco’s own Cloudflare** account for `creativewaco.org` (SPF, DKIM, and usually a return-path / DMARC record). Do not use studio Cloudflare credentials for this client domain. Put the API key in Vercel (Preview + Production).

## What is still not built

- The **“your art is on the map”** email after staff publish a draft. There is no webhook, no published-status trigger, and no second template.
- An Airtable automation that sends mail on create or publish.
- Unsubscribe / preference links beyond “reply and let us know.”
- Mail on the embedded Airtable form path.

Confirm which field staff flip when a draft goes live (`status` or the published view) before wiring the second email.
