# 04 · Owner dashboard

Use a separate site with the same colours and type. Keep navigation visible on wide screens.
Use a menu and stacked records on phones. Require an owner session for every private request.

## Work areas

| Route | Contents | Main actions |
|---|---|---|
| `/login` | Brand seal and Google sign-in | Sign in, request help |
| `/` | Orders for review, deadlines, mail failures, shipping due | Open a filtered list |
| `/products` | Thumbnail, title, category, price and state | Add, edit, duplicate, hide, publish |
| `/categories` | Name, slug and sort order | Add, rename, reorder |
| `/orders` | Reference, date, deadline, amount and state | Search, filter, open |
| `/orders/:id` | Order snapshot, payments, shipping, mail and history | Confirm, print, request postage, dispatch, refund |
| `/production` | Item, variant, label, quantity and due date | Start work, print, mark packed |
| `/content` | Hero, announcement, featured items, support pages | Preview, publish |
| `/settings` | Order pause, dispatch PIN and read-only service status | Update permitted settings |
| `/mail` | Masked recipient, document, attempts and last error | Reconcile, retry, resend |

Display product receipts separately from shipping payments. Exclude courier-direct payments from store receipts.
Show collected product amounts, shipping collected and processed refunds as separate totals. Never call these amounts profit.

## Publish a product

1. Select **Add product**. Save a draft with a unique slug.
2. Enter the name, description, category and base price.
3. Add size, wax, net weight and burn time only when verified.
4. Upload the photos. Select the cover. Write alt text for each photo.
5. Add the permitted choices and text fields. Set the charge for each option.
6. Select the required groups. Check that each has a valid selection.
7. Preview the page at 390 px and 1440 px in both themes.
8. Select **Publish**. Open the public page in a separate browser.

Reject publication without a category, positive price, valid photo, alt text or valid option configuration.
Store a draft separately from the published revision. Keep the previous page visible during editing.
Use a revision check on save. If a second tab changes the revision, show a conflict.
Remove a hidden item from search and the shop. Preserve it in paid order records.
Prevent category removal while a published product uses it.

## Confirm an order

1. Open **Orders → Awaiting confirmation**.
2. Compare the captured amount with the order.
3. Check all label text and other options.
4. Check the destination PIN and feasible transit time.
5. If delivery is feasible, select **Confirm order and send receipt**.
6. Check the receipt number and the mail state.
7. Select **Start production** when work starts.

If the order cannot be fulfilled, contact the buyer. Record the reason. Use the refund procedure.
Keep a failed receipt email separate from a failed order confirmation.
Print only the product, options, quantity, due date and internal reference on a production sheet.

## Prepare a shipment

1. Select **Mark packed**. Weigh the full parcel with all packing material.
2. Enter the gross grams and the three outside dimensions.
3. Check the India Post service with the origin and destination PIN codes.
4. Check DTDC or another provider if the first service cannot meet the deadline.
5. Record the service, quote, evidence, amount and expected transit time.
6. Select one collection method. Send the private request.
7. Check payment evidence. Book the shipment.
8. Attach the actual courier document. Enter the tracking reference.
9. Select **Dispatch** after handover. Record delivery after confirmation.

Keep documents in restricted storage. Let the owner replace an invalid quote before payment.
Cancel the old link before publishing a new quote. Never allow two payable links for the same charge.

## Deadline view

Sort active orders by deadline. Show days left and a text label.
Use “On time” above 5 days, “Check now” at 3–5 days and “Urgent” at 0–2 days.
Use “Late” after the deadline. Flag a predicted delay earlier if the courier estimate exceeds the deadline.
When the owner pauses orders, keep browsing, tracking and existing payments available. Block new product checkout on the server.

[Return to the build kit](../README.md)
