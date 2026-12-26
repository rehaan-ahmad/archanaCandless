# 09 · Protection and policies

## Local identity adapter

Local previews use the private per-run code described in the [README](../README.md).
The Worker configuration contains the code digest. The sign-in request stays on loopback. Sign-in consumes a challenge that lasts two minutes.
The local Worker limits attempts in memory. Use a shared limiter before production.
Authenticated owner requests require a current grant. The server checks the origin and CSRF token for cookie-based writes.
Use the Google checks below before any non-local access. Never deploy the local code adapter.

## Identities and private links

Use Google Identity Services for the owner. Verify the signed ID token on the server.
Check the audience, issuer, expiry, nonce and verified email. Match the configured owner subject.
Do not depend on email text sent from the browser. Deny access if the owner list is empty.
Issue a random session token. Save only its digest. Rotate it after sign-in.
Use Secure, HttpOnly and SameSite cookies. Restrict them to the issuing host.
Set an 8-hour session limit and a 30-minute idle limit for the owner.
Require a valid origin and CSRF token on state changes that use cookies.
Revoke on logout and owner removal. Require a fresh identity check before a refund.

Generate a random 32-byte tracking token. Store only the digest and order scope.
Expire it after 30 minutes. Exchange it once for a short read-only session.
Use a deliberate POST to consume a link. A mail scanner must not consume it on GET.
Disable third-party scripts on the status page. Set Referrer-Policy to no-referrer.
Send buyer documents as attachments. Require an owner session for private document lookup. Verify the order ID at every read.

## Data handling

- Keep secrets in Worker secrets and Apps Script properties. Use distinct test credentials.
- Store no card numbers, UPI PINs or banking credentials. Use the provider checkout.
- Log order references, event IDs, states and trace IDs only. Redact request bodies and tokens.
- Use parameterised SQL and schema validation. Escape all values in HTML, email and PDF templates.
- Accept only approved image types. Check the actual file signature, size and dimensions.
- Set an initial limit of 5 MB per photo. Use bounded display variants. Remove unnecessary metadata.
- Bind upload signatures to owner access, the correct folder and a short validity period.
- Accept a PDF, JPEG or PNG for private evidence. Restrict access to the assigned order.
- Use fixed provider hosts for tracking and payment URLs. Reject untrusted redirects.
- Limit checkout, status-link and login attempts. Return a retry time. Avoid account-discovery messages.
- Allow only required script, image, frame and connection origins. Test the policy with Razorpay in test mode.
- Protect private responses from caching. Keep analytics off checkout and private pages.
- Back up relevant data to restricted storage. Test recovery before launch.

## Owner policy worksheet

Use this table to prepare the public pages. Replace every missing value before live sales.
A policy template alone cannot establish legal compliance.

| Page | Owner supplies | Check |
|---|---|---|
| Contact | Legal business name, address, service email, support hours and complaint contact | Provide a complaint reference and a way to check progress. |
| Delivery | Order start, 14-day limit, separate charge process, service check and delay remedy | Match checkout, quote, confirmation and receipt. |
| Cancellations and returns | Production cutoff, defects, wrong items, delays, return postage and refund route | Preserve applicable buyer rights. |
| Privacy | Data collected, purpose, providers, retention, contact and correction process | Remove unnecessary fields. Explain email and address use. |
| Terms | Price disclosure, approval, personalisation, payment stages and complaint process | Confirm the buyer can review the terms before payment. |
| Tax and receipts | Registration status, required tax fields and invoice numbering | Obtain professional review where necessary. |
| Product details | Actual materials, net quantity, relevant manufacturer details and care information | Verify all required labels and claims. |

Create a retention schedule for orders, transaction evidence, messages, audit records and backups.
Check the current merchant agreement and statutory requirements before deletion.
Remove expired sessions and unused tracking tokens on schedule. Do not delete records under dispute.
If a secret leaks, revoke it. Rotate dependent values. Review events and record the response.

[Return to the build kit](../README.md)
