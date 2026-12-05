import "server-only";

import {
  type AddTagExclusionDto,
  type DeleteEpisodeDecisionDto,
  type DismissUntaggedCandidateDto,
  normalizeTravelTag,
  type RemoveTagExclusionDto,
  type TravelConfig,
  type TravelEpisodeDecision,
  type TravelTagExclusion,
  type UpsertEpisodeDecisionDto,
} from "@/lib/schemas/travel-config";
import { DEFAULT_TAG_EXCLUSIONS, getTravelConfigStore } from "@/server/lifestyle/travel-config-db";

import { type AuthContext, guard, ServiceError } from "./types";

const RESERVED_TRAVEL_BOOKEND_TAGS = new Set(["travel", "end-travel", "concert"]);

export async function getTravelConfig(_ctx: AuthContext): Promise<TravelConfig> {
  return guard("internal", "Failed to load travel configuration", () =>
    getTravelConfigStore().seedIfEmpty(DEFAULT_TAG_EXCLUSIONS),
  );
}

export async function upsertEpisodeDecision(
  _ctx: AuthContext,
  input: UpsertEpisodeDecisionDto,
): Promise<{ decision: TravelEpisodeDecision; config: TravelConfig }> {
  const normTag = normalizeTravelTag(input.destinationTag);
  if (!normTag) {
    throw new ServiceError("invalid", "Destination tag must not be empty");
  }
  if (input.endDate < input.startDate) {
    throw new ServiceError("invalid", "End date must be on or after start date");
  }

  const store = getTravelConfigStore();
  await guard("internal", "Failed to seed travel configuration", () => store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS));

  const decision = await guard("internal", "Failed to save travel episode decision", () =>
    store.upsertEpisodeDecision({
      ...input,
      destinationTag: normTag,
    }),
  );
  const config = await guard("internal", "Failed to reload travel configuration", () => store.loadConfig());
  return { decision, config };
}

export async function deleteEpisodeDecision(
  _ctx: AuthContext,
  { id }: DeleteEpisodeDecisionDto,
): Promise<{ config: TravelConfig }> {
  const store = getTravelConfigStore();
  const deleted = await guard("internal", "Failed to delete travel episode decision", () =>
    store.deleteEpisodeDecision(id),
  );
  if (!deleted) {
    throw new ServiceError("not_found", `Travel episode decision not found: ${id}`);
  }
  const config = await guard("internal", "Failed to reload travel configuration", () => store.loadConfig());
  return { config };
}

export async function dismissUntaggedCandidate(
  _ctx: AuthContext,
  input: DismissUntaggedCandidateDto,
): Promise<{ decision: TravelEpisodeDecision; config: TravelConfig }> {
  const normTag = normalizeTravelTag(input.destinationTag);
  if (!normTag) {
    throw new ServiceError("invalid", "Destination tag must not be empty");
  }
  if (input.endDate < input.startDate) {
    throw new ServiceError("invalid", "End date must be on or after start date");
  }

  const store = getTravelConfigStore();
  await guard("internal", "Failed to seed travel configuration", () => store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS));

  const decision = await guard("internal", "Failed to dismiss untagged candidate", () =>
    store.dismissUntaggedCandidate({
      ...input,
      destinationTag: normTag,
    }),
  );
  const config = await guard("internal", "Failed to reload travel configuration", () => store.loadConfig());
  return { decision, config };
}

export async function addTagExclusion(
  _ctx: AuthContext,
  input: AddTagExclusionDto,
): Promise<{ exclusion: TravelTagExclusion; config: TravelConfig }> {
  const normTag = normalizeTravelTag(input.tag);
  if (!normTag) {
    throw new ServiceError("invalid", "Tag exclusion must not be empty");
  }
  if (RESERVED_TRAVEL_BOOKEND_TAGS.has(normTag)) {
    throw new ServiceError("invalid", `Cannot ignore reserved tag: #${normTag}`);
  }

  const store = getTravelConfigStore();
  await guard("internal", "Failed to seed travel configuration", () => store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS));

  const exclusion = await guard("internal", "Failed to add tag exclusion", () =>
    store.addTagExclusion({
      tag: normTag,
      category: input.category ?? "manual",
    }),
  );
  const config = await guard("internal", "Failed to reload travel configuration", () => store.loadConfig());
  return { exclusion, config };
}

export async function removeTagExclusion(
  _ctx: AuthContext,
  { tag }: RemoveTagExclusionDto,
): Promise<{ config: TravelConfig }> {
  const normTag = normalizeTravelTag(tag);
  if (!normTag) {
    throw new ServiceError("invalid", "Tag exclusion must not be empty");
  }

  const store = getTravelConfigStore();
  const current = await guard("internal", "Failed to load travel configuration", () =>
    store.seedIfEmpty(DEFAULT_TAG_EXCLUSIONS),
  );

  const existing = current.tagExclusions.find((item) => item.tag === normTag);
  if (!existing) {
    throw new ServiceError("not_found", `Ignored tag not found: #${normTag}`);
  }
  if (existing.isBuiltIn) {
    throw new ServiceError("invalid", `Built-in structural tag cannot be removed: #${normTag}`);
  }

  await guard("internal", "Failed to remove tag exclusion", () => store.removeTagExclusion(normTag));
  const config = await guard("internal", "Failed to reload travel configuration", () => store.loadConfig());
  return { config };
}
