# 01 · Requirements and decisions

The buyer selects a candle and specifies the changes. The owner makes the candle after the order.
One order can contain different versions of the same candle.

## Required results

| ID | Requirement | Evidence |
|---|---|---|
| R01 | Use अर्चना Candles in headers, links, metadata, emails, documents and accessible names. Preserve both logos. | T01 |
| R02 | Provide light, dark and system themes on both sites. | T02 |
| R03 | Let buyers search, configure and order without a customer account. | T03–T06 |
| R04 | Let the owner manage photos, categories, price, description and options. Publish changes without a new build. | T07–T08 |
| R05 | Keep stock control out of both sites. Support publication and hiding. | T07 |
| R06 | Accept only Razorpay for integrated payments. Check amount, currency and payment state on the server. | T09–T12 |
| R07 | Notify the owner by Gmail after payment. Send the branded receipt only after manual confirmation. | T13–T15 |
| R08 | Keep coverage lists and rates off public pages. Calculate the shipping charge after packing. | T16–T19 |
| R09 | Use India Post first. Support DTDC and other services for express delivery or fallback. | T16 |
| R10 | Deliver within 14 calendar days of order placement. Track the deadline in the dashboard. | T20 |
| R11 | Use free hosting, storage and mail plans. Prevent automatic paid upgrades. | T21 |
| R12 | Protect buyer information. Keep owner actions and changes traceable. | T22–T25 |
| R13 | Pass permitted processing charges to the buyer only with provider support and prior disclosure. | T26 |
| R14 | Keep both payments, refunds and courier evidence under one order reference. | T17–T19, T27 |
| R15 | Support keyboard access, mobile use and recovery from failed requests. | T28–T30 |

## Scope of the first release

Provide a store, an owner dashboard and a common service. Use English for the interface. Use Hindi for the brand name.
Use India as the delivery country. Use INR for every amount. Show dates in India Standard Time.

Keep the public price list free of courier prices. Tell buyers that shipping costs extra before they commit.
Send actual charges privately. A buyer who pays a courier directly uses that courier's process.
The store must never accept another payment gateway.

## Proposed defaults

The owner can change these defaults before release.

| Decision | Default for development | Reason |
|---|---|---|
| Access | One verified Google identity | Keep owner access simple. |
| Delivery clock | Start when Razorpay captures the product amount. | Manual review must not postpone delivery. |
| Payment model | Use a product payment and a later shipping payment in tests. | Match the requested process. |
| Shipping notice | Use a private quote before dispatch. Attach the actual receipt when available. | The provider can issue the receipt after booking. |
| Fees | Keep separate charges off until the provider approves the method. | Avoid double collection. |
| Personalisation | Use product-specific choices and text. | Customer photo uploads remain undecided. |
| Product content | Use sample products only in development. | The owner has not supplied the catalogue. |
| Host | Use free project addresses. | A purchased domain is optional. |

## Decisions for live sales

Do not postpone local development for these decisions. Complete the release record before accepting money.

1. Confirm the product range, allowed options, prices, photos and production capacity.
2. Confirm the business name, dispatch address, support contact and tax status.
3. Confirm the shipping disclosure process and terms for unpaid postage.
4. Confirm the permitted fee methods, refund rules and cancellation terms.
5. Confirm the owner identity, Gmail sender and notification destination.
6. Confirm the legal text, document retention period and complaint contact.

## Exclusions

Exclude buyer sign-in, guest profiles, subscriptions, stock tracking, loyalty points and additional gateways.
Defer review collection, vouchers, customer file uploads, a mobile app and automatic courier booking.
Never add these functions solely because a reference image shows them.

[Return to the build kit](../README.md)
