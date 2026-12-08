# Spec Delta

## ADDED Requirements

### Requirement: Category deep-linking and human-readable filter labels in Tag & Category Explorer
The Budget Overview screen SHALL provide navigation links from inspected categories to `/dashboard/family-budget/lifestyle` with a prefiltered `categoryId` query parameter, and the Tag & Category Explorer SHALL initialize its Historical Monthly Trend and Matching Transactions filter from `?categoryId=` while displaying the resolved category name rather than the raw category ID.

#### Scenario: Navigating from a Budget Overview category to its Lifestyle trend
- **WHEN** the user clicks the category trend link from the Category Expense Trace Sheet or Budget Spent vs Limit row
- **THEN** the application navigates to `/dashboard/family-budget/lifestyle?categoryId=<id>` and prefilters the Historical Monthly Trend chart and Matching Transactions list to that category

#### Scenario: Displaying category name instead of ID in the Historical Monthly Trend filter badge
- **WHEN** the Historical Monthly Trend filter is active for a category (`trendFilterType === "category"`)
- **THEN** the `Filter:` badge and the `Matching Transactions` description display the category's human-readable name resolved from `categoryMap` rather than its raw category ID
