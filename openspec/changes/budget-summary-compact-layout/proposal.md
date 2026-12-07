# Proposal

## Why

The "Budget Spent vs Limit" card (`BudgetSummaryCard`) on `/dashboard/family-budget/budget-overview` spans the full 12-column dashboard width (`xl:col-span-12`) and renders each category as a single-column stacked row (title/badges/amounts above a full-width progress bar). On wide screens this wastes horizontal space and makes the category list unnecessarily tall vertically—even a 2-column bar layout leaves excess horizontal stretch.

## What Changes

- Replace the full-width linear progress bar rows in `BudgetSummaryCard` with compact category tiles featuring a **circular/ring progress indicator** arranged in a responsive **3–4 column grid** on desktop (`lg:grid-cols-3 xl:grid-cols-4`).
- Preserve convenient 2D drag-and-drop reordering UX/UI across the multi-column grid (clear drag handle, drag preview/placeholder feedback, and 2D pointer movement without vertical-axis lock), along with Smart Group expansion, badges, deltas, and foreign-currency tooltips.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `budget-overview`: Add responsive 3–4 column ring-progress tile layout and 2D drag-and-drop reordering requirements for the "Budget Spent vs Limit" category list.

## Impact

- `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx`
