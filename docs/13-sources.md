# 13 · Sources and terms

Reference date · 24 December 2026. Check the current terms before launch.
The owner supplies the business rules. The build kit proposes the technical choices.

## Technical English

Use the writing style of [ASD-STE100, Issue 9](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf).
Use short active sentences. Give one instruction per step. Use the same term for the same item.
Keep official product names, API identifiers, technical terms and the Hindi name.
This kit uses the style of the standard. It has no formal vocabulary certification.

| Term | Meaning |
|---|---|
| Buyer | Person who places an order |
| Owner | Authorised person who manages the store |
| Product revision | Saved version of the product details and options |
| Snapshot | Fixed copy of the data used for an order |
| Capture | Provider confirmation that the payment was collected |
| Confirmation | Owner acceptance of a paid order |
| Receipt | Record of a verified payment |
| Quote | Proposed courier price before booking |
| Courier invoice | Document that the carrier issues for its charge |
| Dispatch | Handover of the parcel to the courier |
| Delivery | Receipt of the parcel at the destination |
| Idempotency key | Identifier that prevents duplicate work during a retry |
| Webhook | Signed event request from the payment provider |
| Reconciliation | Comparison of provider records with store records |
| Lease | Temporary right to process one queued message |
| Paise | Units of money used for calculations. One rupee equals 100 paise. |

## Official references

| Decision | Source and section to check |
|---|---|
| Project instructions | [OpenAI Codex instructions](https://developers.openai.com/codex/guides/agents-md/) and [Google Antigravity workspace rules](https://antigravity.google/docs/rules/?tab=ide) |
| Checkout | [Standard Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · order creation and signature verification |
| Provider events | [Webhook validation](https://razorpay.com/docs/webhooks/validate-test/) · raw body, duplicate events and event order |
| Shipping payment | [Payment Links](https://razorpay.com/docs/payments/payment-links) and [link events](https://razorpay.com/docs/webhooks/payment-links) |
| Refunds | [Razorpay refunds](https://razorpay.com/docs/payments/refunds/) |
| Processing charges | [Merchant terms](https://razorpay.com/terms/) · clauses 2.20 and 2.24. Check the actual merchant agreement. |
| Price disclosure | [Consumer Protection (E-Commerce) Rules, 2020](https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf#page=11) · Rule 7. Confirm current amendments and applicability. |
| Postage | [India Post calculator](https://www.indiapost.gov.in/calculate-postage) and [Post Office Regulations, 2024](https://www.indiapost.gov.in/documents/documents/actsandpolicies/PORegulationAct2024.pdf#page=144) · parcel prepayment |
| Express service | [DTDC serviceability](https://www.dtdc.com/support-service-guide-pincode/) |
| Hosting | [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/), [service bindings](https://developers.cloudflare.com/pages/functions/bindings/) and [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| Database | [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [batch operations](https://developers.cloudflare.com/d1/worker-api/d1-database/) |
| Image service | [Cloudinary free plan](https://cloudinary.com/documentation/developer_onboarding_faq_free_plan) and [signed uploads](https://cloudinary.com/documentation/upload_images) |
| Access | [Google ID token validation](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) and [OWASP session controls](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) |
| Mail | [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) and [installable triggers](https://developers.google.com/apps-script/guides/triggers/installable) |
| Accessibility | [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · target level AA |

## Capacity checks

Use the provider dashboard to check actual usage. Quotas can change.
At the reference date, Workers Free lists 100,000 requests per day and 10 ms of CPU time per invocation.
D1 Free lists 500 MB per database and 5 GB across the account. Keep images and PDF files outside D1.
Apps Script lists 100 email recipients per day for a consumer account.
For example, six single-recipient messages per order use 96 recipient slots for 16 orders.
This example excludes retries, reminders and support messages. Check the available quota before each batch.
The ₹0 hosting target applies within free allowances. It excludes postage, transaction fees and optional domain registration.

[Return to the build kit](../README.md)
