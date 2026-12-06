# Proposal: Bulk Tag Rename and English Tagging Enforcement

## Why

Historical ExternalProvider transactions still carry Polish destination and lifestyle tags (such as `#malediwy`), and ExternalProvider's upstream UI only supports editing tags one transaction at a time. Without a bulk rename/merge tool that spans the full synced transaction store and cascades into travel episode configuration, cleaning up legacy tags is tedious and risks leaving orphaned trip confirmations. In parallel, without an entry-time guardrail, non-English tags can continue creeping into new transactions alongside legitimate Polish accounting tags (`#zus`, `#vat-7`, `#pit`, `#ppe`).

## What Changes

- **Bulk Tag Rename & Merge Workflow**:
  - Add a server-backed preview and batch rename service querying all non-deleted matching transactions from the local synced store (never limited by the 5,000-row client fetch window), computing affected counts, date spans, and merge detection when the target tag already exists.
  - Execute upstream `updateTransaction` mutations with bounded concurrency (4–5 in-flight), updating local persistence/cache, returning `{ updatedCount, failedIds }` with retry support, and cascading the tag rename into `travel_episode_decisions` and `travel_tag_exclusions`.
  - Expose an inline rename trigger on Trips & Concerts episode `#destinationTag` badges and a global "Manage & Rename Tags" dialog with live progress and a non-English cleanup queue.
- **English-Only Tag Enforcement (with Polish Accounting Exception)**:
  - Introduce a shared `tag-language-guard` utility with an explicit accounting exemption allowlist (`zus`, `vat`, `vat-7`, `pit`, `pit-5`, `pit-28`, `pit-36`, `cit`, `ppe`, `jdg`, `nfz`, `pcc`, `kpir`, `ryczalt`, `us`, `kantor`), Polish diacritics detection, and a built-in Polish-to-English suggestion map (e.g., `malediwy -> maldives`, `wlochy -> italy`, `wakacje -> vacation`, `nocleg -> lodging`).
  - Integrate entry-time English validation and 1-click suggestions into `MultiTagEditorPopover`, `TravelBookendAssistant`, and the Bulk Tag Rename dialog.
  - Replace Polish tag examples in dashboard placeholders and empty states (`malediwy` -> `maldives`) while retaining Polish category-name regexes only where existing ExternalProvider categories use Polish names.

## Capabilities

### New Capabilities
<!-- None -->

### Modified Capabilities
- `transaction-tag-editor`: Add bulk tag rename/merge across full transaction history (cascading to travel episode config), English-only tag validation with Polish accounting exemptions, and a non-English tag cleanup queue.

## Impact

- **Schemas, Services & Actions**: `src/lib/schemas/tag-management.ts`, `src/lib/tag-language-guard.ts`, `src/server/services/tag-rename-service.ts`, `src/server/actions/tag-rename-actions.ts`, plus `TravelConfigStore` cascade helper.
- **UI Components**: `src/app/(main)/dashboard/family-budget/_components/multi-tag-editor-popover.tsx`, `src/app/(main)/dashboard/family-budget/_components/bulk-tag-rename-dialog.tsx`, `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/trips-concerts-dashboard.tsx`, `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/travel-bookend-assistant.tsx`.
- **Tests**: Unit tests for `tag-language-guard`, `tag-rename-service`, and `multi-tag-editor-popover`.
