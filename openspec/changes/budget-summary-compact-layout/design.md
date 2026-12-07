# Design

## Context

See `proposal.md` for motivation. In `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx`, `BudgetSummaryCard` sits in an `xl:col-span-12` slot and renders `displayRows` as full-width linear `Progress` rows. Even a 2-column linear bar layout leaves too much horizontal slack per row and still stacks vertically.

## Goals / Non-Goals

**Goals:**
- Fit **3–4 categories per row** on desktop (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`) using compact tiles with a circular/ring progress indicator.
- Keep drag-and-drop reordering intuitive and effortless in a 2D grid.
- Preserve all existing capabilities: category trace click, Smart Group expand/collapse, foreign currency tooltips, period comparison deltas, last-transaction indicator, and row action menus.

**Non-Goals:**
- Removing any existing data points (last transaction badge, delta, overrun indicator, or currency tooltips).

## Decisions

1. **Circular / Ring Progress Tile (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`)**:
   - Build a lightweight, theme-token-aware SVG progress ring (`size-12` or `size-14`, `strokeWidth`, `stroke-dasharray` / `stroke-dashoffset` with `tabular-nums` percentage inside, using `text-destructive` for overruns and `text-primary` / semantic tokens otherwise).
   - Pair the ring on the left with compact category metadata on the right: category name (clickable to open `CategoryExpenseTraceSheet`), spent / limit amounts, delta, and compact status badges / last-tx indicator.
   - Alternative considered: *2-column linear progress bar grid*. Rejected because 3–4 ring-progress tiles per row use horizontal space much more efficiently and reduce vertical scrolling by 3–4x.

2. **2D Drag-and-Drop UX/UI**:
   - Remove `RestrictToVerticalAxis` from `useSortable` in `SortableBudgetRow` so `@dnd-kit/react` supports 2D grid reordering across both rows and columns.
   - Make the `GripVertical` drag handle easy to discover and grab (subtle muted visibility at rest, full contrast on hover/focus) and style the dragged/placeholder tile clearly (`ring-2 ring-primary/40 opacity-50` or dashed slot) so users immediately see where the tile will land.

3. **Smart Group Expansion in Grid**:
   - When a Smart Group tile is expanded, render its child categories cleanly (e.g., as a compact nested list inside a spanning `col-span-full` panel directly below the group or an inline expandable section) so neighboring tiles in the grid stay aligned.

## Risks / Trade-offs

- [Dense tile width on `xl:grid-cols-4` (~280–320px per tile)] → Use compact icon/badge sizing, truncate long category names with title/tooltip, and keep secondary metadata (e.g. `LastTransactionBadge` or foreign conversion) compact or tooltip-backed.
