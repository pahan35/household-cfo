# Design

## Context

Both branches now share a provider-port architecture and the same shared fixes. The remaining risk is procedural: verification steps live in conversation and planning notes instead of a reusable spec. The public tree and its reachable history must remain free of provider-specific tokens, and the Develop E2E workflow must authenticate its reset step with the bare mobile token. See `proposal.md` for motivation and `specs/` for the behavior contract.

## Goals / Non-Goals

**Goals:**
- Make cutover readiness reproducible from recorded gates rather than tribal knowledge.
- Keep the public branch and all of its reachable history clean of provider-specific tokens.
- Keep the E2E reset authentication requirement aligned with the `label:token` secret format.

**Non-Goals:**
- Executing the production data backfill or publishing branches.
- Changing Vercel environment values or keychain contents.
- Redesigning the provider port, its DTOs, or local data stores.

## Decisions

1. **Verification as a living capability** — add `release-cutover-verification` with recorded gate outcomes. Alternative: keep the checklist only in a planning markdown file; rejected because it is not versioned with behavior and cannot be validated.
2. **History scan over HEAD-only scan** — scan every reachable tree and commit message on the public tip. Alternative: scan only the working tree; rejected because a sanitized tip can still leak tokens through earlier commits.
3. **Bare token in the E2E reset** — strip the `label:` prefix with shell parameter expansion in the workflow and document it in `e2e-develop-testing`. Alternative: change the server to accept `label:token`; rejected because it weakens authentication semantics for all `/api/v1/*` clients.
4. **Deployed E2E as authority** — use the Develop Vercel deployment for E2E. Alternative: fix the local dev-server static chunk hang; rejected for cutover because it does not validate the deployed configuration.

## Risks / Trade-offs

- [History scan is read-only] → It reports tokens but does not rewrite history; a rewrite requires explicit approval and a force-push.
- [Shell token parsing assumes at most one `label:` prefix] → `${MOBILE_API_TOKENS#*:}` preserves bare tokens and strips one label; documented in the scenario.
- [Gate record is manual] → Each gate result must include the exact command or workflow run so a reviewer can reproduce it.
- [Spec archive changes living specs] → Archive only after the verification change is reviewed, so the main spec reflects the agreed contract.

## Migration Plan

1. Land the change artifacts on the public branch and merge them into the private overlay.
2. Run the recorded gates on both branches and retain the outputs.
3. Archive the change into living specs after review; then use the archived capability for future cutovers.

## Open Questions

None. Production backfill timing and branch publication remain operator decisions outside this verification change.
