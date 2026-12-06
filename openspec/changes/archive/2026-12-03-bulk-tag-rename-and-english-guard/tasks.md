# Tasks

## 1. Shared English Tag Guardrail

- [x] 1.1 Create `src/lib/tag-language-guard.ts` with `ACCOUNTING_EXEMPTION_TAGS`, Polish diacritic detection, `POLISH_TAG_SUGGESTIONS` dictionary, `validateTagLanguage`, and `findNonEnglishTags`; add unit tests in `src/lib/__tests__/tag-language-guard.test.ts` and verify with `npm test`.
- [x] 1.2 Integrate `validateTagLanguage` into `src/app/(main)/dashboard/family-budget/_components/multi-tag-editor-popover.tsx` and `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/travel-bookend-assistant.tsx` with inline error/suggestion UI and 1-click English replacement; verify with `npm test`.
- [x] 1.3 Replace Polish tag examples in UI copy and placeholders (`malediwy` -> `maldives`) in `travel-bookend-assistant.tsx` and `trips-concerts-dashboard.tsx`, preserving Polish category-name regexes only where upstream ExternalProvider categories are named in Polish; verify with `npm run verify`.

## 2. Server-Backed Bulk Tag Rename & Config Cascade

- [x] 2.1 Create Zod DTOs in `src/lib/schemas/tag-management.ts` for rename preview and rename execution (`fromTag`, `toTag`, optional `retryTxIds`, result counts, and `failedIds`); verify with `npm run verify`.
- [x] 2.2 Implement `previewTagRename` and `executeTagRename` in `src/server/services/tag-rename-service.ts` reading all non-deleted transactions from `ExternalProviderStore`, deduplicating target tags on merge, updating upstream via `ExternalProviderAdapter` with bounded concurrency (4–5), and cascading tag renames into `TravelConfigStore` (`travel_episode_decisions` and `travel_tag_exclusions`).
- [x] 2.3 Add unit tests in `src/server/services/__tests__/tag-rename-service.test.ts` covering full-history matching beyond 5,000 rows, duplicate-free merge, partial failure reporting (`failedIds`), and `TravelConfigStore` cascade; verify with `npm test`.
- [x] 2.4 Expose `previewTagRenameAction` and `executeTagRenameAction` in `src/server/actions/tag-rename-actions.ts` built on `authActionClient`; verify with `npm run verify`.

## 3. Bulk Tag Rename & Cleanup Queue UI

- [x] 3.1 Create `src/app/(main)/dashboard/family-budget/_components/bulk-tag-rename-dialog.tsx` supporting tag selection, non-English cleanup queue, live preview (matched count, date range, merge indicator), English target validation, progress/retry UI, and SWR/context refresh.
- [x] 3.2 Wire inline rename trigger on `#destinationTag` badges and a "Manage Tags" button in `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/trips-concerts-dashboard.tsx`.
- [x] 3.3 Run `npm test` and `npm run verify` (`biome check && tsc --noEmit`) and confirm all tests, formatting, and strict types pass cleanly.

## Workflow follow-up

- Apply after `travel-episode-db-and-detection` (or adjust `TravelConfigStore` cascade if applied standalone).
- Commit milestones progressively during implementation and run `openspec archive bulk-tag-rename-and-english-guard` once complete.
