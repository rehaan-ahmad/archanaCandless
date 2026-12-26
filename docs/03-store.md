# 03 · Customer store

## Routes

| Address | Show | Primary action |
|---|---|---|
| `/` | Home sections from document 02 | Explore candles |
| `/shop` | All published candles and category filters | View candle |
| `/p/:slug` | Gallery, price and allowed options | Add to bag |
| `/bag` | One row for each configuration | Continue to checkout |
| `/checkout` | Contact, address and summary | Pay product amount or request a quote |
| `/status` | Private order status after token exchange | Review order |
| `/care` and `/contact` | Approved instructions and support | Contact the store |
| `/policies/:slug` | Delivery, privacy, returns and terms | Return to checkout |

## Find a candle

Use search text, category, scent, size and price filters. Omit filters without options.
Use one query parameter per filter. Preserve the result page when a buyer returns.
Sort by featured order, newest or price. Break ties by product ID.
Show the minimum valid configuration price after “From”. Show a fixed price if all options cost the same.
If no item matches, show “No candles match these filters.” Provide “Clear filters”.
If loading fails, retain the filters. Show “Try again”.

## Configure a candle

Use a large square gallery on the left. Place the options on the right.
On phones, place the gallery first. Keep the action reachable above the device safe area.

1. Show the product name, description and base price.
2. Show each option group in the order set by the owner.
3. Use labelled radio controls for one choice. Use a checkbox for an optional extra.
4. Give each colour a text name. State the price change beside each option.
5. Show the label text limit and remaining character count.
6. Show a preview only when the owner supplies a valid label area.
7. Mark the preview as approximate. Keep the typed text visible below it.
8. Update the unit price and line amount after each change.
9. Announce the new amount to screen readers.
10. On submit, focus the first missing option. Keep all valid input.

Use a quantity of 1–99 per line as a technical limit. Use a maximum of 30 lines.
Count text by visible grapheme clusters. Preserve Hindi marks, spaces and letter case.
Reject control characters and empty required values. Render user input as plain text.

## Bag and checkout

Give each line a distinct ID. Do not merge two gifts with different labels.
Store only product IDs, revisions, quantity and non-sensitive option IDs in persistent browser storage.
Keep private label text in memory for the active visit. After a reload, request any missing text again.
Allow edit, remove and quantity change. Confirm the total on the server.
If a price changes, show both amounts. Require an explicit review before payment.

| Field | Check |
|---|---|
| Name | Accept a single name and Unicode text. Use 1–100 characters. |
| Email | Trim surrounding spaces. Validate the format. Limit to 254 characters. |
| Phone | Accept an Indian mobile number with spaces or +91. Save the normalised number. |
| Address | Require line 1, city and state or union territory. Allow a second line. |
| PIN code | Use six digits. The first digit must be 1–9. Check service separately. |
| Instructions | Allow up to 250 visible characters. Never include this field in logs. |

Show the contact and delivery fields in one form. Use autocomplete attributes.
Use “Bag → Details → Review → Payment” as the step indicator.
Let the buyer return to the bag. Keep the current form values during navigation.
Show the charge notice from document 07. Link to the policies. Do not preselect agreement.
Record the approved text version and acceptance time. Never display an unknown charge as ₹0.

## Payment result and tracking

If the buyer closes Checkout, keep the bag. Offer a status check before retry.
While verification runs, show “We are checking your payment. Please do not pay again.”
After capture, show the order reference, product amount and delivery deadline. Clear purchased lines.
For failure, show “Payment failed. Your bag is saved.” Offer a retry only after reconciliation.
For uncertainty, keep the pending state. Provide a contact link and reference.

Email a short-lived link that opens `/status#token=…`. Exchange the token once.
Remove it from the address bar. Show only this order. Mask the address and contact details.
Show the production state, payment records, next action and tracking reference.
Allow a new link request with the order reference and email. Give the same response for all requests.
If a link expires, show “Request a new link”. Do not expose private data in the URL.

[Return to the build kit](../README.md)
