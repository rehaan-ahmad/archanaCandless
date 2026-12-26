# 06 · Data and HTTP contracts

Read [schema.sql](../contracts/schema.sql), [openapi.json](../contracts/openapi.json) and [examples.json](../contracts/examples.json) together.
The SQL file defines the initial tables. The HTTP file defines operations and request fields.
Implement the business checks below in the Worker. Validate the structured JSON fields at runtime.

## Values

Use random opaque IDs. Generate a separate unique order reference for support.
Use integer paise. ₹499.00 equals 49900 paise. Reject negative values and unsafe integers.
Use UTC for stored times. Convert to Asia/Kolkata for dates. Keep PIN codes as strings.
Use ISO 8601 for timestamps. Store the local delivery deadline as YYYY-MM-DD.
Store the product name, current revision, unit amount, selected values and exact label with each order.
An update to a product must never change an existing line.

## JSON fields

| Field | Structure |
|---|---|
| Product details | `name, description, categoryId, basePaise, photos[], groups[], attributes{}, featuredRank` |
| Photo | `publicId, version, alt, width, height, position`. Use the first image for the cover. |
| Group | `id, label, kind, required, choices[], maxChars, textPaise`. Kinds are `single`, `toggle` and `text`. |
| Choice | `id, label, extraPaise`. Give every choice a unique ID within the group. |
| Line selection | Map the group ID to a choice ID, a boolean or a text value. |
| Buyer | `name, email, phone, address1, address2, city, state, pin, instructions` |
| Snapshot | `productId, revision, name, basePaise, selections[], unitPaise, quantity, linePaise` |
| Shipping evidence | Provider, service, private file ID, reference, measured values and verified time |
| Content | Use a named section, version, structured text, permitted image IDs and internal links. |

Keep the settings in the reserved content section `store-settings`. Never expose it through the public content route.
For a toggle, use its single choice amount when true. For text, add the charge once for a non-empty value.
Count a selected option once per unit. Reject unknown, duplicate, disabled and incompatible selections.
Do not accept prices from a browser. Multiply the verified unit amount by the quantity.
Add the line totals. Use the approved fee method once. Store any tax component only from the approved tax policy.
Save the complete pricing breakdown. Return only public data from public routes.

## Data ownership

| Record | Write authority | Rule |
|---|---|---|
| Category, product revision, page | Owner | Publish a valid revision only. |
| Order and lines | Worker | Freeze the lines before creating a provider order. |
| Payment, refund | Worker after reconciliation | Keep provider identifiers unique. Never delete a captured payment. |
| Shipment | Owner and verified event handler | Keep one current quote. Preserve replaced quotes. |
| Receipt and mail | Confirmation service and mail script | Keep the issued version. Reuse its number on resend. |
| Session and tracking grant | Worker | Store digests only. Check scope and expiry on every request. |
| Audit | Worker | Append event type, actor, time and reference. Exclude sensitive values. |

## HTTP behaviour

Use a JSON envelope with `traceId` and `data` on success. Use the response fields below inside `data`.
For a list, return `items` and `nextCursor`. Set the last cursor to null.
For product details, return `id`, `slug`, `revision` and the published details.
For a price check, return `lines`, `productPaise`, `feePaise` and `currency`.
For status, return `reference`, `state`, `dueDate`, `paymentSummary`, `shipment` and `nextAction`.
For an owner change, return `id`, `version` and `state`. Add a receipt reference on confirmation.
For a queued task, return `jobId` and `state`. Never expose internal job data in public responses.
For a mail claim, return `jobs` with one lease token per item. Only the mail script can read these records.

Use the base path `/api/v1`. Read the audience and security fields for every operation.
Return JSON. Use a trace ID with each reply. Use an opaque cursor and 1–50 results for lists.
Return 201 for a created resource. Return 202 for a queued task. Return 200 for a verified replay.
Use 400 for bad syntax, 401 for missing identity and 403 for a forbidden action.
Use 404 for unknown public resources. Use 409 for a stale revision or an invalid transition.
Use 422 for field errors. Use 429 for a rate limit. Use 503 when a provider cannot confirm the result.
Return `{ "code":"PRICE_CHANGED", "message":"Review the new amount.", "traceId":"test-17" }` for a stale price.
Never return the provider secret or a raw provider error. Include field paths for correctable input errors.

## Retries and concurrent changes

1. Require an idempotency key for each charge, confirmation, refund and shipping request.
2. Bind the key to its operation, caller scope and request digest.
3. If the same key has different data, return 409.
4. If the operation finished, return its saved resource reference.
5. If it is pending, return its current status. Check the provider before another attempt.
6. Save the state transition, audit entry and queued work in one D1 batch.
7. Use a conditional update with the current revision. Guard dependent inserts with the same transition ID.
8. If a write fails, reconcile the state before you send external requests.

An external provider call cannot join a database batch. Save the intent first.
If the result is uncertain, hold the operation for reconciliation. Never repeat a financial operation on a timeout alone.

## Sample contract

```json
{
  "lines": [{"productId":"p01","revision":3,"quantity":2,"options":{"scent":"rose","label":"For Mira"}}],
  "buyer": {"name":"Test Buyer","email":"buyer@example.invalid","phone":"+919000000000","address1":"Test address","city":"Test city","state":"Delhi","pin":"110001"},
  "policyVersion":"test-1","accepted":true
}
```

A successful test checkout returns `data.reference`, `data.providerOrderId`, `data.amountPaise`, `data.currency` and `data.keyId`.
Return a short-lived order session cookie and a CSRF token. Require it for the checkout verification call.
Keep the receipt number absent until manual confirmation.

[Return to the build kit](../README.md)
