import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { InMemoryTravelConfigStore, setTestTravelConfigStore } from "@/server/lifestyle/travel-config-db";

import {
  addTagExclusion,
  deleteEpisodeDecision,
  dismissUntaggedCandidate,
  getTravelConfig,
  removeTagExclusion,
  upsertEpisodeDecision,
} from "../travel-config-service";
import { type AuthContext, ServiceError } from "../types";

const ctx: AuthContext = { subject: "user@example.com", source: "session" };

describe("travel-config-service", () => {
  beforeEach(() => setTestTravelConfigStore(new InMemoryTravelConfigStore()));
  afterEach(() => setTestTravelConfigStore(null));

  it("seeds default structural and merchant exclusions on first getTravelConfig", async () => {
    const config = await getTravelConfig(ctx);
    expect(config.tagExclusions.length).toBeGreaterThan(10);
    expect(config.tagExclusions.some((t) => t.tag === "subscription" && t.isBuiltIn)).toBe(true);
    expect(config.tagExclusions.some((t) => t.tag === "wolt" && !t.isBuiltIn)).toBe(true);
    expect(config.episodeDecisions).toEqual([]);
  });

  it("validates and manages dynamic tag exclusions while protecting built-in and bookend tags", async () => {
    const { exclusion, config } = await addTagExclusion(ctx, { tag: "  #BoltFood " });
    expect(exclusion.tag).toBe("boltfood");
    expect(exclusion.category).toBe("manual");
    expect(config.tagExclusions.some((t) => t.tag === "boltfood")).toBe(true);

    // Reject reserved bookends
    await expect(addTagExclusion(ctx, { tag: "#travel" })).rejects.toThrow(ServiceError);
    await expect(addTagExclusion(ctx, { tag: "end-travel" })).rejects.toThrow(ServiceError);
    await expect(addTagExclusion(ctx, { tag: "###" })).rejects.toThrow(ServiceError);

    // Reject removing built-in structural tag
    await expect(removeTagExclusion(ctx, { tag: "subscription" })).rejects.toMatchObject({
      code: "invalid",
    });

    // Reject removing absent tag
    await expect(removeTagExclusion(ctx, { tag: "does-not-exist" })).rejects.toMatchObject({
      code: "not_found",
    });

    // Allow removing legacy merchant and manual exclusions
    const afterMerchantRemove = await removeTagExclusion(ctx, { tag: "wolt" });
    expect(afterMerchantRemove.config.tagExclusions.some((t) => t.tag === "wolt")).toBe(false);

    const afterManualRemove = await removeTagExclusion(ctx, { tag: "boltfood" });
    expect(afterManualRemove.config.tagExclusions.some((t) => t.tag === "boltfood")).toBe(false);
  });

  it("upserts, dismisses candidates on, and deletes episode decisions", async () => {
    await expect(
      upsertEpisodeDecision(ctx, {
        destinationTag: "maldives",
        status: "confirmed",
        startDate: "2025-10-05",
        endDate: "2025-10-01",
      }),
    ).rejects.toMatchObject({ code: "invalid" });

    const confirmed = await upsertEpisodeDecision(ctx, {
      destinationTag: "#Maldives",
      status: "confirmed",
      startDate: "2025-09-25",
      endDate: "2025-10-02",
      displayName: "Maldives (Sep 2025)",
    });
    expect(confirmed.decision.status).toBe("confirmed");
    expect(confirmed.config.episodeDecisions).toHaveLength(1);

    const dismissedCandidate = await dismissUntaggedCandidate(ctx, {
      decisionId: confirmed.decision.id,
      destinationTag: "maldives",
      startDate: "2025-09-25",
      endDate: "2025-10-02",
      txId: "tx-unt-1",
    });
    expect(dismissedCandidate.decision.dismissedCandidateTxIds).toEqual(["tx-unt-1"]);

    const deleted = await deleteEpisodeDecision(ctx, { id: confirmed.decision.id });
    expect(deleted.config.episodeDecisions).toHaveLength(0);

    await expect(deleteEpisodeDecision(ctx, { id: confirmed.decision.id })).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
