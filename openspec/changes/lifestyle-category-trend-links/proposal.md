# Proposal

## Why

The Budget Overview screen does not have a per-category trend chart, while `/dashboard/family-budget/lifestyle` (`Tag & Category Explorer`) already provides a "Historical Monthly Trend" chart and "Matching Transactions" feed. Linking directly from any category in Budget Overview to the Lifestyle explorer with that category prefiltered avoids duplicating chart UI, and fixes a bug where the Lifestyle explorer's `Filter:` badge displays the raw category ID instead of the category name.

> **Status Note (Intentionally Open / Ongoing Exploration):** This change covers the initial deep-linking and category-name display fix, while leaving the change open for further exploration of Lifestyle & Tags improvements (such as inline tag editing in `Matching Transactions` and account filtering).

## What Changes

- Add deep-link actions from Budget Overview categories (in `CategoryExpenseTraceSheet` and/or `BudgetSummaryCard`) to `/dashboard/family-budget/lifestyle?categoryId=<id>` so users can jump straight to a category's historical trend.
- Read `?categoryId=` query parameter in `TagCategoryExplorer` to prefilter the Historical Monthly Trend chart and Matching Transactions feed.
- Fix the `Historical Monthly Trend` `Filter:` badge and `Matching Transactions` description in `TagCategoryExplorer` to resolve and display the human-readable category name instead of the raw category ID.
- **Future Exploration (Open)**: Track follow-up improvements for `/dashboard/family-budget/lifestyle` (inline tagging in `Matching Transactions`, filtering by account, etc.).

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `tag-and-category-statistics`: Support `?categoryId=` deep-link prefiltering and display resolved category names (not raw IDs) in the active trend filter label and matching transactions description.

## Impact

- `src/app/(main)/dashboard/family-budget/lifestyle/tag-category-explorer.tsx`
- `src/app/(main)/dashboard/family-budget/_components/category-expense-trace-sheet.tsx`
- `src/app/(main)/dashboard/family-budget/_components/budget-summary-card.tsx`
