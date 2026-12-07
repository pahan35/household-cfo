# Design

## Context

See `proposal.md` for motivation. In `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx`, `BudgetSummaryCard` is placed in an `xl:col-span-12` grid slot and renders `displayRows` inside a single-column `flex-col gap-3.5`. Each `SortableBudgetRow` renders a header row (name, badges, last-tx badge, spent/limit, actions) stacked above a full-width `Progress` bar.

## Goals / Non-Goals

**Goals:**
- Reduce vertical height of "Budget Spent vs Limit" on desktop (`lg+` / `xl+`) by ~40–50%.
- Preserve all existing row capabilities: category selection, Smart Group expand/collapse, drag-and-drop reordering, foreign currency tooltips, period comparison deltas, and row action menus.

**Non-Goals:**
- Removing any existing data points (last transaction badge, delta, overrun badge, or currency tooltips).

## Decisions

1. **Responsive 2-column grid on `lg+` (Option A — Confirmed)**:
   - Render the category list as `grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-2` on desktop, giving each category card-row ~500–600px width (plenty of room for name, badges, amounts, and progress bar) while cutting vertical height in half.
   - Alternative considered: *Compact single-line horizontal rows* (name | progress bar | amounts on one line). That keeps `RestrictToVerticalAxis` drag-and-drop trivial, but squeezes badges (`Smart Group`, `Foreign`, `Overrun`, `LastTransactionBadge`) on narrower screens.
   - For `@dnd-kit/react` compatibility in a 2-column grid: remove `RestrictToVerticalAxis` so items can be dragged across columns (or switch to single-column when a "Reorder" mode is active).

