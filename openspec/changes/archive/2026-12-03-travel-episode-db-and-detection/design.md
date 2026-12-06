# Design: Travel Episode DB Layer and Smarter Detection

## Context

See `proposal.md` for motivation. Currently `detectTravelEpisodes` in `src/app/(main)/dashboard/family-budget/_components/lifestyle-transforms.ts` performs pure client-side grouping over ExternalProvider transactions and relies on a hardcoded `EXCLUDED_LIFESTYLE_DESTINATION_TAGS` set plus a permissive `TRAVEL_CATEGORY_REGEX` (`restaurant|cafe|dining|...`). Any un-bookended tag appearing on `>= 2` days in dining or foreign currency (e.g., `#wolt`, `#myheritage`) becomes a full trip episode and spawns untagged-candidate prompts.

This project uses Next.js 16 (App Router), Supabase PostgreSQL via REST/PostgREST (`resolveSupabaseCredentials`), `next-safe-action` (`authActionClient`), SWR client queries, and a strict layered backend (`src/lib/schemas/` -> `src/server/<domain>/db.ts` -> `src/server/services/` -> `src/server/actions/` and `src/app/api/v1/`).

## Goals / Non-Goals

**Goals:**
- Stop single-category merchants and recurring non-travel subscriptions from passing the un-bookended heuristic without hardcoding every brand in source code.
- Provide a fast, zero-waterfall Confirmed vs. Suggested episode workflow backed by Supabase.
- Allow users to manage ignored tags, confirm/dismiss clusters, and silence individual untagged candidates directly in the UI.
- Fix foreign-currency rollup display on episode cards and `categoryMap` propagation in `detectConcertEvents`.

**Non-Goals:**
- Bulk renaming tags across transactions or enforcing English-only tag entry (covered by sibling change `bulk-tag-rename-and-english-guard`).
- Automatic upstream ExternalProvider tag mutation on every confirm click (DB confirmation is primary; upstream `#travel` tagging stays an explicit optional button).
- Removing the 5,000-transaction client fetch window in `use-lifestyle-data.tsx` (tracked separately if historical depth needs pagination).

## Decisions

### 1. Stage A Heuristic: Core Travel vs. Supporting Categories + Recurrence Guard
- **Decision**: Split `TRAVEL_CATEGORY_REGEX` into:
  - `CORE_TRAVEL_CATEGORY_REGEX`: flight/airline/airplane, hotel/hostel/lodging/stay/nocleg/apartament, railway/intercity train, tour/wycieczka, car rental/ferry/airport/lotnicz.
  - `SUPPORTING_TRAVEL_CATEGORY_REGEX`: restaurant, cafe, dining, taxi, uber, bolt, bus, metro, local transit.
- **Un-bookended anchor rule**: Requires `durationMs >= 86_400_000`, `clusterTxs.length >= 2`, AND either:
  1. At least 1 transaction in `CORE_TRAVEL_CATEGORY_REGEX` within the cluster or its 300-day pre-booking window, OR
  2. Foreign-currency spending across `>= 2` distinct expense categories (or `>= 3` distinct calendar days).
- **Tag-level anti-subscription guard**: If an un-bookended destination tag has zero `CORE_TRAVEL_CATEGORY_REGEX` transactions across all history AND either (a) appears in only 1 distinct expense category, or (b) spans `>= 4` distinct calendar months within a 365-day period, reject it from heuristic anchor discovery.
- **Rationale**: Eliminates `#wolt` (single category Dining, no core travel) and `#myheritage` (single non-core category, no multi-category foreign travel) structurally, while preserving real un-bookended trips like `#maldives`. Explicit `#travel`/`#end-travel` bookends always bypass heuristics.
- **Alternative considered**: Pure ML/LLM classification. Rejected due to latency, network dependency, and lack of deterministic predictability.

### 2. Stage B Persistence: Two-Table Supabase Schema + Date-Window Matching
- **Decision**: Add `supabase/migrations/0007_travel_episodes_config.sql` with:
  1. `travel_tag_exclusions (tag TEXT PRIMARY KEY, category TEXT NOT NULL DEFAULT 'manual', is_built_in BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`
  2. `travel_episode_decisions (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), destination_tag TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('confirmed', 'dismissed')), start_date DATE NOT NULL, end_date DATE NOT NULL, display_name TEXT, dismissed_candidate_tx_ids TEXT[] NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`
- **Resilient matching**: Match a DB decision to a detected episode cluster when `decision.destination_tag === episode.destinationTag` and the intervals `[decision.start_date - 14d, decision.end_date + 14d]` and `[episode.startDate, episode.endDate]` overlap (selecting the closest midpoint if multiple decisions exist for a reused tag).
- **Rationale**: Existing `episode.id` (`trip-${destTag}-${yyyy-MM}-${index}`) shifts if transactions are added/re-clustered. Window overlap with ±14-day tolerance survives pre-booking/on-site edits cleanly.
- **Seeding**: Seed minimal structural defaults (`is_built_in = TRUE`: `subscription`, `subscriptions`, `sub`, `tax`, `taxes`, `zus`, `vat-7`, `vat`, `ppe`, `salary`, `transfer`, `cash`, `refund`, `wc`) and legacy merchant exclusions (`is_built_in = FALSE`: `wolt`, `myheritage`, `youtube`, `storytel`, `evernote`, `googledrive`, `polytopia`, `nizhelskyi`, `jetbrains`, `google`, `netflix`, `spotify`, `apple`, `icloud`) idempotently on first read (`seedIfEmpty` or SQL `ON CONFLICT DO NOTHING`) so users can un-ignore any merchant tag in the UI without code changes.

### 3. Zero-Waterfall Performance & Layered Architecture
- **Decision**:
  - `trips-concerts/page.tsx` remains a Server Component that preloads `getTravelConfig()` via `travel-config-service` and passes `initialTravelConfig` to `TripsConcertsDashboard` as SWR `fallbackData`.
  - `useTravelConfigQuery` (SWR key `["lifestyle", "travel-config"]`) reads `/api/v1/lifestyle/travel-config` for background revalidation, while all writes go through `next-safe-action` (`src/server/actions/travel-config-actions.ts`) with instant SWR `mutate(..., { optimisticData, revalidate: false })` + background revalidation.
  - `detectTravelEpisodes` stays pure in-memory O(N) on the client, accepting `travelConfig?: TravelConfig` and returning `{ confirmed: TravelEpisode[]; suggested: TravelEpisode[] }` (or keeping backward-compatible helper / overloads if existing callers/tests expect `TravelEpisode[]`, e.g., returning `{ confirmed, suggested }` from `detectTravelEpisodeTiers` while keeping `detectTravelEpisodes` or updating all callers cleanly).
  - **Confirm behavior**: Clicking **Confirm Trip** saves `status: 'confirmed'` to Supabase immediately (~0 ms optimistic). An optional secondary button ("Tag #travel upstream") remains available on confirmed cards without explicit bookends to write `#travel` / `#end-travel` back to ExternalProvider if desired.
- **Alternative considered**: Running travel detection server-side on every request. Rejected because `useLifestyleData` already holds the client transaction list in memory and client-side memoized detection (`~2-5 ms` for 5k txs) enables instant updates when linking untagged candidates or toggling confirmations.

### 4. Foreign-Currency Rollup & Concert Fixes
- **Decision**:
  - Extend `TravelEpisode` with `foreignCurrencySubtotals: Array<{ currency: string; amount: number }>` computed from `preBookingTransactions` + `onSiteTransactions` via `getConvertedTransactionAmount` whenever `currency !== defaultCurrency`.
  - Render `<MoneyValue mode="rollup" ... />` (or `PLN ...` + `orig. ...` subtext) on episode totals and expanded rows consistently using `getConvertedTransactionAmount`.
  - In `detectConcertEvents`, accept `categories` (`categoryMap`), pass it to `getConvertedTransactionAmount`, and filter out `EXCLUDED_TRAVEL_BOOKEND_TAGS` and active trip `destinationTag`s before picking `artistTag`.

## Risks / Trade-offs

- **[Risk] Initial table empty on fresh environments before migration runs** -> Mitigation: `SupabaseTravelConfigStore` follows the existing `presets/db.ts` pattern (`SupabasePresetStore` / `InMemoryPresetStore` + `setTestTravelConfigStore`) and gracefully handles empty tables via idempotent default seeding.
- **[Risk] Overlapping decisions on reused tags (e.g. two trips to Austria in the same month)** -> Mitigation: Match by closest interval midpoint and store exact `start_date`/`end_date` from the anchor window.
- **[Risk] Breaking existing unit tests calling `detectTravelEpisodes`** -> Mitigation: Keep `detectTravelEpisodes` returning `TravelEpisode[]` (confirmed + un-dismissed, or add `detectTravelEpisodeTiers` alongside it) and update `lifestyle-transforms.test.ts` cleanly so existing assertions are either preserved or explicitly upgraded.

## Migration Plan

1. Apply `supabase/migrations/0007_travel_episodes_config.sql` (idempotent `CREATE TABLE IF NOT EXISTS` + `INSERT ... ON CONFLICT DO NOTHING` seed).
2. Deploy service, actions, API route, and UI. Existing explicitly bookended trips (`#travel`/`#end-travel`) remain in **Confirmed Episodes** automatically with zero manual migration needed.
