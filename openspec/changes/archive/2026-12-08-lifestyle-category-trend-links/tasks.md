# Tasks

## 1. Phase 1 — Deep-Linking & Category Name Display

- [x] 1.1 Fix `TagCategoryExplorer` (`src/app/(main)/dashboard/family-budget/lifestyle/tag-category-explorer.tsx`) to resolve `categoryMap.get(trendFilterValue)?.name` in the `Historical Monthly Trend` `Filter:` badge and `Matching Transactions` description, and verify no raw category IDs are displayed.
- [x] 1.2 Support `?categoryId=` query parameter in `TagCategoryExplorer` to prefilter `Historical Monthly Trend` and `Matching Transactions` on load, and add unit tests for filter label resolution.
- [x] 1.3 Add a "View Trend" link to `/dashboard/family-budget/lifestyle?categoryId=...` in `CategoryExpenseTraceSheet` (and `BudgetSummaryCard` row menu) and verify navigation prefilters the Lifestyle explorer.
- [x] 1.4 Run `npm run verify` and `npm test` to confirm Phase 1 compiles and passes tests.

Phase 2 exploration moved to `lifestyle-inline-tags-and-account-filters`.
