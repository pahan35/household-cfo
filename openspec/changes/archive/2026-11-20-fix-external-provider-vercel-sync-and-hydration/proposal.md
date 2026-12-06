# Proposal

## Why

On Vercel deployments backed by Supabase (`SupabaseRestExternalProviderStore`), every visit to the Family Budget dashboard displays `"Stale · showing cached data"` and triggers fresh upstream ExternalProvider API requests instead of serving cached data from Supabase and IndexedDB. Investigation of production Supabase (`ck_sync_config`) and client hydration revealed four interlocking defects:

1. **`201 Created` empty-body JSON parse crash in Supabase REST stores**: `SupabaseRestExternalProviderStore.request()` (and the five sibling `SupabaseRest*Store` classes) only treats HTTP `204` as an empty response body and unconditionally calls `await res.json()` on all other `2xx` responses. When PostgREST processes `POST` upserts with `Prefer: resolution=merge-duplicates` (without `return=representation`), it returns HTTP `201 Created` with an empty body (`Content-Length: 0`), causing `res.json()` to throw `SyntaxError: Unexpected end of JSON input`. In `executeSync()`, this aborts transaction persistence after the first 200-row chunk, leaves `sync_version` at `0` and `last_full_reconcile_at` at `null`, and records `sync_status = "error"` (`last_error = "Unexpected end of JSON input"`), which forces the toolbar into `"Stale · showing cached data"`.
2. **`sync_version === 0` / cold-browser fallback to `POST /api/external-provider/sync`**: In `syncClientWithServer({ force: false })`, the client only calls `GET /api/external-provider/sync?sinceVersion=...` when `currentVersion > 0`. Whenever `currentVersion === 0` (either because Supabase is stuck at `sync_version: 0` or because a household member visits from a fresh browser/device with empty IndexedDB), passive bootstrap falls through to `POST /api/external-provider/sync`, forcing a live upstream ExternalProvider sync instead of reading the persisted snapshot from Supabase.
3. **Mount-time client hydration race condition**: On page load, child dashboard components and SWR hooks (`getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, `getBudgetSelection`) execute their mount fetches before `ExternalProviderSyncProvider`'s asynchronous `hydrateClientFromIDB()` and initial `syncClientWithServer({ force: false })` complete. Because `localSnapshot` is `null` during that startup window, every getter misses the local snapshot and falls back to live `/api/external-provider/*` proxy requests that hit `external-provider.me` on cold Vercel serverless instances.
4. **Silent 1,000-row PostgREST truncation in `getTransactions()`**: `SupabaseRestExternalProviderStore.getTransactions()` issues a single unpaginated `GET /rest/v1/ck_transactions` request when building a full snapshot (`getFullSnapshot()`), which is silently capped at 1,000 rows by Supabase PostgREST's default `db-max-rows` limit, truncating multi-year ledgers (5,700+ transactions).

## What Changes

- **Safe empty-body JSON parsing across all Supabase REST stores**: Update `request<T>()` in `src/server/external-provider/db.ts` (and `src/server/lifestyle/time-value-db.ts`, `src/server/offers/db.ts`, `src/server/runway/db.ts`, `src/server/presets/db.ts`, `src/server/mortgage/db.ts`) to read `const text = await res.text()` and return `(text.trim().length > 0 ? JSON.parse(text) : null) as T` so `201 Created` / `204 No Content` empty responses never throw `Unexpected end of JSON input`.
- **Paginated full-ledger reads in `SupabaseRestExternalProviderStore.getTransactions()`**: When no explicit `limit` is provided (or when `limit > 1000`), fetch `ck_transactions` in paginated batches of 1,000 rows (`limit=1000&offset=...`) until a batch returns fewer than 1,000 rows so `getFullSnapshot()` returns the complete multi-year transaction ledger.
- **Passive bootstrap always uses `GET /api/external-provider/sync` when `!options?.force`**: Update `syncClientWithServer()` in `src/app/(main)/dashboard/family-budget/_components/external-provider-client.ts` so passive calls (`force: false`) call `GET /api/external-provider/sync?sinceVersion=${currentVersion}` even when `currentVersion === 0`. In `GET /api/external-provider/sync` (`src/app/api/external-provider/sync/route.ts`), trigger cold bootstrap whenever `!config.last_full_reconcile_at || config.sync_version === 0` and only return `{ upToDate: true }` when `config.sync_version > 0 && sinceVersion === config.sync_version` so version `0` never falsely short-circuits as up-to-date.
- **Single-flight client bootstrap barrier in `external-provider-client.ts`**: Coordinate initial client hydration (`hydrateClientFromIDB()` followed by `GET /api/external-provider/sync` when IndexedDB is empty) behind a shared bootstrap promise (`ensureClientBootstrapped()`), and await it in `getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, and `getBudgetSelection` (when `!options?.forceRefresh`) before checking `localSnapshot`, eliminating fallthrough `/api/external-provider/*` proxy requests on page visit.

## Capabilities

### New Capabilities
<!-- None -->

### Modified Capabilities
- `external-provider-persistent-sync`: Update PostgreSQL persistence requirements for empty PostgREST `201 Created` / `204 No Content` responses and paginated transaction ledger snapshots, and update browser IndexedDB / versioned bootstrap requirements so passive bootstrap (`currentVersion === 0`) and mount-time client getters wait for snapshot hydration instead of issuing live `/api/external-provider/*` proxy requests.

## Impact

- `src/server/external-provider/db.ts` and `src/server/external-provider/__tests__/db.test.ts`
- `src/server/lifestyle/time-value-db.ts`, `src/server/offers/db.ts`, `src/server/runway/db.ts`, `src/server/presets/db.ts`, `src/server/mortgage/db.ts`
- `src/app/api/external-provider/sync/route.ts` and `src/app/api/external-provider/sync/__tests__/route.test.ts`
- `src/app/(main)/dashboard/family-budget/_components/external-provider-client.ts` and `src/app/(main)/dashboard/family-budget/_components/external-provider-sync-toolbar.tsx`
- Client unit tests in `src/app/(main)/dashboard/family-budget/_components/__tests__/`
