# Tasks

## 1. Layout & Scrolling Fixes

- [x] 1.1 Add `min-h-0` to the `ScrollArea` and its parent flex container in `src/app/(main)/dashboard/family-budget/_components/category-expense-trace-sheet.tsx`, and verify that long transaction lists scroll smoothly without clipping behind `SheetFooter`.
- [x] 1.2 Add `shrink-0` and `whitespace-nowrap` to all account filter chip wrappers and buttons in `category-expense-trace-sheet.tsx`, and verify multi-account pills render on a single horizontal row without wrapping.

## 2. Inline Tag Editing & Prioritized Autocomplete

- [x] 2.1 Add a helper to merge category-local transaction tags ahead of household `knownTags` (deduplicated) and add unit tests in `src/app/(main)/dashboard/family-budget/_components/__tests__/category-expense-trace-helpers.test.ts` verifying ordering and deduplication.
- [x] 2.2 Pass `knownTags` from `BudgetOverviewDashboard` to `CategoryExpenseTraceSheet` and wire `MultiTagEditorPopover` with optimistic updates across `activeTransactions`, `baselineTransactions`, and `allTimeTransactions`.
- [x] 2.3 Run `npm run verify` and `npm test` to confirm type safety, formatting, and all unit tests pass.
