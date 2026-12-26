# 02 · Design and reference review

Use the photographs to lead the page. Give the buyer one clear action in each section.
Use the supplied images for private comparison. Use original photography on the public site.

## A · Home page

[View the home reference](../references/completelandingpage.jpeg) · 714 × 2048 px

The reference opens with a shallow announcement strip. Navigation overlaps a wide photograph.
The jar sits on the left. The title and button sit on the right.
Three image links lead to a dark red promotional band. A two-row grid follows.
Wide photographs alternate with short text sections down the page.

| Order | Build this section | Change for this store |
|---|---|---|
| 1 | Optional 32 px announcement | Use one owner message. Remove the strip when empty. |
| 2 | Header over the hero | Centre the wordmark. Put search on the left. Put theme and bag on the right. |
| 3 | Wide hero | Show a lit candle to the left. Keep clear space on the right for the title. |
| 4 | Three landscape images with a lower caption and arrow | Link to a collection, a personalised candle and candle care. Use valid destinations only. |
| 5 | Burgundy band with a fine tonal grid | Explain selection, personalisation and order review. Omit unapproved deals. |
| 6 | Featured products | Show up to eight published items. Use square photographs with scent ingredients. |
| 7 | Wide photograph and short invitation | Show a finished gift. Link to a real collection. |
| 8 | Three small line symbols and captions | Use verified facts about the process. |
| 9 | Workshop photograph | Use the owner's process and approved story. Hide this block until supplied. |
| 10 | Support and footer | Link to care, contact, delivery, returns, privacy and terms. |

Use the title “A little light, made yours.” Use “Explore candles” for the first button.
Use these lines as draft copy. Obtain owner approval before publication.
Omit the reference's discounts, star counts, guarantee, newsletter and material claims.

## B · Collection

[View the collection reference](../references/productlisting.jpeg) · 1741 × 2048 px

The reference uses a thin rule below the navigation. A group photograph fills the left half.
A large heading and three illustrated claims fill the right half.
The filter row sits above four columns. The product images share a baseline.
A full-width dark footer closes the page.

1. Use a 52/48 split above the grid on large screens.
2. Put the collection name and a short description on the right.
3. Replace the claims with the available options for that collection.
4. Put the result count and filters on the left. Put the sort control on the right.
5. Use a single background behind the grid. Remove heavy shadows and card frames.
6. Set the product name above the scent notes and price.
7. End with the displayed count and a charcoal footer.

Use a neutral product photograph here. Use the ingredient photograph on the home page.
Give each jar the same relative scale. Keep its label legible.
Remove wish lists, availability tags and unsupported ratings.

## C · Checkout

[View the checkout reference](../references/checkoutpage.jpeg) · 1795 × 949 px

The reference puts the form on the left and a compact order summary on the right.
A small image carries the quantity. Thin rules separate the amounts.
Retain this order and the wide outer margins. Remove express wallets, account links and marketing fields.

- Use a maximum width of 1080 px. Use columns of 56% and 44% after the gap.
- Set the gap to 48 px. Use 48 px input heights and 16 px input text.
- Keep persistent labels above the fields. Show the selected options under each product.
- Use one solid action button. Use the exact amount due for its label.
- On phones, put a summary disclosure above the form. Repeat the amount beside the action.
- Display the private quote separately when the owner requests shipping payment.

## Layout rules

| Viewport | Outside space | Product columns | Header and content |
|---|---|---|---|
| 320–359 px | 16 px | 1 | Menu, seal, theme and bag. Put search inside the menu. |
| 360–639 px | 16 px | 2 | Stack hero copy below the image. Use a filter sheet. |
| 640–959 px | 24 px | 3 | Stack checkout. Keep a horizontal filter row when it fits. |
| 960–1279 px | 32 px | 4 | Use two columns for the product and checkout. |
| 1280 px and above | 48 px minimum | 4 | Limit the product grid to 1440 px. Let hero images span the screen. |

Use 12 px grid gaps on phones. Use 24 px gaps on large screens.
Set desktop hero height to `clamp(420px, 50vw, 680px)`. Use a 4:5 mobile crop.
Keep important objects inside the image. Set a focal point for each hero.
Use 48 px between phone sections. Use 80 px on large screens.
Use straight image edges. Limit button corner radii to 6 px.
Avoid horizontal scrolling at 320 px. Do not hide product information behind hover actions.

## Brand assets and type

| Asset | Placement | Rule |
|---|---|---|
| [Wordmark](../assets/brand/wordmark.png) · 2048 × 682 | Desktop header and receipt | Use 180–216 px width in the header. Preserve the rectangular background. |
| [Seal](../assets/brand/seal.png) · 1254 × 1254 | Phone header, footer and app icon source | Preserve the full circle. Set a minimum header box of 56 px. |

Set `object-fit: contain` for both logos. Never recolour, stretch, trace, crop or regenerate them.
Use `lang="hi"` for the Hindi name in mixed text. Set the document language to English.
Use Cormorant Garamond for display type. Use Manrope for controls and body text.
Use Noto Serif Devanagari for Hindi. Keep the licence files with the fonts. Test a system fallback.

| Role | Large screen | Phone |
|---|---|---|
| Hero | 64/70 px | 40/46 px |
| Section heading | 40/48 px | 30/38 px |
| Product name | 20/26 px | 18/24 px |
| Body | 16/25 px | 16/24 px |
| Minor label | 14/20 px | 14/20 px |

## Colour and motion

Use [theme.css](../contracts/theme.css) as the initial source. The seven brand colours stay fixed.
Use ivory for light pages. Use walnut for headings and burgundy for primary actions.
Use sand for decorative rules. Use copper for accents. Use olive for positive status.
Use charcoal for dark pages. Use a light action surface in dark mode.
Keep product colours and the original logos unchanged in both modes.

Read the saved preference before first paint. If it is absent, follow the device.
Listen for device changes only in system mode. Save the setting on each site.
Use a solid panel behind text if the image loses contrast.
Require 4.5:1 contrast for body text and 3:1 for large text and control boundaries.
Use a visible focus outline and text for each status. Set touch targets to at least 44 × 44 px.
Limit transitions to 180 ms. Respect reduced motion. Do not start a carousel automatically.

## Required photographs

Collect one horizontal hero, one portrait crop, three category images and one workshop image.
Collect a front view, a detail view and a scale view for each product.
Use at least 1600 px square for the original product photograph where available.
Save alt text, crop position, owner permission and sort order.
Render responsive sizes. Reserve space with explicit dimensions.
Load the first hero immediately. Defer images below the first screen.

[Return to the build kit](../README.md)
