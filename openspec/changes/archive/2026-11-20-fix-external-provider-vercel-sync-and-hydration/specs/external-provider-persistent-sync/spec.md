# Spec Delta

## MODIFIED Requirements

### Requirement: Shared server-side PostgreSQL persistence for ExternalProvider entities and sync configuration

The system SHALL persist ExternalProvider financial entities (`settings`, `currencies`, `categories`, `transactions`, and monthly `stat_points`) and household synchronization configuration in a shared server-side PostgreSQL database (Supabase). Each persisted entity record MUST preserve its full upstream ExternalProvider JSON payload (`raw_json`) alongside indexed relational columns (`id`, timestamps, category/account identifiers, `deleted` flag) so that any upstream write operation (`updateTransaction`, `updateCategoriesOrder`) retains all required ExternalProvider properties without data loss. All Supabase PostgREST client operations MUST safely accept empty HTTP `201 Created` and `204 No Content` responses returned by write/upsert operations without raising JSON parsing errors. Full-ledger snapshot reads MUST paginate through stored transactions across PostgREST page boundaries rather than silently truncating at the server's default single-request row cap (`1000` rows). When database credentials are not configured in local development, the server SHALL fall back transparently to a local disk/in-memory store without failing requests.

#### Scenario: Serving household members from shared server persistence on cold browser load

- **WHEN** a household member opens any Family Budget screen in a fresh browser session and the server database already holds synchronized ExternalProvider data
- **THEN** the server returns the persisted settings, categories, currencies, statistics points, and transactions directly from PostgreSQL without blocking on upstream ExternalProvider HTTP requests

#### Scenario: Lossless round-trip of ExternalProvider entity payloads

- **WHEN** a category or transaction is stored in PostgreSQL and later retrieved to perform an upstream mutation (such as updating tags via `/api/transaction/update` or reordering categories via `/Exchange/Ping`)
- **THEN** all original upstream ExternalProvider fields on the entity (including `.NET` ticks timestamps, flags, and metadata) are preserved intact from `raw_json`

#### Scenario: Server-persisted sync configuration shared across household devices

- **WHEN** a user updates the Hot Pull window (e.g. `1m`, `3m`, `6m`, `12m`) or the auto-pull interval (`Off`, `5m`, `15m`, `60m`) in the UI sync settings
- **THEN** the system persists the updated configuration in a dedicated server database table (`ck_sync_config`), increments the configuration state, and applies those settings across sessions for all authorized household users

#### Scenario: PostgREST upserts succeed when the server returns HTTP 201 with an empty body

- **WHEN** the server performs an upsert (`Prefer: resolution=merge-duplicates`) against Supabase PostgREST and receives `201 Created` or `204 No Content` with an empty response body
- **THEN** the persistence layer completes the write without throwing a JSON parse error, allowing multi-chunk transaction syncs to finish and update `sync_version` and `last_synced_at`

#### Scenario: Full snapshot retrieves complete multi-year transaction ledgers beyond 1,000 rows

- **WHEN** the server builds a full ExternalProvider snapshot and `ck_transactions` contains more than `1,000` rows
- **THEN** the persistence layer pages through PostgREST in `1,000`-row batches until all stored transactions are retrieved and included in the snapshot

### Requirement: Browser IndexedDB mirror and versioned delta bootstrap

The client data layer SHALL maintain a local `IndexedDB` mirror of the normalized ExternalProvider dataset (`settings`, `currencies`, `categories`, `statPoints`, `transactions`, and `syncVersion`) and serve all dashboard screens and transaction queries (`getTransactionPage` filtering by period, category IDs, account IDs, and pagination) from the unified local dataset once hydrated. Passive client synchronization (`force: false`) MUST query `GET /api/external-provider/sync?sinceVersion=<localSyncVersion>` even when `<localSyncVersion>` is `0`, and MUST NOT fall back to `POST /api/external-provider/sync` unless an explicit forced sync is requested. The `GET /api/external-provider/sync` endpoint MUST trigger initial bootstrap whenever `last_full_reconcile_at` is null or `sync_version === 0`, and MUST only return `upToDate: true` when `sync_version > 0` and `sinceVersion === sync_version`. Non-forced client data reads (`getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, and `getBudgetSelection`) MUST await in-flight client bootstrap hydration before falling back to `/api/external-provider/*` proxy endpoints.

#### Scenario: Instantaneous startup from IndexedDB with versioned server revalidation

- **WHEN** a user loads or reloads any Family Budget screen in a browser that has a populated `IndexedDB` cache
- **THEN** the UI renders immediately from the `IndexedDB` snapshot without displaying loading skeletons, and concurrently requests `/api/external-provider/sync?sinceVersion=<localSyncVersion>` from the server

#### Scenario: Lightweight check when browser IndexedDB matches server syncVersion

- **WHEN** the browser requests `/api/external-provider/sync?sinceVersion=<localSyncVersion>` and the server's `sync_version` is greater than `0` and equals `<localSyncVersion>`
- **THEN** the server responds with a lightweight up-to-date confirmation (`upToDate: true`), transferring no entity arrays over the network

#### Scenario: Fresh browser passive bootstrap reads persisted server snapshot via GET

- **WHEN** a household member opens any Family Budget screen in a fresh browser or incognito session (`localSyncVersion === 0`) and the server database already holds a populated snapshot (`sync_version > 0`)
- **THEN** the client requests `GET /api/external-provider/sync?sinceVersion=0` instead of `POST /api/external-provider/sync`, hydrates the local snapshot from PostgreSQL, and persists it to `IndexedDB` without triggering an upstream ExternalProvider sync

#### Scenario: Server refuses to treat uninitialized version 0 as up-to-date

- **WHEN** a client requests `GET /api/external-provider/sync?sinceVersion=0` while the server's `sync_version === 0` or `last_full_reconcile_at` is null
- **THEN** the server runs initial cold bootstrap reconciliation rather than returning `upToDate: true`, and returns the resulting sync state and snapshot

#### Scenario: Concurrent dashboard reads wait for bootstrap hydration instead of hitting live proxy routes

- **WHEN** multiple dashboard widgets or SWR hooks mount simultaneously on initial page load and invoke `getSettings`, `getCategories`, `getCurrencies`, `getTransactionPage`, or `getBudgetSelection` without `forceRefresh`
- **THEN** those calls await the shared client bootstrap hydration promise (`IndexedDB` load and initial `GET /api/external-provider/sync` if `IndexedDB` is empty) and resolve from the hydrated snapshot without issuing redundant `/api/external-provider/*` upstream proxy requests

#### Scenario: Client transaction queries execute locally without extra network round-trips

- **WHEN** any dashboard screen or component (such as `BudgetOverviewDashboard`, `IncomeDashboard`, `LifestyleDataProvider`, `CategoryExpenseTraceSheet`, or `RecentTransactionsCard`) queries transactions by date period, category IDs, account ID, or page size
- **THEN** the client resolves the query from the hydrated local transaction ledger in memory/`IndexedDB` without issuing fragmented `POST /api/transaction/get` requests to ExternalProvider
