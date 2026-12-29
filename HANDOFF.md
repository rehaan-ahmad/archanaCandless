# Work record

## P7 · Complete local build and retry checks · 29 December 2026

Started from clean `p7-release-clean` at `f44b048`. No changes to the contracts, migrations or original PNG files. Added `npm run verify:local` and documented the Chromium prerequisite. This sequence reinstalls the locked dependencies. Tests use isolated databases.

- Reproduced T27 in Chromium. Dropping the first successful refund response and retrying ₹10 produced two processed records. The dashboard now reuses the request key for an identical retry in the same view. The regression test now sees one processed refund. After a page reload, review the recorded refunds before submitting a new request.
- T17, T18, T24 and T27 rejected a second upload of the same quote as direct evidence or a courier receipt. Matching uses the original file digest. The owner must verify document contents. Full product refund reservations now stop unpaid shipping collection and invalidate old order actions. The original deadline and receipt remain fixed.
- `CHROMIUM_PATH=/tmp/chromium npm run verify:local` exited 0. The kit checked 18 Markdown files and 47 operations. History scan found zero matches in 267 versions before this commit. Installed 198 packages. Two scanner tests and 20 Node test groups passed with zero skips. Node tests took 15.037 seconds. Lint, type checks, both site builds, Worker compilation and public output checks passed. Both built logos matched the originals byte for byte. npm warned about the pinned ESLint 9 release.
- T01–T30 local coverage ran with the existing synthetic fixtures. Playwright passed all 17 Chromium tests in 1.3 minutes. Razorpay simulation took 14.0 seconds and direct collection took 16.1 seconds. Both paths completed checkout through delivery. The sample PDF showed the Hindi label, ₹1,096.00 product payment, separate shipping and 12 January 2027 deadline. Verified manual confirmation before receipt creation. Inspected Direct, Dispatch and RefundRetry screenshots at 390 and 1440 px in both themes. No overflow at 320, 390, 768, 1024 or 1440 px. Evidence is under ignored `test-results/`.
- No automated skips. Hosted CI, other engines, spoken screen readers, native zoom, provider integrations and live transactions remain unverified. The release remains blocked on document 12 approvals and external adapters. Keep services local. Review the ESLint upgrade separately.


## P7 · Local release review · 26 December 2026

Branch `p7-release-clean` uses the verified P6 tree at `1e236e2`. The first clean sync matched GitHub at `5c2e57d`. The pre-push hook at `1f5fa50` rejected the original P6 history and accepted the clean history. The owner approved deleting only the old remote review branch after the final sync and tip check. Keep the original local branches private.

Added versioned test pages, protected settings, order pause, dashboard totals, quota alerts, private backups and isolated recovery. Preserved option labels in new snapshots. Checked links in the inbox. Added mail pagination and expired grant cleanup. A shipping capture invalidates stale order actions. The staging plan has no account or database ID. No supplied contract or migration changed.

- `python3 checks/verify.py` passed 18 Markdown files, 47 operations, examples and schema checks. `npm run check` passed two scanner tests, formatting, lint, type checks, 19 local test groups in 18.891 seconds and all builds. The output scan passed. No automated skips.
- `CHROMIUM_PATH=/tmp/chromium npm run test:e2e` passed 16 tests in 1.4 minutes on local Chromium 158. Two earlier runs passed 15 of 16. The editor test timed out on the textarea label and later on the published option. Corrected both selectors. The final checkout through delivery took 14.6 seconds.
- T01–T08 passed locally. Both PNG hashes matched both builds. A second browser saw the revised ₹300.00 total. Checkout stayed blocked pending review. Stale edits failed. Private label text cleared on reload.
- T09–T15 passed with fixtures. The original capture fixed the India deadline. Duplicate events issued no extra capture. Confirmation required a paid order and the owner's action. A retry preserved the receipt. The lost-response test reused the original operation.
- T16–T20 and T27 passed with synthetic courier and payment records. Direct payment and the separate link produced the expected totals. Late evidence required review. A stale withdrawal and an excess refund failed.
- T21–T26 passed locally. Checked 75%, 90% and full storage. The full fixture blocked new product and postage payments. All 32 protected owner routes denied missing and unrelated sessions. Checked single-use links, private file access, blocked builds and zero separate fees.
- T28–T29 covered keyboard, focus, reduced motion, simulated zoom and widths 320, 390, 768, 1024 and 1440 in both themes. Inspected Home, Bag, Checkout, Payment, Policy, Owner, Content, Settings, Order and Mail at 390 and 1440. Evidence is under ignored `test-results/`. No spoken screen reader, native zoom or other browser engine test.
- T30 passed disconnect, recovery and order pause. A paused checkout rejected new orders while an existing payment settled. A temporary database restored one order and its ₹1,096.00 payment with the same 7 January 2027 deadline. The private file matched. A damaged copy and a symbolic link failed. The separate persistent local backup restored zero orders and zero payments.

Next step is owner review under document 12. Keep release blocked. No real provider, Google identity, Cloudinary, Gmail, Drive, courier, paid plan, malware scanner, hosted staging or production checks. Hosted CI results were not verified. No real credentials were tested. All business, policy, catalogue, retention and fee decisions remain open. Complete the external adapters and repeat acceptance in authorised test environments before launch.


## Security review · 26 December 2026

The PostgreSQL and Stripe alerts refer to lines 410 and 412 of the vulnerable example in `references/AthenaGuard_Security_Guide.md`. The same example contains an AWS sample on line 411. Commit `4f77def` added the guide. Commit `c426558` removed it. The three values appeared in one blob across all local Git objects. The local scan found no current match. The guide describes examples. Provider validity is unknown. No credential was used.

- Prepared `p7-release-clean` on the local copy of `origin/main` at `dd28604`. Created new signed commits for the build kit and each development step. All nine trees matched their original snapshots through P6. The original references remain intact. Earlier handoff hashes describe the original branches.
- `python3 checks/scan_secrets.py --history` found zero matches in 222 file versions through P6. The all-ref scan still identified the three examples on the old branches. Two scanner tests passed after fixing a match across empty configuration lines. Enabled the staged-file hook locally. CI checks the branch history.
- Do not merge the old history into this branch. Confirm the examples were never issued before classifying the alerts. Revoke any real credential and review its use. GitGuardian disposition and removal of the old remote branch remain separate actions.


## P6 · Fulfilment · 25 December 2026

Branch `p6-fulfilment` starts at `917de5b`. Added private evidence, versioned quotes, direct courier verification, one fixed-amount link per active shipment, cancellation, dispatch, delivery, alerts, shipping messages and local refunds. Shipment writes use the parent order version. This preserves the supplied table and operation shapes. Only the local adapters transfer files and simulate the payment link.

- `npm run check` passed 15 groups and the builds. T16–T20 passed with two synthetic 1250 g orders. Replaced the India Post quote with a DTDC fixture. A late capture on the cancelled link required review. The duplicate request and repeated payment produced one shipping capture. Dispatch without payment failed. Both deliveries preserved the product deadline. The test clock produced a deadline alert.
- T24 rejected a fake PDF and a cross-order file lookup. T26 charged no separate fee. T27 rejected the excess concurrent refund. Replayed verification preserved the receipt and one refund notice.
- The store collected ₹1,221.00 on the Razorpay path and ₹1,096.00 on the direct path. Chromium completed checkout through delivery on the link path in 31.2 seconds. Inspected Parcel, Postage and Dispatch at 390 and 1440 px in both themes. No overflow at 320 px. Evidence is in `test-results/`.
- No live courier, Razorpay, Gmail, private cloud storage, malware scanner or real refund test. PDF checks are basic format checks. Use synthetic files only. The direct path was covered at API level. P7 covers settings, policy content, restoration and release checks. No approval for live sales.


## P5 · Confirmation · 25 December 2026

Branch `p5-confirmation` starts at `144c362`. Added owner orders, manual confirmation, production actions, private PDF rendering, leased mail jobs, local inbox and private status access. The local proxy serves the receipt and inbox after checking the owner session. No SQL or HTTP contract changes.

- `npm run check` passed 14 local groups and all builds. Fixed a JSX closing error during development. Chromium passed 15 tests in 54.6 seconds. No automated skips. Repeated the complete checkout through status in 17.7 seconds after adding a private download check.
- T13–T15 passed locally. Acknowledgements had no receipt. Concurrent confirmation issued one receipt. Unpaid confirmation failed. Quota retries and uncertain sends preserved the receipt ID. T23 denied token reuse, wrong scope and expiry. Request responses matched for unknown and matching email. T24 denied unauthenticated PDF access. Private evidence file checks follow in P6.
- Inspected Orders, Order, Mail and Status screenshots at 390 and 1440 px in light and dark modes. No overflow at 320 px. Inspected the wordmark, Hindi label, ₹1,096.00 paid amount and original deadline in the private synthetic `test-results/sample.pdf`. Business and tax details remain unapproved.
- No Gmail, Drive, external provider, hosted CI or live-account tests. The local inbox resets on restart. Save `.local/documents` with D1 and photos. Start P6 with private shipment evidence, both collection methods, refunds and reminders.


## P4 · Product payment · 25 December 2026

Branch `p4-payments` starts at `81b5c8a`. The Worker checks the buyer, acceptance, published revisions and options. It saves the frozen lines and one local provider reference per operation. The scoped checkout cookie and CSRF token protect verification. The mock provider signs the exact event body with a different key from the checkout callback. The capture transaction fixes the deadline and queues both notices. No receipt is issued here.

- T09–T12 passed with synthetic provider records. A capture without the browser callback queued two jobs. Bad signatures failed. A repeated paid event and late failure preserved one capture. Retrying a lost response returned the same provider order. The adapter creates its reference locally. A network timeout inside a real provider call remains untested.
- T26 rejected a browser fee. No approved fee method is configured. The supplied contract permits zero separate fees only. T21 blocked a valid checkout with a simulated full database.
- `npm run check` passed 13 test groups and the builds. Chromium passed 15 tests in 46.9 seconds, including T30 disconnect and reconnect. Inspected Payment and Paid at 390 and 1440 px in both themes. No overflow at 320 px. Evidence is in `test-results/`.
- Repeated 13 tests after aligning cookie names with OpenAPI. Type checks passed after adding a simulated failure control and removing the empty paid summary. Repeat browser checks in P5. No changes to supplied contracts.
- The test-only checkout transport runs on loopback. No live calls, real Razorpay signing tests, external email or deployment. Start P5 with the owner queue, confirmation, receipt and private status flow.


## P3 · Customisation · 24 December 2026

Branch `p3-customisation` starts at `6b939fd`. Added product choices, an optional owner-selected label area, editable bag lines, server pricing and address review. The open attributes object holds the preview setting. No contract change.
- Kit check and `npm run check` passed. 11 test groups passed. T04 matched all supplied pricing examples. T23 rejected reused and expired grants and enforced order scope. Public link requests follow in P5.
- Chromium passed 14 tests in 44.2 seconds. Zero skips. T05 kept two gifts distinct and removed private text on reload. T06 blocked an invalid PIN and stale prices. T30 retained address fields during navigation. Disconnect, pause and recovery checks follow in P4 and P7.
- Inspected Personalise, Bag, Checkout and Editor screenshots in `test-results/` at 390 and 1440 px in both themes. No horizontal overflow at 320 px. Fixed an ambiguous browser test locator and an input focus type error.
- No external tests or live calls. P4 adds the local Razorpay flow. Keep the 14-day deadline and manual receipt rule.


## P2 · Catalogue · 24 December 2026 · Codex

Branch `p2-catalogue` starts at the reviewed commit `c201ca7`. Scope covers R03–R05 and R12.

### Changes

- Added the owner product editor, category controls, preview, revision history in D1, publication and hiding. A D1 batch checks the version and records the change in the audit log.
- Added collection filters, sorting, product pages and galleries. The store revalidates published data on navigation and focus. The bag and checkout still use the read-only sample.
- The existing local owner challenge protects all ten owner catalogue operations. Changes require the owner origin and CSRF token. The Worker checks option charges and photo metadata before publication.
- The local image adapter uses a two-minute, single-use upload ticket. It checks the signature, type, size and pixel count. It converts photos to WebP with a maximum edge of 1600 px. The store checks the current published revision before serving each upload.
- No discrepancy required a contract change. The supplied upload operation issues the local ticket. The local proxy handles the file transfer. There is no category deletion operation.
- No migration. The previous migrations remain unchanged. See the [local preview and recovery instructions](README.md). For rollback, use the previous code with its matching private database and photo backup.

### Evidence

- `python3 checks/verify.py` passed the asset, link, 47-operation, ledger, example and schema checks. Both built PNG pairs match the original hashes. The build scans found no private JPEGs, source maps, credential markers or unsupported payment providers.
- `npm run check` passed the generated contract check, formatting, lint, TypeScript, 10 local test groups and all three builds. Zero failures and zero skips. Initial JSX and TypeScript errors were corrected. Vite still warns about ignored Lucide client directives.
- `CHROMIUM_PATH=/tmp/chromium npm run test:e2e` passed 13 tests in 39.8 seconds. Zero failures and zero skips. The tests used a separate temporary D1 database and in-memory photos.
- T03 passed. Search, category, size, scent, price bounds, price order, Back, Forward and clearing an empty result worked without sign-in. The Worker returned 304 for an unchanged catalogue. Publication changed its ETag.
- T07 passed. A separate visitor could see only the published revision. Saving a new draft kept the previous revision visible. Hiding removed the listing, detail and access to the uploaded photos. Tested cover selection, galleries, all three option kinds, duplicate drafts, category edits, invalid publication and idempotent retries. All three private JPEGs were rejected locally.
- T08 passed. Two concurrent saves returned one 200 and one 409. A second editor tab displayed the conflict. The synthetic paid line stayed unchanged after publication and hiding. The deadline remained 14 calendar days from verified product capture in India. No receipt was issued before manual confirmation.
- T22 passed locally for absent sessions and a session bound to a different synthetic subject. All ten owner catalogue operations returned 401 without private data. Wrong origins and invalid CSRF tokens returned 403. The Google identity check remains open.
- Inspected the product list, editor, preview, categories, product page, home, collection, checkout and owner dashboard at 390 and 1440 px in light and dark modes. No horizontal overflow at 320 px. Screenshots are in the ignored `test-results/` directory.
- No hosted CI, Google token verification, Cloudinary upload, live payment, real mail or deployment. No paid service was used. Other browser engines and spoken screen reader tests remain open. The owner must supply the Google subject, credentials and approved catalogue content before release.

### Next action

Start P3 from the tested P2 commit. Read documents 03, 05, 06, 09–11 and the pricing examples.
Add buyer option controls, a label preview, editable bag lines and the address form.
Run T04–T06, T23 and T30. No owner decision blocks the local work. Keep payment collection off.

## Review fixes · 24 December 2026 · Codex

Branch `fix/review-hardening` starts at `9ff56c6`.
Pre-change discrepancy record for documents 06 and 07 and migration 0001.
The receipt trigger accepts an amount mismatch. The shipment checks allow a Razorpay dispatch without a matching capture. An order update can change the original deadline.
Migration 0001 remains unchanged. Migration 0002 and the current SQL contract enforce the stricter rules.

### Changes and evidence

- R01, R02 and R15. Updated responsive dialogs, in-page filtering, focus restoration and image decoding checks. The three hidden dialog cases now release focus. Back restores the previous results.
- R03 and R05. The store uses D1 catalogue revisions. The price endpoint validates selected options and recomputes the amount. All eight supplied T04 cases passed. The sample checkout stays read-only.
- R06, R10 and R14. Added matching intent and evidence checks for product and shipping payments. A server-only reconciliation helper checks synthetic provider responses. No live payment route is enabled. The product capture fixes the deadline at its India date plus 14 calendar days.
- R07. Receipt insertion requires a matching capture and an audited manual owner confirmation. Later changes cannot overwrite the issued snapshot.
- R12. Replaced automatic owner access with a local sign-in challenge and a private per-run code. Added digest-only grants, expiry and idle checks, logout, origin checks, CSRF validation, login throttling, a restricted proxy header list and browser security headers.
- Updated the [README](README.md) and documents 06 and 09. No HTTP contract changes.
- Backed up the existing local D1 directory under the ignored `.local/before-evidence-vKFQje/`. The database held zero orders. `npm run db:local` applied 0002. `npm run seed:local` succeeded. See the README for rollback.
- `python3 checks/verify.py` passed. Both built PNG pairs matched the original SHA-256 hashes. No private JPEGs or source maps appeared in public output.
- `npm run check` passed lint, contract generation checks, type checks, 6 local test groups and all builds. The migration test verified transaction rollback on a mismatched legacy order. T10, T14, T18 and T20 were checked with synthetic evidence and local SQL. T21 and T25 remained green.
- `CHROMIUM_PATH=/tmp/chromium npm run test:e2e` passed 11 tests in 36.4 seconds. No automated skips. T01, T02, T28 and T29 passed the covered browser checks. T06 rejected stale prices. T22 denied unauthenticated requests and revoked the session after logout.
- Chromium 158.0.8127.0 checked home, collection, checkout and dashboard at 320, 390, 768, 1024 and 1440 px in light and dark modes. Inspected 390 and 1440 px screenshots for each. Inspected the sign-in page at 320, 390 and 1440 px in both modes. Local evidence is in `test-results/`.
- An initial T04 test returned INVALID_LINES for an unknown group. Fixed validation order and reran it. Corrected TypeScript errors in the old session test and catalogue pagination. Vite still warns about Lucide client directives.
- No deployment, paid resource, real identity, live charge or email. Hosted CI, spoken screen reader, native browser zoom, other browser engines, Google token verification, Razorpay signatures and webhooks, courier verification and receipt delivery remain untested. The local checks do not certify release readiness.

### Next action

Continue P2 from the reviewed fixes. Read documents 03–06 and 09–11.
Implement the owner revision editor, publication controls and local image handling. Verify the real Google subject when test credentials are supplied.
Keep payment collection off. Do not expose the local identity adapter outside the preview.

## P1 · Visual system · 24 December 2026 · Codex

Branch `p1-visual-system` starts at tested P0 commit `a734a99`. Scope covers R01, R02 and R15.

### Change

- Added the shared header, navigation, footer, typography and theme controls in packages/ui. Updated both apps.
- Added local home, collection and read-only checkout previews. Use the [README](README.md) to start them.
- The four jar styles are synthetic fixtures. The bag uses the first pricing example. The shipping notice uses document 07. No payment can start.
- Used generated WebP images for layout review. Replace them with approved product, neutral collection and workshop photos before release. Keep unapproved policies, care and contact links out of the preview.
- Added local Fontsource files through npm and retained the three font licences. Lucide supplies icons. Vite ignored two Lucide client directives in each browser build.
- Updated the local server and static file checks for the routes, fonts and images. Browser tests use isolated ports 15173 and 15174 and temporary Miniflare D1.
- No contract, migration or API changes. No new contract conflicts. Keep the 14-calendar-day deadline from verified product payment. Issue the receipt only after manual owner confirmation.

### Results

- `python3 checks/verify.py` passed. The kit includes 47 operations. Both original PNG hashes matched.
- `npm run check` passed lint, generated types, TypeScript, 4 tests, both site builds, static scans and Worker compilation. No unit or integration failures or skips.
- `CHROMIUM_PATH=/tmp/chromium npm run test:e2e` passed 8 tests in 32.8 seconds on Chromium 158.0.8127.0. No automated failures or skips in the final run.
- T01 passed for both headers, logo names, alt text and all four page titles. SHA-256 matched both originals in both builds. Email and receipt checks remain open for P5.
- T02 passed. Each origin remembers the override. System follows device changes. Images retain their colours.
- T28 partially passed. Tested keyboard navigation, visible focus, Escape and focus return, mobile filters, no-match alerts, summary disclosure, accessible field names, reduced motion, font fallback and 200% CSS zoom. Used the accessibility tree. Did not run a spoken screen reader or native browser zoom. Dynamic total announcements await P3.
- T29 passed. Inspected home, collection, checkout and dashboard at 320, 390, 768, 1024 and 1440 px in light and dark modes. The grids had 1, 2, 3, 4 and 4 columns. No clipping or horizontal overflow was observed. Local evidence is in `test-results/{Home,Collection,Checkout,Owner}-{light,dark}-{width}.png`.
- Fixed initial WOFF rejection by using WOFF2. Fixed a nullable test value. The default preview port was occupied. Isolated the browser server. Five initial browser checks matched extra elements in closed dialogs. Narrowed the selectors and reran the suite.
- Hosted CI, other browsers and live services were not tested. No external credentials, deployments, real mail or charges were used.

### Next action

Start P2 from the tested P1 commit. Read documents 03–06, 09–11 and the SQL and HTTP contracts.
Replace the visual catalogue fixtures with published D1 revisions. Implement private owner authentication and local image handling. Run T03, T07, T08 and T22.
No owner decision blocks local P2. Owner identity, approved photos and catalogue details remain external release dependencies.

## P0 · Local foundation · 24 December 2026 · Codex

Branch `p0-foundation`. The original branch was `main` at `21ce643`.
Baseline commit `c426558` records the supplied kit and previous Astro removals.
The P0 implementation follows that commit. Local Wrangler and Astro files remain on disk.
The three private JPEGs stay outside Git.

### Scope and contracts

- R01, R06, R11 and R12 have local foundations. Later phases complete these requirements.
- Added React and Vite previews in apps/store and apps/owner. Added the Worker in apps/api.
- Added shared UI, validation and OpenAPI types in packages. Added scripts, tests and a local-only CI workflow.
- Document 06 refers to an audience field. OpenAPI identifies the audience with tags. Both the proxy and Worker use the tags. The contract files are unchanged.
- Migration 0001_initial.sql copies contracts/schema.sql exactly. See the [local recovery steps](README.md).
- P0 serves the seeded catalogue, dashboard summary and test inbox. Only the limit query is supported. Checkout returns a storage error during the quota simulation. Ordering remains off.
- The local owner cookie lasts for the test session. Replace the shortcut with verified owner access in P2. Do not expose the preview ports.

### Evidence

- The initial and final Python kit checks passed. Both PNG hashes match. The API contains 47 operations.
- npm ci passed with Node 22.23.4 and npm 10.9.9. npm warned that ESLint 9 is deprecated.
- npm run db:local and npm run seed:local passed with Miniflare. The integration test repeated both operations and checked foreign keys.
- npm run check passed. Generated types, formatting, ESLint, TypeScript, four tests and three builds passed.
- T21 passed. The simulated storage limit blocked both test payment purposes. The dashboard displayed the warning. Checkout returned 503.
- T25 passed. Live mode with mocks blocked build and seed. The static scans found no private JPEGs, source maps, credential markers or other payment providers.
- npm run test:e2e passed one Playwright test with Chromium 158.0.8127.0. The tests checked missing sessions, spoofed audiences and a foreign origin.
- Inspected both previews at 320, 390 and 1440 px in system light and dark modes. No horizontal overflow. Local evidence is in test-results/{store,owner}-{light,dark}-{width}.png.
- Earlier README link, formatting and type checks failed during development. All passed after corrections. Local sockets required sandbox approval.
- Hosted CI, external identity, payment, image, mail and storage integrations were not run. No deployment or paid resource was used. Other acceptance tests remain open.

### Next action

Start P1 from the tested P0 commit. Read documents 02, 03, 04, 10 and 11.
Build the shared visual system and fixture pages. Run T01, T02, T28 and T29.
No owner decision blocks P1. Keep sample content until the owner supplies the catalogue.
Complete the decisions in documents 01 and 12 before live sales.
