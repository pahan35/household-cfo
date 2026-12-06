# Proposal: Travel Episode DB Layer and Smarter Detection

## Why

The Trips & Concerts analyzer (`/dashboard/family-budget/lifestyle/trips-concerts`) still traps non-travel merchants such as `#wolt` and `#myheritage` into false-positive travel episodes (e.g., `"Wolt (Jan 2024)"`, `"Myheritage (Jun 2024)"`) because any tag appearing on two or more transactions in a dining or foreign-currency category qualifies as an un-bookended trip anchor and triggers untagged-candidate discovery on domestic spending days. Relying on a hardcoded brand denylist in application code requires a code change for every new recurring merchant tag and lacks a persistent user confirmation or dismissal workflow.

## What Changes

- **Two-Tier Travel Heuristic (Stage A)**:
  - Split travel category matching into core travel categories (flights, airlines, hotels, hostels, lodging, intercity rail, tours, car rental) and supporting on-site categories (restaurants, cafes, dining, local taxi/Uber).
  - Require un-bookended heuristic trip anchors to span multiple days with at least two transactions and present either at least one core travel transaction (in the cluster or its 300-day pre-booking window) or multi-category / multi-day foreign-currency spending, while rejecting tags that appear solely in a single non-core category or recur steadily across 4+ months per year without core travel.
  - Slim the code-level exclusion list to minimal structural non-travel tags (`subscription`, `sub`, `tax`, `zus`, `vat-7`, `vat`, `ppe`, `salary`, `transfer`, `cash`, `refund`, `wc`), moving merchant/brand exclusions to the database.
- **Confirmed vs. Suggested Episode Tiering & Fast Supabase Config Layer (Stage B)**:
  - Introduce `travel_tag_exclusions` and `travel_episode_decisions` tables in Supabase (`0007_travel_episodes_config.sql`) to persist ignored tags, trip confirmations/dismissals matched by `(destination_tag, [start_date, end_date])` with a ±14-day tolerance, and dismissed untagged candidate transaction IDs.
  - Server-preload travel configuration in `trips-concerts/page.tsx` and pass it as SWR `fallbackData` so pure client-side O(N) detection runs with zero client fetch waterfall and instant optimistic UI updates.
  - Separate **Confirmed Episodes** (explicit `#travel`/`#end-travel` bookends or DB-confirmed) from a **Suggested Trips** tray so un-bookended detections never inflate KPI totals or trigger untagged-candidate scanning until confirmed.
  - Provide UI controls to confirm (DB-only by default, with optional upstream `#travel` sync), dismiss a cluster, ignore a `#tag` permanently, manage ignored tags in a popover/drawer, and dismiss noisy untagged candidates.
- **Trips & Concerts Accuracy Fixes**:
  - Pass `categoryMap` to `getConvertedTransactionAmount` inside `detectConcertEvents` and ignore travel/bookend tags when extracting `artistTag`.
  - Aggregate original foreign-currency subtotals on `TravelEpisode` and render analytical rollup totals (`PLN ...` primary + `orig. €...` secondary) on episode cards.

## Capabilities

### New Capabilities
<!-- None -->

### Modified Capabilities
- `trip-and-concert-costing`: Tighten un-bookended travel heuristic (core vs. supporting categories and recurrence guard), introduce Confirmed vs. Suggested episode tiering backed by persistent DB decisions and dynamic tag exclusions, support per-candidate dismissal in untagged trip window reviews, and enforce foreign-currency rollup rendering and concert FX category resolution.

## Impact

- **Database**: New migration `supabase/migrations/0007_travel_episodes_config.sql`.
- **Schemas, Stores & Services**: `src/lib/schemas/travel-config.ts`, `src/server/lifestyle/travel-config-db.ts`, `src/server/services/travel-config-service.ts`, `src/server/actions/travel-config-actions.ts`, `src/app/api/v1/lifestyle/travel-config/route.ts`.
- **Detection & UI**: `src/app/(main)/dashboard/family-budget/_components/lifestyle-transforms.ts`, `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/page.tsx`, `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/trips-concerts-dashboard.tsx`, and SWR hook integration.
- **Tests**: Unit tests for `TravelConfigStore`, `travel-config-service`, `/api/v1/lifestyle/travel-config`, and `lifestyle-transforms.test.ts`.
