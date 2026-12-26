# 07 · Razorpay and delivery

Use Razorpay Standard Checkout for the product payment. Use a Razorpay Payment Link for postage collected by the store.
Do not implement another gateway. The owner can record a payment made directly to a courier.

## Live decision on shipping

The owner requests a separate charge after packing. Use this process in development.
Do not publish courier rates, coverage lists or a public delivery calculator.

Rule 7(1)(e) of the Indian e-commerce rules addresses the total price and its components.
It includes delivery and postage. A notice alone may be insufficient. See [official sources](13-sources.md).
Obtain a decision on disclosure before collecting live payments. Record it in document 12.

**Test copy** — “Shipping costs extra. We will weigh the packed parcel and email the courier charge before dispatch.”

Show the notice in the bag and before the product payment. Display “Product amount due today”.
Do not describe this as the complete delivered price.
If a complete price is necessary before commitment, use a private quotation process.
Collect an unpaid request. Confirm the full delivered price privately. Obtain agreement before payment.
In this alternative, include shipping in the approved total. Suppress the second payment request.
This alternative needs owner approval and a separate contract change. Never switch silently.

## Payment states

Maintain a separate record for each purpose. Keep order, shipment, refund and email states independent.

| Event | Required condition | Result |
|---|---|---|
| Checkout | Current product revisions and valid options | Create `awaiting_payment`. Save the amount. |
| Product captured | Match the stored provider order, amount, currency and purpose | Set `awaiting_confirmation`. Set the deadline once. Queue two notices. |
| Owner confirms | Product payment captured. No cancellation or refund in progress. | Set `confirmed`. Issue one receipt. |
| Owner starts work | Confirmed order | Set `making`. |
| Parcel packed | Production complete | Set `packed`. Record weight and dimensions. |
| Shipping request | Packed order and current quote | Keep `packed`. Set the shipment to `requested`. |
| Shipping settled | Captured payment or verified direct evidence | Mark shipping `paid`. |
| Handover | Paid shipment, courier receipt and tracking reference | Set `dispatched`. Email the tracking information. |
| Delivery verified | Dispatched order | Set `delivered`. Record the actual date. |
| Decline or cancellation | Owner records the reason | Stop production. Cancel active links. Reconcile each charge. |

## Product checkout

1. Calculate the price from the published revision on the server.
2. Validate the policy acceptance and ordering status.
3. Reserve a local order and payment intent.
4. Create the Razorpay order for the product amount in paise. Use INR.
5. Store the provider order ID. Return the public checkout fields.
6. Start Standard Checkout with the provider order ID and public key ID.
7. Send the returned identifiers and signature to the Worker.
8. Verify the signature with the server's stored order ID and the returned payment ID.
9. Fetch the provider payment. Match its order ID, amount, currency and captured state.
10. Apply the same reconciliation function used by the webhook.

Use the official signature procedure. Use a maintained verification library or Web Crypto.
Use the key secret for Checkout. Use a separate webhook secret for webhook requests.
Never accept a browser success message as proof of payment.
If the payment is authorised only, wait for capture. Confirm the capture settings in test mode.
If the browser closes, let the signed event finish the operation.

## Webhook and refund handling

Verify `X-Razorpay-Signature` against the exact raw HTTP body before parsing JSON.
Reject invalid signatures. Deduplicate by `x-razorpay-event-id` and by the financial record.
Handle `payment.captured`, `order.paid`, `payment.failed`, `payment_link.paid` and refund events.
Ignore a late failure for an already captured payment. Save unknown valid events for review without sensitive payloads.
Acknowledge only after a durable write. Retry transient errors. Reconcile missing events from the provider API.
If the provider reports a payment for a cancelled link, flag it. Never release a second shipment.

For refunds, identify the original payment and available balance. Record the reason and operator.
Reserve the refund amount before the provider call. Include pending refunds when checking the balance.
Mark a refund complete only after provider verification. Keep the original receipt.
Issue a separate refund record. Refer courier-direct refunds to that courier.
Require manual review of a second capture for the same purpose. Never count it as shipping.

## Processing charges

Use a provider-approved customer fee only where the account and payment method permit it.
Check whether the feature applies separately to Standard Checkout and Payment Links.
Disclose the fee before authorisation. Record the provider's breakdown. Reconcile the exact buyer debit.
Do not add a fixed percentage in browser code. Do not add an extra fee if Razorpay already collects one.
If the account has no approved method, set the separate fee to zero. Ask the owner to accept the cost arrangement.
Never use a postage adjustment to recover an unrelated processing charge.

## Courier calculation

Collect the sender PIN, recipient address and PIN, packed grams, outside dimensions and required service.
Include the box, padding, wrapping and inserts in gross weight.
Use the provider's current calculator or written quote. Follow its rounding and dimensional rules.
If the provider uses volumetric weight, record the applicable divisor and billable weight.
Do not apply one carrier's divisor to another. Record the exact quoted amount and included taxes.
Keep the calculation private. Use India Post first. Compare fallback transit times if necessary.

Use a quote before booking when no invoice exists. Label the file accurately.
If payment goes through the store, issue one fixed-amount link. Disable partial payments.
Set the order reference and quote revision. Record the link ID and expiry.
Verify a paid link through the provider before changing the shipment state.
For direct payment, require a supported courier process. Verify the transaction with the courier.
Record the payment reference. A screenshot alone is insufficient.
For normal prepaid India Post service, collect the shipping payment before booking.
If the amount changes, cancel the unpaid link first. Obtain consent for the new amount.
If the buyer already paid, reconcile the difference. Never charge a saved payment method automatically.

## Delivery deadline

Use the date of product payment in India plus 14 calendar days. The deadline ends on that local date.
For example, a payment on 24 December 2026 is due by 7 January 2027.
Use a verified capture timestamp. Do not use the time of a later webhook retry. Reconcile delayed events.
Never start the clock again after confirmation, shipment or courier payment.
Aim to pack by day 6. Check courier transit time earlier. Reserve time for the second payment.
If a buyer delays payment, send a reminder and alert the owner. Do not extend the deadline automatically.
If the promise is at risk, contact the buyer. Record the agreed remedy and the original deadline.

[Return to the build kit](../README.md)
