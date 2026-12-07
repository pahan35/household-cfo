# Design

## Context

See `proposal.md` for motivation. Currently in `src/app/(main)/dashboard/family-budget/_components/category-expense-trace-sheet.tsx`:
- `<ScrollArea className="flex-1 px-6">` lacks `min-h-0`, so CSS Flexbox (`min-height: auto`) expands `ScrollArea` to its content height instead of clamping to the viewport, preventing scrolling.
- Non-foreign-currency account chips are wrapped in `<div key={acc.accountId}>{chip}</div>` without `shrink-0`, and the `<button>` lacks `whitespace-nowrap`, causing text inside pills to wrap onto two lines when multiple accounts are present.
- Transaction tags are rendered as static `<span>` pills, whereas `recent-transactions-card.tsx` already uses `MultiTagEditorPopover` (`multi-tag-editor-popover.tsx`).

## Goals / Non-Goals

**Goals:**
- Fix vertical scrolling in `CategoryExpenseTraceSheet` for any transaction count.
- Keep the Accounts filter strip as a clean, single-row horizontally scrollable strip (`shrink-0 whitespace-nowrap`).
- Reuse `MultiTagEditorPopover` for inline tag editing with optimistic state updates and category-first tag ordering.

**Non-Goals:**
- Changing `src/components/ui/scroll-area.tsx` (which is a shared UI primitive).
- Modifying `MultiTagEditorPopover`'s filtering algorithm (it already preserves input order in `filterKnownTags`).

## Decisions

1. **Viewport constraint**: Add `min-h-0` to `<ScrollArea className="min-h-0 flex-1 px-6">` (and `min-h-0` on its parent flex column) rather than editing `src/components/ui/scroll-area.tsx`.
2. **Accounts strip**: Keep single-row `overflow-x-auto` (per user preference over `flex-wrap`), add `shrink-0` to every chip wrapper (including the `<div>` fallback for non-foreign accounts) and `whitespace-nowrap` to chip buttons.
3. **Prioritized `knownTags`**: Compute a deduplicated array `[...categoryTags, ...otherKnownTags]` where `categoryTags` are extracted from `activeTransactions`, `baselineTransactions`, and `allTimeTransactions`, and `otherKnownTags` come from an optional `knownTags?: string[]` prop passed by `BudgetOverviewDashboard` (derived from `periodTransactions` / `recentTransactions`). `filterKnownTags` preserves input order, so category tags appear first automatically.
4. **Optimistic update**: `handleTransactionTagsChange(tx, newTags)` updates `activeTransactions`, `baselineTransactions`, and `allTimeTransactions` in place and rolls back on error from `updateTransactionTags(tx, newTags)`.

## Risks / Trade-offs

- [Horizontal scroll discoverability on macOS with hidden scrollbars] → Keep `overflow-x-auto` with subtle padding and clean chip spacing; can revisit if 6+ accounts become common.
