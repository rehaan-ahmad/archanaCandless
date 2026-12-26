# 05 · System and services

## Proposed layout

Use one private Git repository and one service for both sites.
Use npm workspaces with a shared lockfile. Pin the supported Node.js version during P0.

| Path to create | Responsibility |
|---|---|
| `apps/store` | React, Vite and TypeScript for the customer site |
| `apps/owner` | React, Vite and TypeScript for the dashboard |
| `apps/api` | Cloudflare Worker with D1, provider adapters and scheduled checks |
| `packages/domain` | Prices, validation, transitions and time calculations |
| `packages/ui` | Design tokens, controls, forms and theme selection |
| `packages/contracts` | Types and runtime validators for HTTP operations |
| `services/mail` | Google Apps Script source, templates and deployment notes |
| `migrations` | Numbered D1 migrations |
| `tests` | Unit tests, integration tests, browser checks and synthetic fixtures |

Never publish the repository root. Deploy the two build directories separately.
Serve both sites on separate free Pages addresses. Use a same-origin Pages Function for each `/api/*` route.
Bind both functions to one Worker service. Preserve methods, headers and original body bytes.
Give each binding a fixed audience. Strip any browser-supplied audience headers.
Restrict the store proxy to store routes. Restrict the owner proxy to owner routes.
Expose only the webhook and authenticated mail routes on the public Worker endpoint.
Test these restrictions again inside the Worker. Never trust a hidden menu.

## Flow of data

```mermaid
flowchart TD
    S[Store] --> SP[Store proxy]
    A[Dashboard] --> AP[Owner proxy]
    SP --> W[Worker]
    AP --> W
    W --> D[(D1)]
    W --> P[Razorpay]
    P -->|Signed event| W
    A -->|Signed image upload| C[Cloudinary]
    W -->|Verify image| C
    M[Mail script] -->|Claim and acknowledge| W
    M --> G[Gmail]
```

## Service choices

| Service | Purpose | Control |
|---|---|---|
| Cloudflare Pages | Host both sites | Use static files for fonts and scripts. Route only API calls through functions. |
| Workers Free | API and event handlers | Limit work per request. Measure CPU time. Defer PDF creation. |
| D1 Free | Products, order snapshots, payment records and message queue | Index lookups. Paginate owner lists. Use bound parameters. |
| Cloudinary Free | Public product photos | Use signed uploads. Limit file size and generated variants. |
| Google Identity Services | Owner sign-in | Verify the token on the server. Restrict the subject ID. |
| Gmail and Apps Script | Notices and PDF receipts | Use a dedicated sender. Monitor the remaining daily quota. |
| Restricted Google Drive folder | Courier evidence and issued documents | Keep private. Store only opaque file references in D1. |
| Razorpay | Product checkout and shipping links | Keep test and live credentials separate. |

Upload the courier document to the restricted folder. Enter its file ID in the owner form.
Verify folder membership, file type, size and order association through the script before sending mail.
Do not make a Drive folder public. Never put courier evidence in the public image service.

## Publication and performance

Save changes as a new product revision. Atomically advance the public revision pointer on publish.
Read the published revision in the shop. Revalidate on navigation and window focus.
Use an ETag and revalidate catalogue responses. Set private responses to `Cache-Control: no-store`.
Read authoritative product data again at checkout. Reject hidden products and stale revisions.
Target a 5-second publication delay on a fresh online view. Avoid a rebuild.
Disable caching on payment, address, owner and status routes.
Use separate page titles and canonical public URLs. Exclude private routes from search indexes.

## Free operation

Use free plans only. A custom domain is optional. Processing and postage are separate business costs.
Treat limits as shared account limits. Check current provider pages before release.
Count proxy and Worker activity when estimating capacity. Check the D1 per-database limit separately.
Plan for service interruption if a free quota runs out. Do not switch plans automatically.
Use a warning at 75% and a critical alert at 90% where metrics exist.
If payments cannot be recorded, pause new payments. Reconcile existing payments before reopening.
Keep a dashboard notice for each unresolved error.

## Local mode

Run with local D1 and in-memory provider adapters. Use a local mail viewer.
Generate fake product and shipping payment IDs. Keep a separate fake clock for deadline tests.
Disable test identity shortcuts outside the local environment. Fail a live build if a mock adapter remains active.
Start with locally approved sample images or neutral placeholders. Never use the reference screenshots as product photos.

[Return to the build kit](../README.md)
