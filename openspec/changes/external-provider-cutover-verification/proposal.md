# Proposal

## Why

The public and private branches now share one provider-port architecture, but cutover still depends on manual checks: the public tree must stay free of provider-specific tokens (including in history), both branches must pass the same verification matrix, and the Develop E2E reset must authenticate with the correct token form. Without a durable verification contract, a future sync can silently reintroduce drift or skip a gate.

## What Changes

- Add a verification capability that defines the pre-cutover gates for branch alignment, static checks, tests, build, E2E, environment safety, and history cleanliness.
- Correct the `e2e-develop-testing` requirement for the pre-test reset: `MOBILE_API_TOKENS` may be stored as `label:token`, and the workflow must send the bare token as the Bearer credential.
- Record the checks as an executable checklist so a future agent or operator can verify readiness without rediscovering the migration context.

## Capabilities

### New Capabilities

- `release-cutover-verification`: Defines the verification gates that must pass before the public branch and its private overlay are considered cutover-ready, including history and token-surface checks.

### Modified Capabilities

- `e2e-develop-testing`: Changes the pre-test reset requirement from sending the raw `MOBILE_API_TOKENS` value to sending the bare token extracted from a possible `label:token` pair.

## Impact

- `openspec/specs/release-cutover-verification/spec.md` (new living spec after archive).
- `openspec/specs/e2e-develop-testing/spec.md` (reset-token requirement).
- `.github/workflows/e2e-develop.yml` (already fixed to strip the label prefix).
- Verification tooling: `npm run verify`, `npm test`, `npm run build`, `npm run check:public-surface`, and the Develop E2E workflow.
