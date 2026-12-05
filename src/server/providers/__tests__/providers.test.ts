import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getProvider, resetProviderCache, setTestProvider } from "../index";
import { LocalDbProvider } from "../local";
import { SeedBackedProvider } from "../seed";
import { InMemoryProviderStore } from "../store";

function makeProvider(id: "seed" | "mock", seed?: number) {
  return new SeedBackedProvider({ id, seed, store: new InMemoryProviderStore(id) });
}

describe("provider contract", () => {
  afterEach(() => {
    setTestProvider(null);
    resetProviderCache();
    vi.unstubAllEnvs();
  });

  for (const id of ["seed", "mock"] as const) {
    describe(id, () => {
      it("generates a complete snapshot", async () => {
        const provider = makeProvider(id, 1234);
        const snapshot = await provider.getSnapshot();

        expect(snapshot.sync.providerId).toBe(id);
        expect(snapshot.currencies.length).toBeGreaterThan(0);
        expect(snapshot.categories.length).toBeGreaterThan(0);
        expect(snapshot.transactions.length).toBeGreaterThan(0);
        expect(snapshot.statPoints.length).toBeGreaterThan(0);
      });

      it("creates, updates and deletes transactions", async () => {
        const provider = makeProvider(id, 1234);
        const created = await provider.createTransaction({
          date: "2026-03-01T00:00:00.000Z",
          sourceId: "cat-account-main",
          destinationId: "cat-expense-groceries",
          amount: 42,
        });

        const updated = await provider.updateTransaction(created.id, { amount: 50 });
        expect(updated.amount).toBe(50);

        await provider.deleteTransaction(created.id);
        const remaining = await provider.getTransactions();
        expect(remaining.some((transaction) => transaction.id === created.id)).toBe(false);
      });

      it("filters transactions by date and category", async () => {
        const provider = makeProvider(id, 1234);
        const transactions = await provider.getTransactions({
          fromDate: "2026-01-01T00:00:00.000Z",
          categoryIds: ["cat-expense-groceries"],
          limit: 2,
        });

        expect(transactions.length).toBeLessThanOrEqual(2);
        expect(
          transactions.every(
            (transaction) =>
              transaction.sourceId === "cat-expense-groceries" || transaction.destinationId === "cat-expense-groceries",
          ),
        ).toBe(true);
      });

      it("renames tags and reorders categories", async () => {
        const provider = makeProvider(id, 1234);
        const renamed = await provider.renameTag("#groceries", "#food");
        expect(renamed.updated).toBeGreaterThan(0);

        const categories = await provider.updateCategoryOrder([{ id: "cat-expense-groceries", order: 99 }]);
        expect(categories.find((category) => category.id === "cat-expense-groceries")?.order).toBe(99);
      });

      it("resets to a fresh snapshot", async () => {
        const provider = makeProvider(id, 1234);
        const before = await provider.getSnapshot();
        await provider.deleteTransaction(before.transactions[0].id);
        const after = await provider.reset();

        expect(after.transactions.length).toBe(before.transactions.length);
      });
    });
  }

  it("keeps the local provider empty until data is imported", async () => {
    const provider = new LocalDbProvider(new InMemoryProviderStore("local"));
    expect((await provider.getSnapshot()).transactions).toHaveLength(0);

    const imported = await makeProvider("mock", 1234).getSnapshot();
    await provider.importSnapshot(imported);
    expect((await provider.getSnapshot()).transactions.length).toBe(imported.transactions.length);
  });

  it("resolves the configured provider", () => {
    vi.stubEnv("DATA_PROVIDER", "mock");
    expect(getProvider().id).toBe("mock");
  });

  it("honors a test provider override", () => {
    const override = makeProvider("seed", 1);
    setTestProvider(override);
    expect(getProvider()).toBe(override);
  });
});
