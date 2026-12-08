# Proposal

## Why

In the Budget Overview's Category Expense Trace Sheet (`CategoryExpenseTraceSheet`), three usability issues currently block smooth inspection and categorization:
1. Scrolling inside the transaction list is broken when there are more transactions than fit on screen, clipping the bottom rows behind the footer.
2. The Accounts filter chip strip wraps text onto two lines inside pills when multiple accounts are present, making the header area cramped.
3. Users can view `#tags` on transactions in the trace sheet, but cannot add or edit tags inline without navigating away to the full Ledger.

## What Changes

- Constrain the `ScrollArea` flex container (`min-h-0`) in `CategoryExpenseTraceSheet` so long transaction lists scroll cleanly between the account strip and sheet footer.
- Enforce single-row horizontal scrolling with `shrink-0 whitespace-nowrap` on all account filter chip wrappers so account pills never wrap onto two lines.
- Add inline multi-tag editing (`MultiTagEditorPopover`) to each transaction row in `CategoryExpenseTraceSheet`, with optimistic updates across active, baseline, and all-time transaction lists and autocomplete suggestions that prioritize tags used in the current category first followed by remaining household tags.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `budget-overview`: Add scrolling, single-row horizontal account chip layout, and inline multi-tag editing requirements for the Category Expense Trace Sheet.

## Impact

- `src/app/(main)/dashboard/family-budget/_components/category-expense-trace-sheet.tsx`
- `src/app/(main)/dashboard/family-budget/_components/budget-overview-dashboard.tsx` (passing household `knownTags` if available)
- `src/app/(main)/dashboard/family-budget/_components/__tests__/` (unit tests for tag prioritization / trace sheet helpers)
