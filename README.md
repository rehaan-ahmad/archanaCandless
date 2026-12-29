# अर्चना Candles · Build kit

**Edition 1.0 · 24 December 2026 · India · INR**

## Check the complete local build

Use Node.js 22.23.4, npm 10.9.9 and Python 3.10 or later.
Stop the preview first. Use a Playwright Chromium installation or set `CHROMIUM_PATH` to the browser executable.

Run `npm run verify:local` from the repository root. This command checks the kit and branch history, reinstalls the locked dependencies, runs the local checks, builds both sites and the Worker, then tests both delivery methods in Chromium. It stops at the first failed step.
The tests migrate and seed temporary local databases. They leave the preview database and owner code alone. Review screenshots and the synthetic receipt under the ignored `test-results/` folder.

## Run the local preview

Use Node.js 22.23.4 and npm 10.9.9. Use Python 3.10 or later for the kit check.
Keep this repository private. Use synthetic data only.

1. Run `python3 checks/verify.py`.
2. Run `npm ci`.
3. Run `npm run dev`.
4. Open the store at `http://localhost:5173`.
5. Open the owner dashboard at `http://localhost:5174`.
6. Read the current code from `.local/owner-code` in a private editor.
7. Enter the code in the owner sign-in form.
8. Stop the preview with Ctrl+C before running database commands.

The store has local previews at `/`, `/shop`, `/p/rose-jar` and `/checkout`.
The Worker reads published revisions from local D1. It checks the selected options and prices each bag line.
Use the product page to add a gift. Review the bag and enter synthetic details at checkout. Reloading clears private text. Hidden products and stale revisions block checkout.
Use the theme selector on each site to choose System, Light or Dark.
Playwright uses separate ports 15173 and 15174 with a temporary database.

The preview builds the sites at startup. Restart it after edits.
The proxies call one local Worker on loopback port 8787.
Direct requests lack the private binding token.
Each preview start generates a private access code. Restarting invalidates the previous code and sessions.
Keep the code out of logs, screenshots and Git. Anyone with access to this file can sign in.
Use a trusted local OS account. Do not share or tunnel the ports.
The local identity adapter does not verify a Google identity. Live access remains disabled.
The Worker uses Miniflare D1 and blocks outgoing service calls.
The preview uses [local defaults](contracts/config.example.env). Leave credentials empty.
Set `SIMULATE_STORAGE_FULL=true` for the storage alert. All live operations are off.

### Keep secrets out of Git

Use empty example values. Keep private configuration in ignored local files.
Run `git config --local core.hooksPath .githooks` in a new clone to check the index before each commit and check outgoing history before each push.
If you already use hooks, combine the checks in `.githooks` with your existing hooks. The hooks apply while this branch is checked out.
Run `python3 checks/scan_secrets.py --history` to check all file versions on the current branch.
The scanner prints locations and rule names. It checks common patterns only.
CI also checks the history reachable from its checkout. Never merge an old branch containing flagged examples into a clean branch.
If a credential was issued, revoke or rotate it at its provider and review its use. Removing the file alone leaves the value in history.

### Try the local catalogue

1. Open **Categories** in the owner dashboard to add a category or change its position.
2. Open **Products**.
3. Select **Duplicate** on a sample candle.
4. Give the copy a new name and a unique slug.
5. Check the description, price, category, options and photo descriptions.
6. Select **Preview product**.
7. Select **Save draft**.
8. Select **Publish** on the saved row.
9. Open `/shop` in a separate store window.
10. Select **Hide** in the owner window.
11. Refresh the store to check that the item is gone.

An edit creates a new draft. The store keeps the last published revision until you publish again or hide the item.
If another tab saves first, copy your unsaved changes before you reload.
Use only synthetic photos. The local adapter accepts JPEG, PNG and WebP files up to 5 MB.
It stores converted photos in the ignored `.local/photos` directory. Keep this directory with its matching D1 backup.
Removing a photo from a draft leaves earlier revisions intact.
The store can serve an uploaded photo only while a visible published revision uses it.
The four bundled sample images remain static fixtures.

## Root commands

| Command | Result |
|---|---|
| `npm ci` | Install the locked workspace dependencies. |
| `npm run dev` | Apply migrations, seed the local database and start both sites and the Worker. |
| `npm run db:local` | Apply pending numbered migrations in a local D1 batch per file. |
| `npm run seed:local` | Apply migrations and add four synthetic candles including the Rose jar. |
| `npm run contracts` | Generate TypeScript definitions from the supplied OpenAPI file. |
| `npm run lint` | Check generated definitions, formatting and ESLint rules. |
| `npm run typecheck` | Check all TypeScript workspaces, tests and scripts. |
| `npm test` | Run unit tests and temporary D1 integration tests. |
| `npm run test:e2e` | Run Playwright with a temporary local database. |
| `npm run build` | Build each site in its own dist directory, inspect static output and compile the Worker separately. |
| `npm run backup:local` | Save local D1 and private files. Restore a copy and check its integrity. |
| `npm run secrets` | Check the local index and changed files for common credential patterns. |
| `npm run verify:local` | Run the complete local build and browser checks from a clean install. |
| `npm run check` | Scan for credentials. Run lint, type checks, local tests and the build. |

Install Chromium with `npx playwright install chromium` before the browser test.
Alternatively, set `CHROMIUM_PATH` to a local executable.
Screenshots go to the ignored `test-results/` directory.

### Local migration recovery

Stop the preview before copying or moving data.
Save a private copy of `.local/d1` before a migration if the directory exists.
To roll back, move the changed directory aside.
Restore the copy with the matching code version.
Migration 0002 stops if it finds inconsistent historical capture, deadline or settlement records.
Review the private evidence before retrying. Never change a deadline to make an upgrade pass.
For a fresh local database, run `npm run seed:local` with no existing D1 directory.
Keep the release checks in the [release record](docs/12-release.md).

## Document map

| Read | Use |
|---|---|
| [01 · Requirements](docs/01-requirements.md) | Fix the scope. Identify open decisions. |
| [02 · Reference review](docs/02-design.md) | Set the layout, spacing, colours and type. |
| [03 · Store](docs/03-store.md) | Build selection, customisation, checkout and tracking. |
| [04 · Dashboard](docs/04-dashboard.md) | Publish products. Confirm orders. Prepare consignments. |
| [05 · System](docs/05-system.md) | Connect the two sites to one database. |
| [06 · Data and API](docs/06-contracts.md) | Implement the storage rules and HTTP operations. |
| [07 · Payments and delivery](docs/07-payments.md) | Verify payments. Record shipping charges and refunds. |
| [08 · Gmail and receipts](docs/08-messages.md) | Set up the email queue. Use the message templates. |
| [09 · Protection and policies](docs/09-protection.md) | Protect addresses, files, sessions and payment data. |
| [10 · Build sequence](docs/10-build.md) | Work in small, testable changes. |
| [11 · Acceptance tests](docs/11-tests.md) | Test critical paths and recovery. |
| [12 · Release](docs/12-release.md) | Configure, release, monitor and restore the service. |
| [13 · Sources and terms](docs/13-sources.md) | Verify external rules. Use one term for each concept. |

## Files for implementation

| File | Use |
|---|---|
| [AGENTS.md](AGENTS.md) | Shared instructions for both tools |
| [Design tokens](contracts/theme.css) | Implement both themes and the system setting |
| [Database](contracts/schema.sql) | Test the proposed initial D1 schema locally |
| [HTTP contract](contracts/openapi.json) | Generate request types and test route access |
| [Calculation cases](contracts/examples.json) | Test totals, dates and option validation |
| [Configuration sample](contracts/config.example.env) | Separate browser values from secrets |
| [Input checks](checks/verify.py) | Verify the kit with the Python standard library |
| [Original wordmark](assets/brand/wordmark.png) · [Original seal](assets/brand/seal.png) | Use these files without changes |

## First review

Ask the tool to show one candle in both themes. Change its label. Inspect the bag.
Then publish a second candle from the dashboard. Check the public listing in a separate browser.
Do this before you connect a live payment account.

### Run a synthetic order

1. Start the preview with Chromium installed for Playwright. Set `CHROMIUM_PATH` if needed.
2. Add the Rose jar with the Rose choice, a label and quantity two.
3. Enter synthetic contact and address data. Accept the local test terms.
4. Review ₹1,096.00 and use the Razorpay simulation.
5. Check the payment if checkout closes. A signed local event updates the order independently.
6. Open **Orders** in the owner site. Verify payment and feasibility.
7. Confirm the order to issue a single product receipt.
8. Use **Mail queue** and **Send to local inbox** to run one batch. The preview also runs it every five minutes.
9. Open the receipt PDF and the single-use status link from the local inbox.
10. Start production and mark the order packed.

The inbox is in memory. It clears on restart. Private receipt PDFs stay under `.local/documents`.
Use **Resend** with a reason only after checking whether the previous message arrived.
The local adapter does not contact Razorpay, Gmail or Drive.

### Test dispatch and refunds

1. Use a packed test order. Check India Post before a fallback service.
2. Enter the packed dimensions, gross weight, transit days and exact written test quote.
3. Attach a synthetic PDF, JPEG or PNG. Keep all evidence private.
4. Select Razorpay or direct courier collection. Save the quote.
5. Request the private payment. Run the local mail queue.
6. For Razorpay, open the test payment link in the local inbox. Simulate payment.
7. For direct payment, enter the displayed local courier test reference and select the evidence file. Verify the payment.
8. Return to the order. Attach the actual test courier receipt. Enter the tracking code.
9. Confirm handover before dispatch. Record delivery after verification.
10. For a test refund, sign in again if needed. Select the original payment. Record the amount and reason.

Use separate synthetic files for the quote, payment evidence and courier receipt. The server rejects an exact copy of the quote in either later step. The owner must still verify the document contents.
If a refund response is lost, retry the same amount and reason on the same page. After reloading, check the refund history before submitting another request.
A full product refund cancels outstanding postage requests. It preserves the original receipt and deadline.

Withdraw an unpaid quote before creating a replacement. The local fixed-amount link expires after 24 hours.
The direct reference represents a synthetic courier lookup. No courier booking takes place.
Keep the ignored `.local/evidence` folder with the matching private database.

### Review the local release

1. Enter a synthetic dispatch PIN in **Settings**.
2. Select **Pause new orders** to stop new checkout. Existing payments and status links remain available.
3. Open **Content**. Select a page. Save a draft.
4. Review the preview. Select **Publish locally** to update the local store.
5. Review the test terms, delivery, privacy, returns and receipt pages. Publishing revised terms requires fresh acceptance for new checkout.
6. Keep live collection off. All owner approvals in [the release checklist](docs/12-release.md) remain open.

The [staging plan](scripts/staging.example.json) uses reserved placeholder addresses. It has no database ID or credentials.
The build rejects this configuration until nonlocal adapters are implemented and approved.
Set `SIMULATE_STORAGE_FULL=true` before startup to try the quota alert and payment block.
Use `SIMULATE_STORAGE_PERCENT=75` for a warning or `SIMULATE_STORAGE_PERCENT=90` for a critical alert. These percentages are test inputs.
Use only synthetic data. The inbox is temporary.

### Check a local backup

1. Stop the preview to keep files consistent with the database.
2. Run `npm run backup:local`. Keep the printed snapshot name private.
3. To verify that snapshot again, run `npm run backup:local -- snapshot-XXXXXX`. Replace the last six characters with the saved suffix.
4. Check the restored order and payment counts. Compare receipt files and transaction references privately before any recovery.

The command saves SQLite snapshots, photos, documents and evidence under `.local/backups`. Each restore uses a new directory under `.local/restores`.
The command checks file hashes, database integrity and foreign keys. It leaves the working database in place.
Keep these directories private. They contain unencrypted records. The local owner code and temporary inbox are excluded.
Never replay sent mail automatically. Follow the recovery procedure in document 12 before switching to a restored database.
