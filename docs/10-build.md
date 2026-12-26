# 10 · Build sequence

Work on one phase at a time. Use a branch for the phase. Start each phase from the last tested commit.
Use the same root folder for both tools. Never let two tools edit the same working tree at the same time.

## Phase plan

| Phase | Create or change | Result to demonstrate | Tests |
|---|---|---|---|
| P0 · Foundation | Inspect existing files. Create npm workspaces, typed builds, local configuration and CI. | Run both sites and the API locally. Deny remote test access. | Kit check, T21, T25 |
| P1 · Visual system | Import tokens, logos, typography, grids, navigation and footer. | Show home, collection and checkout with local fixtures in both themes. | T01, T02, T28, T29 |
| P2 · Catalogue | Add local D1, revisions, owner authentication, image adapter and publishing. | Publish a product. View it in another browser. Hide it. | T03, T07, T08, T22 |
| P3 · Customisation | Add option controls, label preview, price calculation, bag and address form. | Configure two gifts. Edit one. Restore the bag. | T04–T06, T23, T30 |
| P4 · Product payment | Create intents, Checkout, callbacks, webhooks and reconciliation. | Simulate success, closure, retries and late events. | T09–T12, T26 |
| P5 · Confirmation | Add owner queue, order detail, production view, email jobs, receipts and status access. | Confirm one paid order. Render the PDF. Recover from failed email. | T13–T15, T23–T24 |
| P6 · Fulfilment | Add private quotes, direct evidence, links, dispatch, delivery, refunds and reminders. | Complete each shipping method with separate test orders. | T16–T20, T27 |
| P7 · Release review | Add policies, accessibility checks, quotas, backup, recovery and staging configuration. | Demonstrate the release checklist in test mode. | T01–T30 |

## Repository setup

1. Inspect the repository history. Preserve any existing application.
2. If the extracted folder has no repository, initialise Git locally.
3. Ignore local secrets, customer records, logs, generated files and private reference images.
4. Keep the specification and brand assets in an authorised private repository.
5. Use a maintained Node.js LTS release. Pin Node and npm in the project.
6. Create typed packages and use one dependency lockfile.
7. Copy the tested SQL into a numbered migration. Verify it in local D1.
8. Add a synthetic seed command. Make it refuse a live database.
9. Document all root scripts in the application README. Keep this document map accessible.

## Required command interface

These npm commands are targets for P0. They do not exist in the documentation kit.

| Command | Expected result |
|---|---|
| `npm ci` | Install the locked dependencies. |
| `npm run dev` | Start store, dashboard and local Worker with test data. |
| `npm run db:local` | Apply pending local migrations. Never contact production. |
| `npm run seed:local` | Load synthetic examples into a local database. |
| `npm run lint` | Check formatting and static rules. |
| `npm run typecheck` | Check all packages. |
| `npm test` | Run unit and integration tests without live calls. |
| `npm run test:e2e` | Run Playwright against the local services. |
| `npm run build` | Produce separate public directories and verify Worker compilation. |
| `npm run check` | Run lint, type checks, tests and build. |

## Review gates

- Compare all changed pages at 390 px and 1440 px. Check overflow at 320 px.
- Read the generated API paths against the contract. Add contract tests for each new route.
- Run the affected failure cases. Record exact results. Never treat a skipped test as a pass.
- Search the public output for credentials, screenshots, source maps with sensitive data and unsupported payment options.
- Update the work record. Keep migration and rollback instructions with the related change.
- Use small commits such as `feat(store) add configurable candle options`.
- Tag a release only after acceptance. Keep live deployment separate from development.

[Return to the build kit](../README.md)
