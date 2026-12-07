# Design

## Context

See `proposal.md` for motivation. In `src/app/(main)/dashboard/family-budget/lifestyle/tag-category-explorer.tsx`:
- When `trendFilterType === "category"`, `trendFilterValue` stores `slice.id` (e.g. a UUID). Lines 417 (`Filter: {trendFilterValue}`) and 545 (`Transactions matching active filter: ${trendFilterValue}`) render the raw ID instead of looking up `categoryMap.get(trendFilterValue)?.name`.
- `TagCategoryExplorer` currently manages `trendFilterType` and `trendFilterValue` purely in local `useState` without reading URL search params.

## Goals / Non-Goals

**Goals:**
- Resolve category IDs to display names in `TagCategoryExplorer`'s `Filter:` badge and `Matching Transactions` description.
- Support `?categoryId=<id>` (and smart group / comma-separated IDs if applicable) on `/dashboard/family-budget/lifestyle` to prefilter the trend chart and transaction feed.
- Add a clean "View Trend" link from `CategoryExpenseTraceSheet` (and `BudgetSummaryCard` row menu) to `/dashboard/family-budget/lifestyle?categoryId=...`.

**Non-Goals (Deferred to Future Exploration / Phase 2):**
- Inline tag editing (`MultiTagEditorPopover`) inside `Matching Transactions` on `/dashboard/family-budget/lifestyle`.
- Filtering by paying account inside `TagCategoryExplorer`.

## Decisions

1. **Label resolution**: Add a `trendFilterDisplayLabel` memo in `TagCategoryExplorer` that resolves `categoryMap.get(trendFilterValue)?.name ?? trendFilterValue` when `trendFilterType === "category"`, and uses `trendFilterValue` directly for `"unified-category"` and `"tag"`.
2. **URL parameter initialization**: Read `useSearchParams().get("categoryId")` in `TagCategoryExplorer` to initialize `trendFilterType = "category"` and `trendFilterValue = categoryId` (and optionally sync or clear on user reset).

## Open Questions (For Future Exploration)

- Should `Matching Transactions` in `TagCategoryExplorer` reuse `MultiTagEditorPopover` directly on each row, and should `useLifestyleData` expose a `knownTags` list + optimistic updater?
- Should `TagCategoryExplorer` also support an account filter strip (mirroring `CategoryExpenseTraceSheet` / `RecentTransactionsCard`)?
- How should Smart Group categories (multiple child IDs) be represented when deep-linking from Budget Overview to Lifestyle (`unified-category` name vs comma-separated `categoryIds`)?
