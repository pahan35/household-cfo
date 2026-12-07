# Spec Delta

## ADDED Requirements

### Requirement: Compact 3-4 column ring-progress layout for Budget Spent vs Limit
The "Budget Spent vs Limit" card on `/dashboard/family-budget/budget-overview` SHALL display categories as compact tiles with a circular/ring progress indicator arranged in a responsive multi-column grid (3 to 4 columns on desktop viewports) so vertical list height is minimized without sacrificing readability of category names, spent-vs-limit amounts, deltas, or status badges.

#### Scenario: Viewing Budget Spent vs Limit on desktop viewports
- **WHEN** the user views the "Budget Spent vs Limit" card on a desktop viewport (`lg` / `xl`)
- **THEN** category tiles are arranged in a 3-column (`lg`) to 4-column (`xl`) responsive grid, each displaying a circular/ring progress indicator, category name, spent-vs-limit amounts, and relevant status badges

#### Scenario: Convenient 2D drag-and-drop reordering and Smart Group expansion
- **WHEN** the user drags a category tile by its handle in custom-order mode or expands a Smart Group
- **THEN** the user can reorder tiles freely across rows and columns with clear drag feedback, and Smart Group child breakdowns expand cleanly without breaking grid alignment
