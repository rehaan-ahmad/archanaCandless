# 08 · Gmail and receipt specification

Use a dedicated Gmail sender. Send order alerts to the owner's configured Gmail address.
Use the customer's checkout email for receipts and order updates.
Keep marketing out of transaction messages.

## Event catalogue

| Event key | Recipient | Subject | Attachment or action |
|---|---|---|---|
| `paid.owner` | Owner | New paid order {{ref}} | Open dashboard |
| `paid.buyer` | Buyer | Payment received for {{ref}} | View status |
| `confirmed` | Buyer | अर्चना Candles · Receipt {{number}} | Product receipt PDF |
| `shipping.request` | Buyer | Your parcel is ready · {{ref}} | Quote or invoice and one payment instruction |
| `shipping.paid` | Owner | Postage verified · {{ref}} | Book parcel |
| `shipping.reminder` | Buyer | Shipping payment pending · {{ref}} | Current payment instruction |
| `dispatched` | Buyer | Your order is on its way · {{ref}} | Courier receipt and tracking |
| `deadline` | Owner | Check delivery date · {{ref}} | Open order |
| `refund` | Buyer | Refund processed · {{ref}} | Refund reference and amount |
| `access` | Buyer | View your order · {{ref}} | Single-use status link |

## Message bodies

Use the exact subject from the table. Render plain text and accessible HTML.
Escape all buyer text. Do not send a message if a required value is missing.
Include the support address and अर्चना Candles in the footer.

**Owner alert**

> Order {{ref}} needs your review. We received {{productPaid}} for {{quantity}} items.
> Delivery is due by {{dueDate}}. Open the order to check the customisation. {{ownerLink}}

**Payment acknowledgement**

> We received {{productPaid}} for order {{ref}}. We will review your choices.
> We will email your receipt after confirmation. {{statusLink}}

**Confirmation**

> We confirmed order {{ref}}. Your product receipt is attached.
> Delivery is due by {{dueDate}}. {{approvedShippingNotice}} {{statusLink}}

**Shipping request**

> We packed order {{ref}}. The parcel weighs {{grossWeight}}.
> {{carrier}} quoted {{postage}} for {{service}}. See the attached {{documentType}}.
> {{onePaymentInstruction}} Contact us if you need help.

Use “Pay {{postage}} through Razorpay at {{paymentLink}}” for store collection.
Use verified provider instructions for courier collection. Include only one method.

**Postage verified** — “We verified {{postage}} for {{ref}}. Open {{ownerLink}} to prepare dispatch.”

**Reminder** — “Shipping payment for {{ref}} is still pending. {{onePaymentInstruction}} Contact us if you already paid.”

**Dispatch** — “We sent {{ref}} with {{carrier}}. Track {{trackingNumber}} at {{trackingLink}}. The courier receipt is attached.”

**Deadline** — “Order {{ref}} is due by {{dueDate}}. Check {{blockingStep}} in {{ownerLink}}.”

**Refund** — “We verified a refund of {{refundAmount}} for {{ref}}. The refund reference is {{refundRef}}.”

**Access** — “Open {{statusLink}} to view order {{ref}}. The link expires in {{minutes}} minutes. Request a new link if necessary.”

## Product receipt

1. Reserve a unique receipt number when the owner confirms a paid order.
2. Use the order snapshot and the verified payment record.
3. Render an A4 PDF with a 16 mm outer margin.
4. Place the wordmark above the business details. Preserve its proportions.
5. Show the receipt number, order reference, issue date and payment date.
6. List each item, selected options, quantity, unit amount and line total.
7. Show approved fees, relevant tax data, product amount paid and the payment reference.
8. State the shipping status separately. Exclude uncollected postage from the paid amount.
9. Include the delivery deadline and support address.
10. Store the original PDF privately. Reuse that file for each resend.

Use a font with Devanagari shaping. Verify the name and sample Hindi label in the PDF.
Wrap long options. Repeat the table headings on each page. Keep totals together.
Do not label the document as a tax invoice until the owner confirms the tax requirements.

## Delivery process

Use an Apps Script time trigger to request queued work every five minutes.
The Worker validates the script credential. The script claims a small batch with a lease.
Use a unique key from the order, event, revision and recipient role.
For the first receipt, use the receipt ID as the stable event key.
For a status link, generate the token at send time. Save only its digest.
Send the message with the approved attachment. Acknowledge the lease after sending.
If the send fails before delivery, retry after 5, 30 and 120 minutes.
If the send result is unknown, check the sent folder before retrying.
A lease timeout cannot prove that no email went out. Mark uncertain sends for review.
Block duplicate clicks. Require a reason for an explicit resend.
Cancel reminders after payment or cancellation. Check the current quote before each send.
Monitor remaining quota. Keep unsent work in the queue. Alert the owner in the dashboard.

[Return to the build kit](../README.md)
