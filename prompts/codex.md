# Codex · Implementation prompts

Open the extracted project root. Use the first prompt once. Use the second prompt for the next phase.
Use the third prompt to review work from another tool.

## Start

```text
Read AGENTS.md, README.md, HANDOFF.md and documents 01, 05, 06 and 10.
Inspect the current branch and local files. Preserve existing changes.
Run python3 checks/verify.py.
Implement P0. Create the two React applications and the Worker service.
Set up local D1, test adapters, shared validation, scripts and CI.
Keep all services local. Do not deploy or connect a live account.
Use the supplied contracts. Record any discrepancy before changing a contract.
Run the P0 checks. Update HANDOFF.md with evidence and the next phase.
```

## Continue

```text
Read AGENTS.md and the most recent HANDOFF.md entry.
Identify the next incomplete phase in docs/10-build.md.
Read the documents and contracts for that phase.
Implement the phase in a small, reviewable change.
Use local fixtures for any service that has no credentials.
Test the acceptance IDs assigned to this phase.
Inspect changed screens in light and dark modes at phone and desktop widths.
Record exact results, skipped tests and external dependencies in HANDOFF.md.
Keep the original order deadline and manual receipt rule.
```

## Review a handoff

```text
Review the changed files against the phase requirements and acceptance tests.
Inspect the actual diff. Reproduce defects with synthetic data.
Check server prices, payment evidence, receipt timing, public assets and owner access.
Report findings by severity with file paths, reproduction steps and expected results.
List untested behaviour. Keep the working tree unchanged for this review.
```
