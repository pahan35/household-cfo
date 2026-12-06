# Spec Delta: transaction-tag-editor

## MODIFIED Requirements

### Requirement: Interactive multi-tag visualization and editing

The transaction ledger SHALL display all existing tags for each transaction as distinct visual badges. Clicking on a transaction's tags or an add-tag button SHALL open an interactive multi-tag editor popover that allows adding, removing, and autocompleting tags while enforcing English-only tag naming except for exempted Polish accounting tags (`zus`, `vat`, `vat-7`, `pit`, `pit-5`, `pit-28`, `pit-36`, `cit`, `ppe`, `jdg`, `nfz`, `pcc`, `kpir`, `ryczalt`, `us`, `kantor`).

#### Scenario: Adding a tag with autocomplete
- **WHEN** the user opens the tag editor popover on a transaction, types a tag name, and confirms or selects an existing tag from the suggestions
- **THEN** the tag is appended to the transaction's tags array and persisted upstream via `updateTransactionTags`

#### Scenario: Removing an existing tag
- **WHEN** the user clicks the remove icon on a tag chip in the tag editor
- **THEN** the tag is removed from the transaction and the updated tags list is persisted upstream via `updateTransactionTags`

#### Scenario: Normalizing tag format on entry
- **WHEN** a user enters a tag with or without a leading `#` (e.g. `travel` or `#travel`)
- **THEN** the tag editor normalizes the tag format consistently before saving

#### Scenario: Blocking Polish diacritics and suggesting English equivalents on entry
- **WHEN** a user enters a non-accounting tag containing Polish diacritics (e.g. `#podróż`) or a known Polish tag (e.g. `#malediwy`)
- **THEN** the editor blocks or warns against saving the non-English tag, displays an English suggestion (e.g. `Use #maldives instead?`), and allows applying `#zus` or `#vat-7` without warning

## ADDED Requirements

### Requirement: Bulk tag rename and merge across transaction history

The system SHALL allow renaming or merging any tag across all matching non-deleted transactions in the synced ledger (including transactions older than the client display window), persisting updates upstream with bounded concurrency, reporting failed items for retry, and cascading the rename to travel episode decisions and tag exclusions.

#### Scenario: Previewing and executing a bulk tag rename
- **WHEN** the user initiates a rename from `#malediwy` to `#maldives` from an episode badge or the tag manager
- **THEN** the preview reports the total matching transaction count across full history and executing updates all matching transactions upstream, refreshes local state, and updates any `#malediwy` travel episode decisions or tag exclusions to `#maldives`

#### Scenario: Merging into an existing target tag without duplicates
- **WHEN** the user renames `#malediwy` to `#maldives` on a transaction that already contains `#maldives`
- **THEN** the system deduplicates the resulting tag list on that transaction rather than storing duplicate `#maldives` entries

### Requirement: Non-English tag cleanup queue and English UI defaults

The tag management UI SHALL scan existing transaction tags outside the accounting exemption list, surface non-English candidates (Polish diacritics or known Polish words) in a one-click cleanup queue, and use English-only tag examples across UI placeholders and empty states.

#### Scenario: Surfacing legacy Polish tags for one-click migration
- **WHEN** existing transactions carry `#malediwy` or `#wakacje`
- **THEN** the tag manager lists them under non-English cleanup suggestions paired with `#maldives` and `#vacation` for immediate bulk rename
