# Tasks

## 1. Supabase PostgREST Persistence Fixes

- [x] 1.1 Update `request<T>()` in `src/server/external-provider/db.ts` and the five sibling Supabase REST stores (`src/server/lifestyle/time-value-db.ts`, `src/server/offers/db.ts`, `src/server/runway/db.ts`, `src/server/presets/db.ts`, `src/server/mortgage/db.ts`) to read `res.text()` and return `null` when the response body is empty or whitespace-only instead of unconditionally calling `res.json()`, and verify existing store unit tests pass.
- [x] 1.2 Add `1,000`-row batch pagination (`POSTGREST_PAGE_SIZE = 1000`) to `SupabaseRestExternalProviderStore.getTransactions()` in `src/server/external-provider/db.ts` when `query?.limit` is omitted or greater than `1000`, ensuring `getFullSnapshot()` retrieves complete multi-year ledgers without PostgREST row truncation.
- [x] 1.3 Add unit tests in `src/server/external-provider/__tests__/db.test.ts` verifying empty-body `201 Created` / `204 No Content` responses on `upsertCategories`, `upsertTransactions`, and `upsertStatPoints`, as well as multi-page (`> 1000` rows) pagination in `getTransactions()`, and verify `npx vitest run src/server/external-provider/__tests__/db.test.ts` passes.

## 2. Versioned Sync Bootstrap and Client Hydration Barrier

- [x] 2.1 Update `GET /api/external-provider/sync` in `src/app/api/external-provider/sync/route.ts` to trigger cold bootstrap whenever `!config.last_full_reconcile_at || config.sync_version === 0` and only return `upToDate: true` when `config.sync_version > 0 && sinceVersion === config.sync_version`; update `src/app/api/external-provider/sync/__tests__/route.test.ts` and verify `npx vitest run src/app/api/external-provider/sync/__tests__/route.test.ts` passes.
- [x] 2.2 Update `syncClientWithServer()` in `src/app/(main)/dashboard/family-budget/_components/external-provider-client.ts` so passive calls (`!options?.force`) always invoke `GET /api/external-provider/sync?sinceVersion=${currentVersion}` (including when `currentVersion === 0`), reserving `POST /api/external-provider/sync` for explicit forced syncs (`options?.force === true`), and verify via client unit tests.
- [x] 2.3 Implement a single-flight client bootstrap promise (`ensureClientBootstrapped()`) in `src/app/(main)/dashboard/family-budget/_components/external-provider-client.ts` and coordinate it with `ExternalProviderSyncProvider` in `src/app/(main)/dashboard/family-budget/_components/external-provider-sync-toolbar.tsx` so non-forced calls to `getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, and `getBudgetSelection` await initial IDB + server snapshot hydration before checking `localSnapshot`, preventing mount-time `/api/external-provider/*` proxy requests.
- [x] 2.4 Add/update unit tests in `src/app/(main)/dashboard/family-budget/_components/__tests__/external-provider-client.test.ts` and `src/app/(main)/dashboard/family-budget/_components/__tests__/external-provider-sync-toolbar.test.tsx` covering cold-browser bootstrap (`currentVersion === 0` using `GET /api/external-provider/sync`) and concurrent component getters awaiting bootstrap hydration without issuing `/api/external-provider/*` requests, and verify `npx vitest run` on those test files passes.

## 3. Full Verification

- [x] 3.1 Run `npm run verify` and `npm test` to confirm all unit tests, Biome lint/format checks, and strict TypeScript compilation pass without regressions.
