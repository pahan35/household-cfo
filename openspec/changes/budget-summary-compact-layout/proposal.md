# Proposal

## Why

The "Budget Spent vs Limit" card (`BudgetSummaryCard`) on `/dashboard/family-budget/budget-overview` spans the full 12-column dashboard width (`xl:col-span-12`) and renders each category as a single-column stacked row (title/badges/amounts above a full-width progress bar). On wide screens this wastes horizontal space and makes the category list unnecessarily tall vertically.

## What Changes

- Optimize the horizontal and vertical density of the "Budget Spent vs Limit" category list in `BudgetSummaryCard` so more categories fit comfortably above the fold on desktop viewports while preserving readability, badges, tooltips, and drag-and-drop reordering.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `budget-overview`: Add responsive multi-column / compact layout requirements for the "Budget Spent vs Limit" category list on wide viewports.

## Impact

- `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx`
