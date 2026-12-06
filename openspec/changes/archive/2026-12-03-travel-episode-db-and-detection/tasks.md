# Tasks

## 1. Database Schema, Schemas & Store Layer

- [x] 1.1 Create `supabase/migrations/0007_travel_episodes_config.sql` defining `travel_tag_exclusions` and `travel_episode_decisions` tables, indexes, and idempotent seed rows for structural and legacy merchant exclusions; verify SQL syntax and migration numbering.
- [x] 1.2 Create Zod DTOs in `src/lib/schemas/travel-config.ts` for tag exclusions, episode decisions (`confirmed` | `dismissed`), and candidate transaction dismissals; verify with `npm run verify`.
- [x] 1.3 Implement `TravelConfigStore`, `SupabaseTravelConfigStore`, and `InMemoryTravelConfigStore` (with `getTravelConfigStore` / `setTestTravelConfigStore`) in `src/server/lifestyle/travel-config-db.ts`, plus unit tests in `src/server/lifestyle/__tests__/travel-config-db.test.ts` covering CRUD, seed idempotency, and window matching; verify with `npm test`.

## 2. Service, Server Actions & REST Endpoint

- [x] 2.1 Implement pure transport-agnostic functions in `src/server/services/travel-config-service.ts` (`getTravelConfig`, `upsertEpisodeDecision`, `deleteEpisodeDecision`, `dismissUntaggedCandidate`, `addTagExclusion`, `removeTagExclusion`) and unit tests in `src/server/services/__tests__/travel-config-service.test.ts`; verify with `npm test`.
- [x] 2.2 Expose `next-safe-action` Server Actions in `src/server/actions/travel-config-actions.ts` built on `authActionClient` and add `GET` route in `src/app/api/v1/lifestyle/travel-config/route.ts` wrapped in `handleV1`; add route tests in `src/app/api/v1/__tests__/routes.test.ts` and verify with `npm test`.

## 3. Smarter Detection Engine & Concert/Rollup Fixes

- [x] 3.1 Split `TRAVEL_CATEGORY_REGEX` into `CORE_TRAVEL_CATEGORY_REGEX` and `SUPPORTING_TRAVEL_CATEGORY_REGEX` in `src/app/(main)/dashboard/family-budget/_components/lifestyle-transforms.ts`, implement the multi-category/core-travel un-bookended rule and single-category/recurrence guard, and slim `EXCLUDED_LIFESTYLE_DESTINATION_TAGS` to structural defaults.
- [x] 3.2 Add tiered episode detection (`detectTravelEpisodeTiers` / `travelConfig` integration) returning `confirmed` vs. `suggested` episodes, filtering excluded tags, matching DB decisions by `(destination_tag, [start_date, end_date])` within 14 days, filtering `dismissedCandidateTxIds` out of `untaggedCandidates`, and aggregating `foreignCurrencySubtotals`.
- [x] 3.3 Fix `detectConcertEvents` in `lifestyle-transforms.ts` to accept `categoryMap` for FX conversion and exclude travel/bookend/destination tags from `artistTag` selection.
- [x] 3.4 Add unit tests in `src/app/(main)/dashboard/family-budget/_components/__tests__/lifestyle-transforms.test.ts` covering `#wolt`, `#myheritage`, `confirmed` vs. `suggested` tiers, DB window matching, dismissed candidates, foreign-currency subtotals, and concert FX/tag resolution; verify with `npm test`.

## 4. Dashboard UI, SSR Preload & Optimistic SWR Controls

- [x] 4.1 Create SWR hook `useTravelConfigQuery` (key `["lifestyle", "travel-config"]`) with `fallbackData` support and optimistic mutation helpers.
- [x] 4.2 Update `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/page.tsx` to preload `getTravelConfig` server-side and pass `initialTravelConfig` to `TripsConcertsDashboard`.
- [x] 4.3 Update `src/app/(main)/dashboard/family-budget/lifestyle/trips-concerts/trips-concerts-dashboard.tsx` to:
  - Separate **Confirmed Travel Episodes** from a **Suggested Travel Episodes** tray (Confirm Trip, Dismiss Cluster, Ignore `#tag` forever, optional upstream `#travel` sync).
  - Add a **Manage Ignored Tags** popover/drawer for runtime add/remove without code changes.
  - Add per-candidate Dismiss buttons inside "Untagged in Trip Window" and render analytical rollup totals (`PLN ...` + `orig. ...`) consistently across episode headers and transaction rows.
- [x] 4.4 Run `npm test` and `npm run verify` (`biome check && tsc --noEmit`) and verify all tests and strict type checks pass cleanly.

## Workflow follow-up

- Commit milestones progressively during implementation and run `openspec archive travel-episode-db-and-detection` once implementation and verification are complete.
