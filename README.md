# अर्चना Candles · Build kit

**Edition 1.0 · 24 December 2026 · India · INR**

Use this folder to build the customer store and the owner dashboard. It contains specifications, reference files and checks. The application is not installed.

## Start here

1. Extract the ZIP file.
2. Open the folder that contains `AGENTS.md` in Codex or Google Antigravity.
3. Keep the folder private. The reference images contain other brands.
4. Read [Scope and decisions](docs/01-requirements.md).
5. Run `python3 checks/verify.py` from this folder. Use Python 3.10 or later.
6. Paste the first prompt from the [Codex guide](prompts/codex.md) or the [Antigravity guide](prompts/antigravity.md).
7. Use one tool for changes at a time. Give the other tool the review prompt.
8. Record the result in [HANDOFF.md](HANDOFF.md).

The initial check tests the supplied files. It cannot test an application that does not exist yet.
Use test data until the owner completes the [release record](docs/12-release.md).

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
