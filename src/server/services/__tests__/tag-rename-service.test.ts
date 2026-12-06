import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { emptyProviderSnapshot, type ProviderTransaction } from "@/lib/schemas/provider";
import { InMemoryTravelConfigStore, setTestTravelConfigStore } from "@/server/lifestyle/travel-config-db";
import { setTestProvider } from "@/server/providers/index";
import { LocalDbProvider } from "@/server/providers/local";
import { InMemoryProviderStore } from "@/server/providers/store";

import { executeTagRename, listTagUsage, previewTagRename } from "../tag-rename-service";
import { type AuthContext, ServiceError } from "../types";

const ctx: AuthContext = { subject: "user@example.com", source: "session" };

class TestProvider extends LocalDbProvider {
  readonly failTxIds = new Set<string>();
  onUpdate: ((id: string) => void) | null = null;

  constructor() {
    super(new InMemoryProviderStore("local"));
  }

  async loadTransactions(transactions: ProviderTransaction[]): Promise<void> {
    await this.importSnapshot({ ...emptyProviderSnapshot("local"), transactions });
  }

  override async updateTransaction(id: string, patch: Parameters<LocalDbProvider["updateTransaction"]>[1]) {
    this.onUpdate?.(id);
    await new Promise((resolve) => setTimeout(resolve, 2));
    if (this.failTxIds.has(id)) {
      throw new Error(`Simulated provider error for ${id}`);
    }
    return super.updateTransaction(id, patch);
  }
}

function makeTx(id: string, dateIso: string, tags: string[], deleted = false): ProviderTransaction {
  return {
    id,
    date: dateIso,
    tags,
    deleted,
    sourceId: "cat-account-main",
    destinationId: "cat-expense-groceries",
    amount: 100,
  };
}

describe("tag-rename-service", () => {
  let provider: TestProvider;
  let travelStore: InMemoryTravelConfigStore;

  beforeEach(() => {
    provider = new TestProvider();
    travelStore = new InMemoryTravelConfigStore();
    setTestProvider(provider);
    setTestTravelConfigStore(travelStore);
  });

  afterEach(() => {
    setTestProvider(null);
    setTestTravelConfigStore(null);
    vi.restoreAllMocks();
  });

  it("matches transactions beyond the 5,000-row client window, ignores deleted rows, and caps concurrency", async () => {
    const batch: ProviderTransaction[] = [];
    for (let i = 0; i < 5100; i += 1) {
      const date = new Date(Date.UTC(2024, 0, 1) - i * 3600_000).toISOString();
      const tags = i >= 5060 && i <= 5062 ? ["#malediwy", "#flight"] : ["#groceries"];
      batch.push(makeTx(`tx-${i}`, date, tags));
    }
    batch.push(makeTx("tx-deleted", "2022-01-01T00:00:00.000Z", ["#malediwy"], true));
    await provider.loadTransactions(batch);

    let inFlight = 0;
    let maxInFlight = 0;
    provider.onUpdate = () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      queueMicrotask(() => {
        inFlight -= 1;
      });
    };

    const preview = await previewTagRename(ctx, { fromTag: "#malediwy", toTag: "maldives" });
    expect(preview.matchedCount).toBe(3);
    expect(preview.isMerge).toBe(false);
    expect(preview.targetValidation.valid).toBe(true);

    const result = await executeTagRename(ctx, { fromTag: "malediwy", toTag: "#maldives" });
    expect(result).toEqual({
      fromTag: "malediwy",
      toTag: "maldives",
      matchedCount: 3,
      updatedCount: 3,
      failedIds: [],
      cascadedDecisions: 0,
      cascadedExclusions: 0,
    });
    expect(maxInFlight).toBeLessThanOrEqual(5);

    const updatedAll = await provider.getTransactions();
    const renamedTxs = updatedAll.filter((tx) => tx.id === "tx-5060" || tx.id === "tx-5061" || tx.id === "tx-5062");
    for (const tx of renamedTxs) {
      expect(tx.tags).toEqual(["#maldives", "#flight"]);
    }
    const deletedTx = updatedAll.find((tx) => tx.id === "tx-deleted");
    expect(deletedTx?.tags).toEqual(["#malediwy"]);
  });

  it("merges into an existing target tag without introducing duplicates", async () => {
    await provider.loadTransactions([
      makeTx("tx-both", "2024-06-01T10:00:00.000Z", ["#malediwy", "#maldives"]),
      makeTx("tx-only-from", "2024-06-02T10:00:00.000Z", ["#malediwy", "#hotel"]),
      makeTx("tx-only-to", "2024-06-03T10:00:00.000Z", ["#maldives"]),
    ]);

    const preview = await previewTagRename(ctx, { fromTag: "malediwy", toTag: "maldives" });
    expect(preview.matchedCount).toBe(2);
    expect(preview.alreadyHasTargetCount).toBe(1);
    expect(preview.isMerge).toBe(true);
    expect(preview.earliestDate).toBe("2024-06-01");
    expect(preview.latestDate).toBe("2024-06-02");

    const result = await executeTagRename(ctx, { fromTag: "malediwy", toTag: "maldives" });
    expect(result.updatedCount).toBe(2);
    expect(result.failedIds).toEqual([]);

    const all = await provider.getTransactions();
    expect(all.find((t) => t.id === "tx-both")?.tags).toEqual(["#maldives"]);
    expect(all.find((t) => t.id === "tx-only-from")?.tags).toEqual(["#maldives", "#hotel"]);
  });

  it("reports failedIds without aborting the batch and supports retryTxIds", async () => {
    await provider.loadTransactions([
      makeTx("tx-1", "2024-05-01T10:00:00.000Z", ["#wakacje"]),
      makeTx("tx-fail", "2024-05-02T10:00:00.000Z", ["#wakacje"]),
      makeTx("tx-3", "2024-05-03T10:00:00.000Z", ["#wakacje"]),
    ]);

    provider.failTxIds.add("tx-fail");

    const firstAttempt = await executeTagRename(ctx, { fromTag: "wakacje", toTag: "vacation" });
    expect(firstAttempt.matchedCount).toBe(3);
    expect(firstAttempt.updatedCount).toBe(2);
    expect(firstAttempt.failedIds).toEqual(["tx-fail"]);

    provider.failTxIds.clear();
    const retryResult = await executeTagRename(ctx, {
      fromTag: "wakacje",
      toTag: "vacation",
      retryTxIds: firstAttempt.failedIds,
    });
    expect(retryResult.matchedCount).toBe(1);
    expect(retryResult.updatedCount).toBe(1);
    expect(retryResult.failedIds).toEqual([]);

    const retriedTx = (await provider.getTransactions()).find((t) => t.id === "tx-fail");
    expect(retriedTx?.tags).toEqual(["#vacation"]);
  });

  it("cascades tag renames into TravelConfigStore episode decisions and tag exclusions", async () => {
    await provider.loadTransactions([makeTx("tx-trip", "2024-08-10T10:00:00.000Z", ["#malediwy", "#travel"])]);
    await travelStore.upsertEpisodeDecision({
      destinationTag: "malediwy",
      status: "confirmed",
      startDate: "2024-08-10",
      endDate: "2024-08-18",
      displayName: "Maldives Trip",
    });
    await travelStore.addTagExclusion({ tag: "malediwy", category: "manual" });

    const result = await executeTagRename(ctx, { fromTag: "malediwy", toTag: "maldives" });
    expect(result.cascadedDecisions).toBe(1);
    expect(result.cascadedExclusions).toBe(1);

    const config = await travelStore.loadConfig();
    expect(config.episodeDecisions[0]?.destinationTag).toBe("maldives");
    expect(config.tagExclusions.some((e) => e.tag === "maldives")).toBe(true);
    expect(config.tagExclusions.some((e) => e.tag === "malediwy")).toBe(false);
  });

  it("blocks non-English target tags while permitting accounting exemptions", async () => {
    await provider.loadTransactions([makeTx("tx-1", "2024-08-10T10:00:00.000Z", ["#malediwy", "#zus"])]);

    await expect(executeTagRename(ctx, { fromTag: "malediwy", toTag: "#podróż" })).rejects.toThrow(ServiceError);
    await expect(executeTagRename(ctx, { fromTag: "malediwy", toTag: "#wakacje" })).rejects.toThrow(ServiceError);

    const accountingResult = await executeTagRename(ctx, { fromTag: "malediwy", toTag: "#zus" });
    expect(accountingResult.updatedCount).toBe(1);
  });

  it("lists tag usage across full history with validation metadata", async () => {
    await provider.loadTransactions([
      makeTx("tx-1", "2024-01-01T10:00:00.000Z", ["#malediwy", "#zus"]),
      makeTx("tx-2", "2024-01-02T10:00:00.000Z", ["#malediwy", "#travel"]),
    ]);

    const usage = await listTagUsage(ctx);
    expect(usage[0]).toMatchObject({
      tag: "malediwy",
      count: 2,
      earliestDate: "2024-01-01",
      latestDate: "2024-01-02",
      validation: { valid: false, reason: "polish_word", suggestion: "maldives" },
    });
    expect(usage.find((u) => u.tag === "zus")?.validation.isAccountingExempt).toBe(true);
  });
});
