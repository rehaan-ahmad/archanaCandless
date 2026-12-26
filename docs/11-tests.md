# 11 · Acceptance tests

Run these tests with synthetic data. Use Razorpay test mode for provider checks.
Run all tests before release. Block release on a failed payment, privacy or order test.
Record the browser, build, test ID, observed result and evidence path. Remove private information from evidence.

## Store and catalogue

| ID | Action | Expected result |
|---|---|---|
| T01 | Inspect headers, receipt, page titles, alternative text and emails. Check logo digests. | All brand mentions use अर्चना Candles. Both original files match. |
| T02 | Change device theme. Override it. Refresh both sites. | Each site remembers its setting. Images keep their original colours. |
| T03 | Search and filter. Sort by price. Use Back. Clear a zero-result filter. | The URL preserves selection. The list recovers. No account prompt appears. |
| T04 | Run each calculation in examples.json. Submit an unknown group and zero quantity. | Server totals and error codes match the cases. |
| T05 | Add two different labels to the same product. Edit one. Reload. | Distinct lines remain. The other line stays unchanged. Required lost text blocks submission. |
| T06 | Change a published price while the bag is open. Submit an invalid PIN. | The buyer reviews the new amount. An invalid PIN blocks payment. |
| T07 | Save a draft. Publish it. Hide it. Inspect another browser after each step. | Only the published version appears. No stock field exists. |
| T08 | Change a product after a paid order. Save two revisions from separate tabs. | Paid details stay fixed. The stale editor gets a conflict. |

## Payments and communications

| ID | Action | Expected result |
|---|---|---|
| T09 | Capture a test product payment. Close the browser before the callback. | A verified event sets the original deadline and two notification jobs. |
| T10 | Submit an invalid signature, currency mismatch or different order ID. | No paid status, confirmation, receipt or dispatch results. |
| T11 | Deliver the same event twice. Send a separate paid event and a late failure. | One product capture persists. The state does not move back. |
| T12 | Simulate a timeout after a provider order is created. Retry with the same key. | Reconciliation finds the first operation. No second charge starts. |
| T13 | Check the owner mailbox and buyer mailbox before confirmation. | The owner sees the review link. The buyer sees an acknowledgement without a receipt. |
| T14 | Confirm the same order in two tabs. Try to confirm an unpaid order. | One numbered receipt exists for the paid order. The unpaid request fails. |
| T15 | Simulate a mail quota failure and an uncertain send. Resend the receipt. | The order stays confirmed. Recoverable jobs retry. Uncertain jobs wait for review. The number stays fixed. |

## Delivery and recovery

| ID | Action | Expected result |
|---|---|---|
| T16 | Pack a 1250 g parcel. Compare India Post and DTDC with different PIN codes. | The owner sees the gross weight, dimensions, source and transit time. Public rates remain absent. |
| T17 | Request postage twice. Simulate a paid link and a duplicate event. | One current link and one shipping capture exist. The product amount stays unchanged. |
| T18 | Choose courier collection. Try dispatch without evidence. Then verify the courier payment. | The first attempt fails. No store payment is created for the direct collection. |
| T19 | Replace an unpaid quote. Deliver a late payment on the replaced link. | The previous link is cancelled. A late capture requires review. No duplicate dispatch occurs. |
| T20 | Run the date cases. Delay approval and postage. Cross midnight in India. | The original due date stays fixed. Delay alerts appear before the deadline. |
| T21 | Simulate a storage, Worker or email quota limit. | No paid upgrade occurs. The dashboard reports the issue. No unrecorded payment starts. |
| T22 | Call owner routes without a session and with another verified Google identity. | Access fails in both cases. No private data appears. |
| T23 | Reuse a tracking token. Request a different order. Try an expired token. | All attempts fail. Link requests do not reveal valid emails. |
| T24 | Select an invalid evidence file. Open a private document without access. Inspect logs. | Invalid uploads fail. Private records and secrets remain inaccessible. |
| T25 | Build with a live environment and mock identity enabled. Inspect static files. | The build fails safely. Reference JPEGs and secrets are absent from public output. |
| T26 | Test permitted and unsupported fee methods. Test shipping separately. | Each approved fee appears once before payment. An unsupported method has no surcharge. |
| T27 | Submit concurrent partial refunds above the available amount. Replay the processed event. | The excess request fails. The refund is counted once. Original receipt data stays intact. |
| T28 | Use keyboard navigation, screen reader, reduced motion and 200% zoom. | Focus stays visible. Dialogues restore focus. Errors and changed totals are announced. |
| T29 | Inspect 320, 390, 768, 1024 and 1440 px in both themes. | Grids follow document 02. No text clips. The mobile checkout remains usable. |
| T30 | Disconnect during checkout. Reconnect. Pause new orders. Restore a test backup. | Existing payments reconcile. New checkout stops. The restored order and ledger match. |

## End-to-end example

1. Select the sample rose jar. Enter “For Mira”. Set the quantity to two.
2. Verify the product payment of ₹1,096.00. Use no extra processing fee in this case.
3. Confirm the order. Check that the product receipt shows ₹1,096.00.
4. Enter a synthetic postage quote of ₹125.00.
5. Pay through a test shipping link. Check the combined amount of ₹1,221.00.
6. Repeat with a separate order and direct courier payment.
7. Check that the store collected only ₹1,096.00 for the second order.
8. Check the tracking email and actual delivery date.

All amounts in this example are test values. They do not represent courier tariffs.

[Return to the build kit](../README.md)
