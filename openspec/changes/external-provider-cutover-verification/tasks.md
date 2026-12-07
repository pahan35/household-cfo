# Tasks

## 1. Public surface and history audit

- [ ] 1.1 Scan the public checked-out tree with `npm run check:public-surface` and record a clean result, verifying zero provider-specific tokens in tracked files
- [ ] 1.2 Scan every commit reachable from the public tip with `npm run check:public-surface -- --ref <commit>` and scan commit messages for the same token, verifying no historical matches
- [ ] 1.3 If any match is found, record the exact ref and path and propose a sanitization or history-rewrite plan before publication; do not push until resolved

## 2. Cross-branch verification matrix

- [ ] 2.1 Run `npm run verify`, `npm test`, and `npm run build` on the public branch with real dependencies installed via `npm ci`, recording each exit code
- [ ] 2.2 Run the same three commands on the private overlay, recording each exit code and the staged public-surface guard result
- [ ] 2.3 Verify the public tip is an ancestor of the private tip and list the diff paths, confirming each is in the documented private-surface allowlist
- [ ] 2.4 Record a single readiness matrix with each gate, its command or workflow run, and pass/fail status; mark the release blocked if any gate fails

## 3. Develop E2E gate

- [ ] 3.1 Dispatch `.github/workflows/e2e-develop.yml` against the Develop deployment in mock mode and verify the seed-reset step returns `200 OK` with a bare Bearer token
- [ ] 3.2 Verify the workflow strips the `label:` prefix from a labeled `MOBILE_API_TOKENS` secret and leaves a bare token unchanged, then attach the Playwright report to the readiness matrix

## 4. Documentation alignment

- [ ] 4.1 Confirm the E2E reset requirement in `openspec/specs/e2e-develop-testing/spec.md` after archive describes the bare-token behavior and both token-format scenarios
- [ ] 4.2 Confirm the cutover plan records the verification matrix location and the history-audit result before any branch publication

## Workflow follow-up

- Archive this change after review, then re-run `openspec validate` on the archived capability.
- Obtain explicit approval before publishing either branch; this change does not authorize a push or a production backfill.
