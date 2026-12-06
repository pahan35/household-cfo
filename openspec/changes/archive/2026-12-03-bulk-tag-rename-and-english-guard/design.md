# Design: Bulk Tag Rename and English Tagging Enforcement

## Context

See `proposal.md` for motivation. Today `MultiTagEditorPopover` (`src/app/(main)/dashboard/family-budget/_components/multi-tag-editor-popover.tsx`) only edits one transaction at a time, `useLifestyleData` (`src/app/(main)/dashboard/family-budget/lifestyle/use-lifestyle-data.tsx`) loads at most `take: 5000` transactions client-side, and tag entry only normalizes whitespace/casing/`#`.

This design builds on `getExternalProviderStore()` / `getExternalProviderAdapter()` (`src/server/external-provider/`) and the `TravelConfigStore` introduced in `travel-episode-db-and-detection`, following `.agents/skills/backend-architecture/SKILL.md`.

## Goals / Non-Goals

**Goals:**
- Allow renaming or merging any tag across 100% of synced non-deleted transactions, not just the 5,000-row client window.
- Cascade renames into `travel_episode_decisions` and `travel_tag_exclusions` atomically on the server so confirmed trips and ignored tags are preserved.
- Enforce English-only tagging at entry time across all tag inputs while keeping Polish accounting tags friction-free.

**Non-Goals:**
- Full NLP language detection or remote translation API calls (must remain zero-latency and offline-deterministic).
- Rewriting ExternalProvider category names (many existing user categories legitimately have Polish names such as `Podatki` or `Czynsz`).

## Decisions

### 1. Server-Backed Bulk Rename Over Local Synced Store + Bounded Upstream Concurrency
- **Decision**: Implement `tag-rename-service.ts` (`previewTagRename`, `executeTagRename`) backed by `getExternalProviderStore().getTransactions()` (full synced history) and `getExternalProviderAdapter().updateTransaction(...)` with concurrency capped at `4`–`5` in-flight requests.
- **Why server-side instead of looping in browser**:
  1. `useLifestyleData` caps client reads at 5,000 transactions; querying `ExternalProviderStore` server-side guarantees older transactions (e.g., 2021–2023 trips) are included.
  2. Avoids hundreds of sequential browser-to-Next.js HTTP round-trips and lets the server keep `external-provider_transactions` and `travel_episode_decisions` / `travel_tag_exclusions` consistent.
- **Partial failure handling**: Return `{ matchedCount, updatedCount, failedIds, cascadedDecisions, cascadedExclusions }`. Failed transaction IDs can be retried cleanly by passing `txIds` on retry, and the client calls `refresh()` + invalidates SWR caches (`revalidateExternalProviderQueries` + travel-config SWR key) after completion.
- **Alternative considered**: Client-side loop over `useLifestyleData.transactions`. Rejected because transactions beyond 5,000 would be silently skipped and DB cascade would require extra client-server coordination.

### 2. Deterministic English Tag Guard (`src/lib/tag-language-guard.ts`)
- **Decision**: Implement a pure shared validator `validateTagLanguage(rawTag: string)` returning `{ valid: boolean; reason?: "diacritics" | "polish_word"; suggestion?: string; isAccountingExempt: boolean }`:
  1. Normalize via stripping leading `#`, trimming, lowercasing.
  2. If in `ACCOUNTING_EXEMPTION_TAGS` (`zus`, `vat`, `vat-7`, `pit`, `pit-5`, `pit-28`, `pit-36`, `cit`, `ppe`, `jdg`, `nfz`, `pcc`, `kpir`, `ryczalt`, `us`, `kantor`), return `{ valid: true, isAccountingExempt: true }`.
  3. Reject Polish diacritics (`/[ąćęłńóśźż]/i`) with `reason: "diacritics"` (and transliterated/mapped English suggestion when known).
  4. Check a curated Polish-to-English travel/lifestyle dictionary (`POLISH_TAG_SUGGESTIONS`: `malediwy -> maldives`, `wlochy -> italy`, `hiszpania -> spain`, `grecja -> greece`, `chorwacja -> croatia`, `niemcy -> germany`, `francja -> france`, `turcja -> turkey`, `egipt -> egypt`, `szwajcaria -> switzerland`, `norwegia -> norway`, `szwecja -> sweden`, `wakacje -> vacation`, `urlop -> vacation`, `podroz -> travel`, `wycieczka -> trip`, `nocleg -> lodging`, `hotel -> hotel`, `lot -> flight`, `loty -> flights`, `pociag -> train`, `bilet -> ticket`, `bilety -> tickets`, `jedzenie -> food`, `zdrowie -> health`, `sport -> sport`, `nauka -> learning`, `prezenty -> gifts`, etc.) with `reason: "polish_word"` and 1-click `"Use #<suggestion>"` replacement.
- **Enforcement policy**:
  - Block Polish diacritics on non-accounting tags (`valid: false`).
  - For known ASCII Polish words (like `malediwy`), block/warn with a 1-click `"Use #maldives"` button in `MultiTagEditorPopover`, `TravelBookendAssistant`, and `BulkTagRenameDialog` (while allowing `fromTag` to be any existing legacy tag so users can rename out of `#malediwy`).

### 3. UI Entry Points & Cleanup Queue
- **Decision**:
  - Add a small edit/rename button next to `#destinationTag` on each Travel Episode card in `trips-concerts-dashboard.tsx` opening `BulkTagRenameDialog` pre-filled with `fromTag = episode.destinationTag` (and pre-filled `toTag` suggestion if in `POLISH_TAG_SUGGESTIONS`).
  - Add a **"Manage Tags"** button in the Lifestyle / Trips & Concerts header opening the same dialog in global mode: lists tags by usage count, highlights non-English candidates at the top ("Cleanup Queue"), and lets users preview & execute renames/merges.

## Risks / Trade-offs

- **[Risk] Upstream ExternalProvider rate-limiting during large bulk renames (e.g., 100+ txs)** -> Mitigation: Bound concurrency to 4–5 requests, return `failedIds` without aborting the batch, and provide 1-click retry for failed IDs only.
- **[Risk] Dependency ordering with `travel-episode-db-and-detection`** -> Mitigation: Keep the cascade hook optional/cleanly typed against `TravelConfigStore` if implemented sequentially after Change 1 (recommended order: apply Change 1 first, then Change 2).
- **[Risk] False positive on a legitimate English/proper-noun tag** -> Mitigation: Only block Polish diacritics and explicit Polish dictionary entries; unknown ASCII words pass cleanly without friction.
