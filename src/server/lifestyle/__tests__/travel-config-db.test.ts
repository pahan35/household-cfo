import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { matchEpisodeDecision, normalizeTravelTag } from "@/lib/schemas/travel-config";

import {
  DEFAULT_TAG_EXCLUSIONS,
  getTravelConfigStore,
  InMemoryTravelConfigStore,
  setTestTravelConfigStore,
} from "../travel-config-db";

describe("travel-config-db", () => {
  let store: InMemoryTravelConfigStore;

  beforeEach(() => {
    store = new InMemoryTravelConfigStore();
    setTestTravelConfigStore(store);
  });

  afterEach(() => {
    setTestTravelConfigStore(null);
  });

  it("normalizes travel tags consistently", () => {
    expect(normalizeTravelTag("  #Maldives  ")).toBe("maldives");
    expect(normalizeTravelTag("##Austria")).toBe("austria");
    expect(normalizeTravelTag("VAT-7")).toBe("vat-7");
  });

  it("seeds default structural and merchant exclusions idempotently", async () => {
    const first = await store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS);
    expect(first.tagExclusions.length).toBe(DEFAULT_TAG_EXCLUSIONS.length);
    expect(first.tagExclusions.find((t) => t.tag === "subscription")?.isBuiltIn).toBe(true);
    expect(first.tagExclusions.find((t) => t.tag === "wolt")?.isBuiltIn).toBe(false);

    await store.addTagExclusion({ tag: "#custom-noise", category: "manual" });
    const second = await store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS);
    expect(second.tagExclusions.length).toBe(DEFAULT_TAG_EXCLUSIONS.length + 1);
    expect(second.tagExclusions.some((t) => t.tag === "custom-noise")).toBe(true);
  });

  it("adds and removes dynamic tag exclusions", async () => {
    await store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS);
    const added = await store.addTagExclusion({ tag: "  #BoltFood  " });
    expect(added.tag).toBe("boltfood");
    expect(added.category).toBe("manual");
    expect(added.isBuiltIn).toBe(false);

    // Duplicate add returns existing entry
    const dup = await store.addTagExclusion({ tag: "#boltfood" });
    expect(dup.tag).toBe("boltfood");

    expect(await store.removeTagExclusion("#BoltFood")).toBe(true);
    expect(await store.removeTagExclusion("missing-tag")).toBe(false);
  });

  it("matches episode decisions within +/-14 days and picks closest midpoint", () => {
    const decisions = [
      {
        id: "dec-jul",
        destinationTag: "austria",
        status: "confirmed" as const,
        startDate: "2025-07-01",
        endDate: "2025-07-10",
        dismissedCandidateTxIds: [],
      },
      {
        id: "dec-aug",
        destinationTag: "austria",
        status: "dismissed" as const,
        startDate: "2025-07-22",
        endDate: "2025-07-28",
        dismissedCandidateTxIds: [],
      },
    ];

    // Exact or shifted within tolerance picks dec-jul (midpoint closer to Jul 4-12)
    expect(matchEpisodeDecision(decisions, "#Austria", "2025-07-03", "2025-07-12")?.id).toBe("dec-jul");

    // Window near late July picks dec-aug
    expect(matchEpisodeDecision(decisions, "austria", "2025-07-23", "2025-07-29")?.id).toBe("dec-aug");

    // Window shifted 10 days before dec-jul still matches within 14-day tolerance
    expect(matchEpisodeDecision(decisions, "austria", "2025-06-20", "2025-06-24")?.id).toBe("dec-jul");

    // Window 20+ days away does not match
    expect(matchEpisodeDecision(decisions, "austria", "2026-02-15", "2026-02-22")).toBeUndefined();
  });

  it("upserts episode decisions while preserving dismissedCandidateTxIds", async () => {
    const created = await store.upsertEpisodeDecision({
      destinationTag: "#maldives",
      status: "confirmed",
      startDate: "2025-09-25",
      endDate: "2025-10-02",
      displayName: "Maldives (Sep 2025)",
    });
    expect(created.destinationTag).toBe("maldives");
    expect(created.status).toBe("confirmed");

    const afterDismissTx = await store.dismissUntaggedCandidate({
      decisionId: created.id,
      destinationTag: "maldives",
      startDate: "2025-09-25",
      endDate: "2025-10-02",
      txId: "tx-coffee-1",
    });
    expect(afterDismissTx.dismissedCandidateTxIds).toEqual(["tx-coffee-1"]);

    // Updating status/dates within 14-day window reuses row and preserves dismissedCandidateTxIds
    const updated = await store.upsertEpisodeDecision({
      destinationTag: "maldives",
      status: "dismissed",
      startDate: "2025-09-26",
      endDate: "2025-10-03",
    });
    expect(updated.id).toBe(created.id);
    expect(updated.status).toBe("dismissed");
    expect(updated.dismissedCandidateTxIds).toEqual(["tx-coffee-1"]);

    expect(await store.deleteEpisodeDecision(created.id)).toBe(true);
    expect(await store.deleteEpisodeDecision(created.id)).toBe(false);
  });

  it("creates a confirmed decision row when dismissing an untagged candidate on a bookended episode without prior DB decision", async () => {
    const decision = await store.dismissUntaggedCandidate({
      destinationTag: "#madeira",
      startDate: "2023-11-09",
      endDate: "2023-11-22",
      displayName: "Madeira (Nov 2023)",
      txId: "tx-domestic-pharmacy",
    });

    expect(decision.status).toBe("confirmed");
    expect(decision.destinationTag).toBe("madeira");
    expect(decision.dismissedCandidateTxIds).toEqual(["tx-domestic-pharmacy"]);

    // Dismissing the same txId again is idempotent
    const second = await store.dismissUntaggedCandidate({
      destinationTag: "madeira",
      startDate: "2023-11-09",
      endDate: "2023-11-22",
      txId: "tx-domestic-pharmacy",
    });
    expect(second.id).toBe(decision.id);
    expect(second.dismissedCandidateTxIds).toEqual(["tx-domestic-pharmacy"]);

    // Active store getter respects test injection
    expect(getTravelConfigStore()).toBe(store);
  });
});
