# 12 · Release and operation

## Owner record

Complete these fields in a private project record. Do not put credentials here.
Use `OPEN`, `APPROVED` or `BLOCKED`. Add a date and evidence for each decision.

| Item | Initial state | Evidence to collect |
|---|---|---|
| Product range, photographs, licences and claims | OPEN | Approved catalogue |
| Business and tax details | OPEN | Approved receipt and invoice wording |
| Shipping price disclosure and payment stages | OPEN | Reviewed checkout copy and agreed process |
| Late payment, late delivery and refund policy | OPEN | Public terms and private procedure |
| Processing fees for each method | OPEN | Provider approval or a documented zero separate fee |
| Dispatch location and courier options | OPEN | Service check and test parcel |
| Sender and owner identity | OPEN | Successful restricted sign-in and test receipt |
| Production addresses and Razorpay activation | OPEN | Provider acceptance of the actual site and configuration |
| Privacy, retention and support | OPEN | Approved pages and complaint procedure |
| End-to-end tests and restoration | OPEN | Redacted test log and restore report |

## Configure staging

1. Create separate free staging resources. Set local and staging environments to test mode.
2. Create the D1 database. Bind it to the Worker as `DB`.
3. Apply numbered migrations to staging. Compare the resulting tables with the approved schema.
4. Set Worker configuration from the sample. Store secrets through the provider's secret controls.
5. Set up the two Pages projects. Use the repository root as the build context.
6. Build each site with its npm workspace. Publish only `apps/store/dist` or `apps/owner/dist`.
7. Bind both API proxies to the Worker. Route only `/api/*` through each Pages Function.
8. Add single-page application routing. Test reloads on product, checkout and owner detail pages.
9. Register the exact owner origin with Google. Configure the client ID and verified owner subject.
10. Set up restricted Cloudinary uploads. Test the cover image and responsive variants.
11. Create a private Drive folder. Give only the mail script owner the necessary access.
12. Configure the script properties. Set the time trigger. Test the message queue with an approved test inbox.
13. Set the test key pair and webhook secret. Configure the public endpoint `/api/v1/hooks/razorpay`.
14. Select the payment, link and refund events in document 07. Check signatures and duplicate handling.
15. Run the acceptance tests. Save a redacted report. Verify quota use.

## Release procedure

1. Review all open owner decisions. Keep live payment off until applicable decisions are complete.
2. Confirm that each service still offers the selected free plan.
3. Create isolated production resources. Never copy staging transactions into production.
4. Back up existing data. Apply compatible migrations first.
5. Deploy the Worker. Deploy the owner dashboard. Deploy the store with new orders paused.
6. Configure separate production credentials, origins, webhook secret and sender.
7. Disable sample content, fake payments and test authentication.
8. Check direct navigation, sign-in, private links, product publication and policy pages.
9. Enable live payments only for an authorised launch. Open orders after the final check.
10. Reconcile the first live order against Razorpay and the receipt record.

## Routine operation

| Interval | Procedure |
|---|---|
| Each workday | Review paid orders, deadlines, open payment links, queued email and refund exceptions. |
| Each shipment | Confirm measurements, reference, invoice, payment, handover and tracking. |
| Daily | Compare captured transactions with local records. Save a restricted backup. |
| Weekly | Check quotas and support requests. Verify that a backup contains current records. |
| Monthly | Restore a backup in an isolated test environment. Review access and package updates. |
| Before a sale | Check fulfilment capacity, catalogue claims, quota usage and courier lead times. |

## Failure procedures

**Payment received without an order update**

1. Pause additional payment attempts for the order.
2. Locate the Razorpay transaction by its provider ID.
3. Verify the amount, currency, purpose and capture state.
4. Run reconciliation using the original event key.
5. Compare the payment, owner alert and buyer acknowledgement.

**Wrong release or data loss**

1. Pause new checkout. Keep signed webhook collection active if safe.
2. Record the affected release and last successful event.
3. Restore the last compatible application version. Preserve new transaction evidence.
4. Restore data to an isolated database. Compare counts and sample references.
5. Reconcile payments and refunds since the backup. Check issued receipt numbers.
6. Restore private files separately. Never replay sent mail without checking delivery.
7. Run the critical tests before switching traffic. Record any lost changes.

**Email or storage limit**

1. Keep the queue intact. Display the failure on the dashboard.
2. Check the remaining allowance and retry time.
3. Reduce image variants or defer nonessential work.
4. Resume only verified pending jobs. Contact affected buyers through an approved channel if necessary.

**Courier delay**

1. Compare the latest transit estimate with the original deadline.
2. Contact the buyer before the deadline. Offer an approved remedy.
3. Record the outcome. Keep the original date in the audit history.

[Return to the build kit](../README.md)
