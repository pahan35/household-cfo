import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ProviderBackedAdapter } from "../app-adapter";
import { SeedBackedProvider } from "../seed";
import { InMemoryProviderStore } from "../store";

describe("provider-backed application adapter", () => {
  let adapter: ProviderBackedAdapter;

  beforeEach(() => {
    const provider = new SeedBackedProvider({ id: "mock", seed: 42, store: new InMemoryProviderStore("mock") });
    adapter = new ProviderBackedAdapter(provider);
  });

  it("serves an application-shaped snapshot", async () => {
    const snapshot = await adapter.getSnapshot();
    expect(snapshot.syncConfig.sync_version).toBeGreaterThan(0);
    expect(snapshot.categories.length).toBeGreaterThan(0);
    expect(snapshot.transactions[0].dateTimestampISO).toBeTruthy();
    expect(typeof snapshot.categories[0].categoryType).toBe("number");
  });

  it("round-trips transaction writes", async () => {
    const created = await adapter.createTransactions([
      {
        id: "",
        sourceId: "cat-account-main",
        destinationId: "cat-expense-groceries",
        sourceAmount: 15,
        destinationAmount: 15,
        dateTimestampISO: "2026-04-01T00:00:00.000Z",
      },
    ]);
    expect(created[0].sourceAmount).toBe(15);

    const updated = await adapter.updateTransaction({ ...created[0], destinationAmount: 25 });
    expect(updated.destinationAmount).toBe(25);
  });

  it("maps category types through the envelope", async () => {
    const upserted = await adapter.upsertCategories([
      { id: "cat-expense-test", name: "Test", categoryType: 3, limitAmount: 100 },
    ]);
    expect(upserted[0].categoryType).toBe(3);
    expect(upserted[0].limitAmount).toBe(100);
  });

  it("returns exchange and stat envelopes", async () => {
    const exchange = await adapter.exchangePing();
    expect(exchange.isSuccess).toBe(true);
    expect(exchange.data?.items?.length).toBeGreaterThan(0);

    const stats = await adapter.statPing();
    expect(stats.isSuccess).toBe(true);
    expect(stats.data?.selection?.points.length).toBeGreaterThan(0);
  });

  it("supports reset", async () => {
    const first = await adapter.getSnapshot();
    await adapter.createTransactions([
      {
        id: "",
        sourceId: "cat-account-main",
        destinationId: "cat-expense-groceries",
        dateTimestampISO: "2026-04-02T00:00:00.000Z",
      },
    ]);
    const reset = await adapter.resetToSeed();
    expect(reset.transactions.length).toBe(first.transactions.length);
  });
});
