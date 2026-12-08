# Spec Delta

## ADDED Requirements

### Requirement: Category Expense Trace Sheet scrolling and single-row account strip
The Category Expense Trace Sheet SHALL constrain its transaction list viewport within the sheet's remaining vertical height so that lists exceeding the viewport scroll smoothly between the account filter strip and sheet footer, and SHALL render the account filter chips as a single-row horizontally scrollable strip without wrapping chip labels onto multiple lines.

#### Scenario: Scrolling long transaction lists inside the trace sheet
- **WHEN** the Category Expense Trace Sheet displays more transactions than fit vertically in the sheet body
- **THEN** the transaction list scrolls vertically within the bounded `ScrollArea` viewport while keeping the sheet header, period tabs, account filter strip, and footer visible and unclipped

#### Scenario: Single-row horizontal account filter chips with multiple accounts
- **WHEN** the Category Expense Trace Sheet displays multiple paying accounts in the account filter strip
- **THEN** each account chip renders on a single line (`whitespace-nowrap shrink-0`) inside a single-row horizontally scrollable strip without multi-line text wrapping

### Requirement: Inline transaction tag editing in Category Expense Trace Sheet
The Category Expense Trace Sheet SHALL allow users to add, remove, and autocomplete `#tags` directly on any transaction row via the multi-tag editor popover, prioritizing tags already used in the inspected category's loaded transactions before remaining household tags.

#### Scenario: Adding or removing tags on a trace sheet transaction
- **WHEN** a user clicks a transaction's tag area or add-tag trigger inside the Category Expense Trace Sheet and adds or removes a tag
- **THEN** the sheet optimistically updates the transaction's tags across the active, baseline, and all-time views and persists the change via `updateTransactionTags`

#### Scenario: Prioritized tag autocomplete suggestions
- **WHEN** the user opens the tag editor popover on a transaction in the Category Expense Trace Sheet
- **THEN** autocomplete suggestions list tags present in the inspected category's loaded transactions first, followed by other known household tags
