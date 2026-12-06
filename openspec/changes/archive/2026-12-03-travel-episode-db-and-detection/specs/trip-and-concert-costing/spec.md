# Spec Delta: trip-and-concert-costing

## MODIFIED Requirements

### Requirement: Travel episode detection and reused destination tag splitting

The Trips & Concerts analyzer (`/dashboard/family-budget/lifestyle/trips-concerts`) SHALL detect travel episodes by identifying valid travel destination tags and grouping their transactions into distinct chronological trips. The analyzer SHALL:

1. Exclude structural non-travel tags (including `subscription`, `subscriptions`, `sub`, `tax`, `taxes`, `zus`, `vat-7`, `vat`, `ppe`, `salary`, `transfer`, `cash`, `refund`, `wc`), dynamically persisted tag exclusions, and non-travel categories (`Tax`, `Utility`, `Housing`, `Insurance`, `Salary`, `Debt`, `Software & Tools`) from initiating destination tag discovery.
2. Prioritize explicit `#travel` and `#end-travel` bookend tags over un-bookended heuristic clusters. When a destination tag contains an explicit `#travel` bookend, all prior transactions sharing that destination tag within a 300-day lookback window SHALL be attributed as pre-trip bookings of that bookended episode and SHALL NOT be promoted to independent un-bookended stay anchors.
3. For destination tags lacking explicit bookends, identify an on-site stay anchor via an un-bookended heuristic requiring a multi-day cluster (`>= 24 hours`, `>= 2` transactions) backed by either at least one core travel category transaction (flights, airlines, lodging/hotels, intercity rail, tours, car rental) in the cluster or its 300-day pre-booking window, OR foreign-currency spending spanning at least 2 distinct expense categories (or 3+ distinct calendar days). The analyzer SHALL reject un-bookended tags that appear solely in a single non-core category or recur across 4 or more distinct calendar months in a year without core travel categories, and SHALL NOT treat isolated single-day single transactions or pure pre-booking clusters as standalone on-site travel episodes.
4. Look back up to 300 days prior to the on-site stay anchor start date and attribute any transactions sharing that destination tag in travel or transit categories (`Airplane tickets`, `Railway tickets`, `Hotels`, `Transport`, etc.) as pre-trip bookings of that upcoming episode, regardless of gaps exceeding 60 days between pre-trip payments.
5. Split reused destination tags (e.g. `#Austria`, `#Maldives`) into separate episodes when separate on-site stay anchors occur across different years or periods separated by more than 60 days.
6. Reliably decode upstream timestamps in .NET ticks, Unix milliseconds, Unix seconds, or ISO 8601 strings into valid calendar dates without throwing runtime invalid time value errors.
7. Resolve transaction native currency hierarchically from `tx.destinationCurrencyId`, `tx.sourceCurrencyId`, destination category `currencyId`, category name suffix, or source account `currencyId`, and convert foreign-currency amounts (such as UAH, USD, EUR) to the default reporting currency using exchange rates.
8. Present episode totals and breakdown rows in analytical rollup mode: converted default reporting currency primary (e.g., `PLN 4,250.00`) and original foreign currency secondary (e.g., `orig. €980.00`) when foreign spending occurred.

#### Scenario: Explicit bookends prevent pre-trip booking cluster from creating duplicate ghost trip

- **GIVEN** 5 transactions tagged with `#madeira` between Oct 10 and Oct 24 (totaling PLN 8,978.83 for flights and hotel bookings), followed by an on-site trip from Nov 09 to Nov 22 tagged with `#madeira`, `#travel`, and `#end-travel`
- **WHEN** the travel episode detector processes the transactions
- **THEN** it generates a single `Madeira (Nov 2023)` episode with Pre-booking = `PLN 8,978.83` and On-site = `PLN 8,016.53`, and creates ZERO duplicate episodes for October 2023

#### Scenario: Foreign-currency transaction amounts converted accurately to default reporting currency

- **WHEN** a transaction is recorded in a foreign currency such as UAH (e.g. 149 UAH) or USD via its category or account without explicit transaction-level currency id
- **THEN** the analyzer resolves the native currency from the category or account and converts the amount to the default reporting currency (e.g. PLN) via exchange rates rather than displaying the native foreign amount 1:1 in default currency

#### Scenario: Displaying episode spending with foreign currency breakdown

- **GIVEN** a travel episode with accommodation paid in EUR (€800 = PLN 3,440) and domestic train tickets in PLN (PLN 200)
- **WHEN** the episode card renders its total and category breakdown
- **THEN** the primary total displays `PLN 3,640.00` and the secondary line reflects the foreign subtotal `orig. €800.00`

#### Scenario: Reused destination tag split into separate trip episodes

- **WHEN** a destination tag such as `#Austria` appears on transactions across multiple years or separated by more than 60 days between on-site stays (or bounded by `#travel` and `#end-travel`)
- **THEN** the analyzer creates distinct chronological trip episodes (e.g. `Austria (Jul 2025)` and `Austria (Feb 2026)`) and attaches pre-trip bookings to their corresponding episode

#### Scenario: Long-gap pre-trip booking lookback without bookends

- **WHEN** a destination tag such as `#maldives` has a flight down payment in May 2025, a hotel balance payment in August 2025, and an on-site stay from late September to October 2025 without `#travel` bookends
- **THEN** the analyzer identifies the September on-site stay anchor, looks back across the 90+ day gaps, and attributes both the May and August payments as pre-trip bookings of the single `Maldives (Sep 2025)` episode instead of creating multiple 1-day ghost episodes

#### Scenario: Recurring subscription and tax tags excluded from travel episodes

- **WHEN** transactions are tagged with `#zus`, `#vat-7`, `#ppe`, `#youtube`, `#storytel`, `#evernote`, or `#subscription` appearing 3 or more times across history
- **THEN** the analyzer excludes them from destination tags and creates zero travel episodes for those tags

#### Scenario: Delivery and single-category foreign tags excluded from travel episodes

- **WHEN** un-bookended transactions use single-category merchant/delivery tags such as `#wolt` (only Dining/Restaurant) or `#myheritage` (single non-core category charges without multi-category foreign travel)
- **THEN** the analyzer excludes them from travel episodes and creates zero confirmed or suggested episodes for those tags

#### Scenario: Upstream transactions with .NET ticks formatted without errors

- **WHEN** travel transactions provide timestamps as .NET ticks (values exceeding $10^{16}$)
- **THEN** the analyzer decodes them to valid calendar dates and formats episode names (e.g. `Rome (Oct 2024)`) and episode ranges without runtime errors

### Requirement: Untagged window candidate discovery and explicit tag linking

For each **confirmed** travel episode with a verified multi-day or bookend-confirmed `[startDate, endDate]` window, the analyzer SHALL scan for untagged expense transactions occurring within that date window, prioritize foreign-currency and travel-relevant category charges, exclude any candidate transaction IDs previously dismissed for that episode, and present remaining candidates in an explicit confirmation checklist.

The analyzer SHALL NOT run untagged candidate discovery on unconfirmed suggested clusters or single-day isolated non-travel clusters. The system SHALL NOT silently include untagged candidate transactions in the confirmed trip total until the user selects and confirms them, which SHALL persist the destination tag upstream via `updateTransactionTags`.

#### Scenario: Confirming and linking untagged transactions within a trip window

- **WHEN** an untagged transaction occurs between a confirmed trip's `#travel` start date and `#end-travel` end date (or DB-confirmed multi-day on-site anchor) and the user selects it in the "Untagged in Trip Window" review checklist and clicks "Link to Trip"
- **THEN** `updateTransactionTags` persists the trip's destination tag onto the transaction upstream and the transaction moves into the confirmed trip TCO breakdown

#### Scenario: Disallow untagged review generation on non-travel single-day events

- **WHEN** an unconfirmed or single-day transaction cluster does not meet on-site travel criteria
- **THEN** the untagged candidate scanner does not execute for that date, preventing domestic non-travel expenses from appearing as trip review candidates

#### Scenario: Disallow untagged review generation on unconfirmed suggested clusters

- **WHEN** a multi-day heuristic cluster remains in the unconfirmed Suggested tier
- **THEN** the untagged candidate scanner does not execute for that cluster until the user confirms it, preventing unconfirmed trips from inflating the Untagged Candidates KPI

#### Scenario: Dismissing noisy untagged candidates from a confirmed trip window

- **WHEN** a user clicks dismiss on an untagged domestic candidate inside a confirmed trip's review checklist
- **THEN** that transaction ID is persisted in the episode's dismissed candidate list and immediately removed from the checklist and Untagged Candidates KPI

### Requirement: Concert event costing and trip-overlap attribution

The analyzer SHALL identify concert events via `#concert` paired with an artist/event tag (excluding bookend and destination tags such as `#travel`, `#end-travel`, and overlapping trip destination tags), resolve foreign-currency amounts using category and account currency metadata, aggregate separate ticket purchases into a single concert event, classify each concert as **Local (In-Town)**, **Out-of-Town Concert Trip**, or **Concert inside a Travel**, and provide a toggle between **Direct Concert Cost** (tickets + concert-day spend) and **With Allocated Trip Overhead** when a concert overlaps a broader travel episode without double-counting in grand totals.

#### Scenario: Viewing a concert occurring inside a broader travel episode

- **WHEN** a concert event (`#concert` + event tag) falls within the date window of a multi-day trip episode
- **THEN** the concert card displays both its Direct Concert Cost and its Trip-Overlap badge, and the overall Trips & Concerts summary avoids double-counting the shared travel transactions

#### Scenario: Resolving foreign-currency concert tickets from category or account currency

- **WHEN** a concert transaction is recorded in a foreign-currency category or source account without explicit transaction-level currency IDs
- **THEN** the analyzer resolves its native currency via the category map and converts the ticket cost into the default reporting currency

## ADDED Requirements

### Requirement: Confirmed vs. suggested travel episode tiering

The Trips & Concerts analyzer SHALL classify detected travel episodes into **Confirmed Episodes** (bounded by explicit `#travel`/`#end-travel` tags or persisted as `confirmed` in travel configuration) and **Suggested Episodes** (un-bookended heuristic matches with no persisted decision). Only Confirmed Episodes SHALL contribute to Total Travel TCO, Travel Episodes KPI counts, and untagged window candidate discovery.

#### Scenario: Un-bookended heuristic trip appears in Suggested tray without inflating KPIs

- **GIVEN** an un-bookended multi-day `#maldives` cluster with no prior confirmation or dismissal
- **WHEN** the Trips & Concerts dashboard renders
- **THEN** `Maldives` appears in the "Suggested Travel Episodes" section with Confirm, Dismiss, and Ignore Tag actions, and does not increment Total Travel TCO or Untagged Candidates until confirmed

#### Scenario: Confirming a suggested episode promotes it immediately

- **WHEN** the user clicks "Confirm Trip" on a suggested episode
- **THEN** the decision is saved persistently, the episode moves optimistically into Confirmed Episodes, KPI totals update, and untagged candidate discovery runs for its window

### Requirement: Persistent travel episode decisions and dynamic tag exclusions

The system SHALL persist travel episode decisions (`confirmed` or `dismissed` matched by `destination_tag` and `[start_date, end_date]` overlap within 14 days) and user-managed tag exclusions in PostgreSQL, preloaded server-side into the Trips & Concerts page with optimistic UI updates and an in-app manager to add or remove ignored tags without code changes.

#### Scenario: Dismissing a specific cluster vs. ignoring a tag permanently

- **WHEN** the user clicks "Dismiss" on a suggested cluster
- **THEN** only that `(destination_tag, date window)` decision is persisted as `dismissed` while future trips with the same tag can still be detected

#### Scenario: Managing excluded tags from the UI without code deployments

- **WHEN** the user clicks "Ignore #tag" on a suggested cluster or adds/removes a tag in the "Manage Ignored Tags" popover
- **THEN** the exclusion list updates in PostgreSQL, persists across reloads, and immediately re-filters detected episodes without requiring a page reload or code change
