# Spec Delta

## ADDED Requirements

### Requirement: Compact responsive layout for Budget Spent vs Limit
The "Budget Spent vs Limit" card on `/dashboard/family-budget/budget-overview` SHALL utilize horizontal space on wide viewports (`lg` / `xl` and above) via a compact multi-column or single-line row layout so that vertical list height is reduced without truncating category names, spent-vs-limit amounts, or status badges, while preserving drag-and-drop reordering and smart-group expansion.

#### Scenario: Viewing Budget Spent vs Limit on desktop viewports
- **WHEN** the user views the "Budget Spent vs Limit" card on a desktop viewport (`lg` / `xl`)
- **THEN** category rows are arranged in a space-efficient layout (such as a 2-column responsive grid or compact single-line rows) that significantly reduces total vertical height compared to full-width stacked rows

#### Scenario: Reordering and expanding Smart Groups in compact layout
- **WHEN** the user drags a category row to reorder or expands a Smart Group in the "Budget Spent vs Limit" card
- **THEN** drag-and-drop reordering and Smart Group child expansion continue to function cleanly without visual overlap
