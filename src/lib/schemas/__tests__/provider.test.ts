import { describe, expect, it } from "vitest";

import {
  emptyProviderSnapshot,
  providerSnapshotSchema,
  providerTransactionInputSchema,
  providerTransactionSchema,
} from "../provider";

describe("provider DTOs", () => {
  it("validates a normalized transaction", () => {
    const parsed = providerTransactionSchema.parse({
      id: "tx-1",
      date: "2026-01-01T00:00:00.000Z",
      sourceId: "cat-account-main",
      destinationId: "cat-expense-groceries",
      amount: 12.5,
      tags: ["#groceries"],
    });

    expect(parsed.date).toBe("2026-01-01T00:00:00.000Z");
    expect(parsed.tags).toEqual(["#groceries"]);
  });

  it("requires a date for new transactions", () => {
    expect(() => providerTransactionInputSchema.parse({ sourceId: "a", destinationId: "b" })).toThrow();
  });

  it("builds an empty snapshot for any provider", () => {
    const snapshot = providerSnapshotSchema.parse(emptyProviderSnapshot("seed"));
    expect(snapshot.sync.providerId).toBe("seed");
    expect(snapshot.categories).toHaveLength(0);
    expect(snapshot.transactions).toHaveLength(0);
  });
});
