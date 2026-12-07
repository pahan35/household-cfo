# Tasks

## 1. Ring Progress & 3-4 Column Grid Layout

- [ ] 1.1 Create a compact SVG circular/ring progress indicator component (theme-token-aware, overrun styling, centered `%`) in `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx` (or a co-located helper).
- [ ] 1.2 Update `BudgetSummaryCard` and `SortableBudgetRow` to render as compact ring-progress tiles in a `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` grid, ensuring category names, spent/limit amounts, deltas, badges, and Smart Group child expansion stay clean and unclipped.

## 2. 2D Drag-and-Drop & Verification

- [ ] 2.1 Remove `RestrictToVerticalAxis` from `SortableBudgetRow` and polish drag-handle discoverability and active/placeholder tile styling for smooth 2D grid reordering across rows and columns.
- [ ] 2.2 Run `npm run verify` and `npm test` to confirm type safety, formatting, and unit tests pass.
