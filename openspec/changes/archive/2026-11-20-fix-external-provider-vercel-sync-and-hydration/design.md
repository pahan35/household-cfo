# Design

## Context

See `proposal.md` for the production investigation findings (`ck_sync_config`, PostgREST `201 Created` crash, `sync_version: 0` cold-sync loop, mount-time hydration race, and PostgREST 1,000-row cap) and `specs/external-provider-persistent-sync/spec.md` for the updated behavioral contract.

Three architectural constraints shape the design:
1. **Supabase PostgREST HTTP Semantics**: Upserts issued with `Prefer: resolution=merge-duplicates` (without `return=representation`) return HTTP `201 Created` with `Content-Length: 0`. Meanwhile, unpaginated `GET /rest/v1/ck_transactions` queries are capped at Supabase's default `db-max-rows` (`1000`).
2. **Serverless vs. Long-Lived Node Runtime**: Locally, `getExternalProviderStore()` falls back to `LocalFileExternalProviderStore` and `next dev` retains an in-memory proxy cache across requests. On Vercel, `SupabaseRestExternalProviderStore` handles persistence and serverless cold starts begin with an empty in-memory proxy cache (`proxyCacheState`).
3. **React Mount Order**: `<ExternalProviderSyncProvider>` wraps Family Budget routes in `layout.tsx`, so child dashboards and SWR hooks (`useCategoriesQuery`, `useCurrenciesQuery`, `useSettingsQuery`) execute their mount `useEffect` callbacks before `<ExternalProviderSyncProvider>`'s own parent `useEffect` finishes `hydrateClientFromIDB()` and `syncClientWithServer({ force: false })`.

## Goals / Non-Goals

**Goals:**
- Prevent JSON parse errors on empty `2xx` PostgREST responses across all `SupabaseRest*Store` classes.
- Ensure `SupabaseRestExternalProviderStore.getTransactions()` returns the complete transaction ledger (beyond 1,000 rows) when building full snapshots.
- Ensure passive client bootstrap (`force: false`) always queries `GET /api/external-provider/sync?sinceVersion=<version>` (including when `version === 0`) and never triggers an upstream `POST /api/external-provider/sync` on fresh browser loads when the database is already populated.
- Prevent mount-time fallthrough calls to `/api/external-provider/*` proxy endpoints by gating non-forced client getters on a shared single-flight bootstrap hydration promise.

**Non-Goals:**
- Changing the upstream ExternalProvider sync tiers (`hot`, `warm`, `cold`) or watermark comparison logic in `src/server/external-provider/sync.ts`.
- Introducing `@supabase/supabase-js` into stores that intentionally use lightweight `fetch`-based PostgREST clients.
- Altering UI layout or visual styling of `<ExternalProviderSyncToolbar />`.

## Decisions

### 1. Empty-Safe Body Parsing in `SupabaseRest*Store.request()`
- **Decision**: Replace `if (res.status === 204) return null as T; return (await res.json()) as T;` with:
  ```ts
  const text = await res.text();
  if (!text || text.trim().length === 0) {
    return null as T;
  }
  return JSON.parse(text) as T;
  ```
  Apply this uniformly across `SupabaseRestExternalProviderStore` (`src/server/external-provider/db.ts`) and its five sibling stores (`src/server/lifestyle/time-value-db.ts`, `src/server/offers/db.ts`, `src/server/runway/db.ts`, `src/server/presets/db.ts`, `src/server/mortgage/db.ts`).
- **Rationale**: PostgREST returns `201 Created` (insert/upsert) and `200`/`204` (update/delete) with empty bodies whenever `Prefer: return=representation` is omitted. Reading `res.text()` handles all empty `2xx` responses cleanly without adding `return=representation` payload overhead on 200-row transaction batch upserts.
- **Alternatives Considered**:
  - Adding `Prefer: return=representation` to every `POST` request: Increases network egress and serialization cost for bulk transaction upserts whose return rows are ignored.
  - Checking `res.status === 201 || res.status === 204`: Fragile if PostgREST or a proxy returns `200 OK` with an empty body on `PATCH`/`DELETE` or `content-length: 0`.

### 2. Batch Pagination in `SupabaseRestExternalProviderStore.getTransactions()`
- **Decision**: Define `POSTGREST_PAGE_SIZE = 1000`. When `query?.limit` is omitted (such as inside `getFullSnapshot()`) or exceeds `POSTGREST_PAGE_SIZE`, loop in `1,000`-row increments (`limit` + `offset`), appending results until a batch returns fewer rows than requested (or reaches the caller's explicit `limit`).
- **Rationale**: Keeps `getTransactions({ limit: 50 })` in `executeSync()` as a single lightweight HTTP call while ensuring `getFullSnapshot()` retrieves all 5,700+ transactions regardless of Supabase's default `db-max-rows = 1000` setting.
- **Alternatives Considered**:
  - Relying on Supabase dashboard `db-max-rows` config changes: Fragile environment coupling that breaks on fresh Supabase projects or when transaction counts exceed any new fixed cap.

### 3. Passive `GET /api/external-provider/sync` for `currentVersion === 0` and Guarded `upToDate`
- **Decision**:
  - In `syncClientWithServer()` (`external-provider-client.ts`): when `!options?.force`, always request `GET /api/external-provider/sync?sinceVersion=${currentVersion}` regardless of whether `currentVersion === 0` or `> 0`. Reserve `POST /api/external-provider/sync` strictly for explicit/forced syncs (`options?.force === true`, or fallback only if `GET` fails with an error).
  - In `GET /api/external-provider/sync` (`src/app/api/external-provider/sync/route.ts`): trigger cold bootstrap whenever `!config.last_full_reconcile_at || config.sync_version === 0`, and only return `{ upToDate: true }` when `config.sync_version > 0 && sinceVersion === config.sync_version`.
- **Rationale**: Eliminates the cold-browser trap where a fresh device (`localSnapshot === null`, `currentVersion === 0`) bypassed `GET` and triggered a live upstream `POST` sync on first visit. Also ensures a `0 === 0` version check on an uninitialized database never falsely claims `upToDate: true`.
- **Alternatives Considered**:
  - Returning a `409` or custom header when `sync_version === 0`: Unnecessary complexity; fixing the `config.sync_version > 0` check inside the existing `GET` handler handles both `sinceVersion=0` and missing `sinceVersion` cleanly.

### 4. Single-Flight Client Bootstrap Barrier (`ensureClientBootstrapped()`)
- **Decision**: Introduce a module-scoped single-flight bootstrap coordinator (`ensureClientBootstrapped()`) in `external-provider-client.ts` (reset by `resetClientState()` and coordinated with `ExternalProviderSyncProvider` in `external-provider-sync-toolbar.tsx`):
  1. `ensureClientBootstrapped()` runs `hydrateClientFromIDB()`.
  2. If `localSnapshot` is still `null` (or `localSnapshot.syncConfig.sync_version === 0`), it awaits `syncClientWithServer({ force: false })` (which uses `GET /api/external-provider/sync?sinceVersion=...` per Decision 3) to hydrate from Supabase into memory and IndexedDB.
  3. Non-forced calls to `getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, and `getBudgetSelection` await `ensureClientBootstrapped()` (unless `options?.forceRefresh` is true) before inspecting `localSnapshot`.
  4. `ExternalProviderSyncProvider`'s mount effect calls `ensureClientBootstrapped()` for immediate UI state application and runs background version revalidation when IndexedDB was already populated (`sync_version > 0`), without duplicating the `GET /api/external-provider/sync` request on cold browsers.
- **Rationale**: Child components mount and fire data getters before the parent provider's `useEffect` resolves IndexedDB. Gating getters behind the shared promise guarantees zero `/api/external-provider/*` upstream proxy calls when a valid snapshot exists in IndexedDB or Supabase, while letting `forceRefresh: true` bypass the barrier for explicit refreshes.
- **Alternatives Considered**:
  - Blocking rendering of all children inside `<ExternalProviderSyncProvider>` until hydration completes: Re-introduces loading blank screens/skeletons and hurts perceived startup speed when IndexedDB is warm.
  - Adding an explicit `isHydrated` flag to every dashboard component: Invasive edits across 6+ dashboard files and SWR hooks, easy to regress when adding new screens.

## Risks / Trade-offs

- **[Risk]** In `external-provider-client.ts`, if `GET /api/external-provider/sync` fails (e.g., offline or 503 during initial cold bootstrap) or in unit tests where `fetch` is mocked only for `/api/external-provider/settings/get` (not `/api/external-provider/sync`), `ensureClientBootstrapped()` could fail or interfere with proxy fallback.
  → **Mitigation**: Catch and swallow errors inside the background server sync inside `ensureClientBootstrapped()` so callers still fall through gracefully to `/api/external-provider/*` (or handle offline errors via existing fallback paths). Also clear the bootstrap promise inside `resetClientState()` and `setClientSnapshot()` so unit tests calling `setClientSnapshot()` or `resetClientState()` stay isolated and deterministic.
- **[Risk]** Fetching 5,700+ transactions via 6 sequential 1,000-row `GET` requests from Supabase on cold load adds ~300–600 ms on first cold browser load.
  → **Mitigation**: Cold browser bootstrap happens once per browser (`IndexedDB` caches the full snapshot thereafter), and subsequent visits return lightweight `{ upToDate: true }` from `GET /api/external-provider/sync?sinceVersion=<n>` with zero transaction payload.
