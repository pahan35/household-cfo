import "server-only";

import type { ProviderTransaction } from "@/lib/schemas/provider";
import type {
  TagRenameExecuteInput,
  TagRenameExecuteResult,
  TagRenamePreviewInput,
  TagRenamePreviewResult,
  TagUsageItem,
} from "@/lib/schemas/tag-management";
import { normalizeBareTag, validateTagLanguage } from "@/lib/tag-language-guard";
import { getTravelConfigStore } from "@/server/lifestyle/travel-config-db";
import { getProvider } from "@/server/providers/index";

import { type AuthContext, guard, ServiceError } from "./types";

const BULK_RENAME_CONCURRENCY = 5;

function extractTxIsoDate(tx: ProviderTransaction): string | null {
  return tx.date.length >= 10 ? tx.date.slice(0, 10) : null;
}

function txHasBareTag(tx: ProviderTransaction, bareTag: string): boolean {
  if (!Array.isArray(tx.tags) || tx.tags.length === 0) return false;
  return tx.tags.some((t) => typeof t === "string" && normalizeBareTag(t) === bareTag);
}

/**
 * Replaces `normFrom` with `normTo` inside a transaction's tags array without creating duplicates.
 * If `normTo` is already present on the transaction, `normFrom` is removed cleanly.
 */
export function replaceTagInTransactionTags(
  tags: string[] | undefined | null,
  normFrom: string,
  normTo: string,
): string[] {
  if (!Array.isArray(tags) || tags.length === 0) return [];

  const targetAlreadyPresent = tags.some((t) => typeof t === "string" && normalizeBareTag(t) === normTo);
  const result: string[] = [];
  const seen = new Set<string>();
  let replacedFrom = false;

  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const bare = normalizeBareTag(raw);
    if (!bare) continue;

    if (bare === normFrom) {
      if (targetAlreadyPresent || replacedFrom) {
        continue;
      }
      const hasHash = raw.trim().startsWith("#");
      const replacement = hasHash ? `#${normTo}` : normTo;
      if (!seen.has(normTo)) {
        result.push(replacement);
        seen.add(normTo);
      }
      replacedFrom = true;
      continue;
    }

    if (!seen.has(bare)) {
      result.push(raw);
      seen.add(bare);
    }
  }

  return result;
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runner = async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex]);
    }
  };

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runner()));
  return results;
}

function normalizePair(rawFrom: string, rawTo: string): { normFrom: string; normTo: string } {
  const normFrom = normalizeBareTag(rawFrom);
  const normTo = normalizeBareTag(rawTo);
  if (!normFrom) {
    throw new ServiceError("invalid", "Source tag must not be empty");
  }
  if (!normTo) {
    throw new ServiceError("invalid", "Target tag must not be empty");
  }
  if (normFrom === normTo) {
    throw new ServiceError("invalid", "Target tag must differ from source tag");
  }
  return { normFrom, normTo };
}

export async function listTagUsage(_ctx: AuthContext): Promise<TagUsageItem[]> {
  const allTxs = await guard("internal", "Failed to load transactions for tag audit", () =>
    getProvider().getTransactions(),
  );

  const stats = new Map<string, { count: number; earliestDate: string | null; latestDate: string | null }>();

  for (const tx of allTxs) {
    if (tx.deleted || !Array.isArray(tx.tags) || tx.tags.length === 0) continue;
    const txDate = extractTxIsoDate(tx);
    const seenOnTx = new Set<string>();

    for (const raw of tx.tags) {
      if (typeof raw !== "string") continue;
      const bare = normalizeBareTag(raw);
      if (!bare || seenOnTx.has(bare)) continue;
      seenOnTx.add(bare);

      const entry = stats.get(bare) ?? { count: 0, earliestDate: null, latestDate: null };
      entry.count += 1;
      if (txDate) {
        if (!entry.earliestDate || txDate < entry.earliestDate) entry.earliestDate = txDate;
        if (!entry.latestDate || txDate > entry.latestDate) entry.latestDate = txDate;
      }
      stats.set(bare, entry);
    }
  }

  return Array.from(stats.entries())
    .map(([tag, info]) => {
      const v = validateTagLanguage(tag);
      return {
        tag,
        count: info.count,
        earliestDate: info.earliestDate,
        latestDate: info.latestDate,
        validation: {
          valid: v.valid,
          ...(v.reason ? { reason: v.reason } : {}),
          ...(v.suggestion ? { suggestion: v.suggestion } : {}),
          isAccountingExempt: v.isAccountingExempt,
        },
      };
    })
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function previewTagRename(
  _ctx: AuthContext,
  input: TagRenamePreviewInput,
): Promise<TagRenamePreviewResult> {
  const { normFrom, normTo } = normalizePair(input.fromTag, input.toTag);
  const targetValidation = validateTagLanguage(normTo);

  const allTxs = await guard("internal", "Failed to load transactions for tag rename preview", () =>
    getProvider().getTransactions(),
  );

  const activeTxs = allTxs.filter((tx) => !tx.deleted);
  const matched = activeTxs.filter((tx) => txHasBareTag(tx, normFrom));
  const isMerge = activeTxs.some((tx) => txHasBareTag(tx, normTo));

  let alreadyHasTargetCount = 0;
  let earliestDate: string | null = null;
  let latestDate: string | null = null;

  for (const tx of matched) {
    if (txHasBareTag(tx, normTo)) {
      alreadyHasTargetCount += 1;
    }
    const txDate = extractTxIsoDate(tx);
    if (txDate) {
      if (!earliestDate || txDate < earliestDate) earliestDate = txDate;
      if (!latestDate || txDate > latestDate) latestDate = txDate;
    }
  }

  return {
    fromTag: normFrom,
    toTag: normTo,
    matchedCount: matched.length,
    alreadyHasTargetCount,
    isMerge,
    earliestDate,
    latestDate,
    sampleTransactionIds: matched.slice(0, 5).map((tx) => tx.id),
    targetValidation: {
      valid: targetValidation.valid,
      ...(targetValidation.reason ? { reason: targetValidation.reason } : {}),
      ...(targetValidation.suggestion ? { suggestion: targetValidation.suggestion } : {}),
      isAccountingExempt: targetValidation.isAccountingExempt,
    },
  };
}

export async function executeTagRename(
  _ctx: AuthContext,
  input: TagRenameExecuteInput,
): Promise<TagRenameExecuteResult> {
  const { normFrom, normTo } = normalizePair(input.fromTag, input.toTag);
  const targetValidation = validateTagLanguage(normTo);
  if (!targetValidation.valid) {
    const hint = targetValidation.suggestion ? ` (try #${targetValidation.suggestion})` : "";
    throw new ServiceError("invalid", `Target tag #${normTo} must be in English${hint}`);
  }

  const allTxs = await guard("internal", "Failed to load transactions for bulk tag rename", () =>
    getProvider().getTransactions(),
  );

  const retrySet = input.retryTxIds && input.retryTxIds.length > 0 ? new Set(input.retryTxIds) : null;
  const matched = allTxs.filter(
    (tx) => !tx.deleted && txHasBareTag(tx, normFrom) && (!retrySet || retrySet.has(tx.id)),
  );

  const provider = getProvider();
  let updatedCount = 0;
  const failedIds: string[] = [];

  await runWithConcurrency(matched, BULK_RENAME_CONCURRENCY, async (tx) => {
    const nextTags = replaceTagInTransactionTags(tx.tags, normFrom, normTo);
    try {
      await provider.updateTransaction(tx.id, { tags: nextTags });
      updatedCount += 1;
    } catch {
      failedIds.push(tx.id);
    }
  });

  let cascadedDecisions = 0;
  let cascadedExclusions = 0;
  if (updatedCount > 0 || (matched.length === 0 && failedIds.length === 0)) {
    const cascade = await guard("internal", "Failed to cascade tag rename to travel configuration", () =>
      getTravelConfigStore().renameTag(normFrom, normTo),
    );
    cascadedDecisions = cascade.cascadedDecisions;
    cascadedExclusions = cascade.cascadedExclusions;
  }

  return {
    fromTag: normFrom,
    toTag: normTo,
    matchedCount: matched.length,
    updatedCount,
    failedIds,
    cascadedDecisions,
    cascadedExclusions,
  };
}
