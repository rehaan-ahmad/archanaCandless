# Work record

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
