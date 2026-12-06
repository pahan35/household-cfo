"use client";

import { toast } from "sonner";
import useSWR, { mutate, type SWRResponse } from "swr";

import {
  type AddTagExclusionDto,
  type DismissUntaggedCandidateDto,
  matchEpisodeDecision,
  normalizeTravelTag,
  type TravelConfig,
  type UpsertEpisodeDecisionDto,
} from "@/lib/schemas/travel-config";
import {
  addTagExclusionAction,
  deleteEpisodeDecisionAction,
  dismissUntaggedCandidateAction,
  removeTagExclusionAction,
  upsertEpisodeDecisionAction,
} from "@/server/actions/travel-config-actions";

export const TRAVEL_CONFIG_QUERY_KEY = ["lifestyle", "travel-config"] as const;

const EMPTY_CONFIG: TravelConfig = {
  tagExclusions: [],
  episodeDecisions: [],
};

async function fetchTravelConfig(): Promise<TravelConfig> {
  const res = await fetch("/api/v1/lifestyle/travel-config", {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to load travel configuration: HTTP ${res.status}`);
  }
  return (await res.json()) as TravelConfig;
}

export function useTravelConfigQuery(fallbackData?: TravelConfig): SWRResponse<TravelConfig, Error> {
  return useSWR<TravelConfig, Error>(TRAVEL_CONFIG_QUERY_KEY, fetchTravelConfig, {
    fallbackData,
    dedupingInterval: 2_000,
    revalidateOnFocus: true,
    keepPreviousData: true,
  });
}

export function revalidateTravelConfig(): Promise<TravelConfig | undefined> {
  return mutate<TravelConfig>(TRAVEL_CONFIG_QUERY_KEY);
}

function extractActionError(
  result: { data?: unknown; serverError?: string; validationErrors?: unknown } | undefined,
  fallbackMessage: string,
): string {
  if (result?.serverError) return result.serverError;
  if (result?.validationErrors) return "Invalid travel configuration input";
  return fallbackMessage;
}

export async function confirmTravelEpisode(input: Omit<UpsertEpisodeDecisionDto, "status">): Promise<boolean> {
  return runEpisodeDecisionMutation({ ...input, status: "confirmed" }, "Failed to confirm travel episode");
}

export async function dismissTravelEpisode(input: Omit<UpsertEpisodeDecisionDto, "status">): Promise<boolean> {
  return runEpisodeDecisionMutation({ ...input, status: "dismissed" }, "Failed to dismiss travel episode");
}

async function runEpisodeDecisionMutation(input: UpsertEpisodeDecisionDto, fallbackError: string): Promise<boolean> {
  const normTag = normalizeTravelTag(input.destinationTag);
  try {
    await mutate<TravelConfig>(
      TRAVEL_CONFIG_QUERY_KEY,
      async () => {
        const res = await upsertEpisodeDecisionAction({ ...input, destinationTag: normTag });
        if (!res?.data?.config) {
          throw new Error(extractActionError(res, fallbackError));
        }
        return res.data.config;
      },
      {
        optimisticData: (current = EMPTY_CONFIG) => {
          const existing =
            (input.id ? current.episodeDecisions.find((d) => d.id === input.id) : undefined) ??
            matchEpisodeDecision(current.episodeDecisions, normTag, input.startDate, input.endDate, 14);

          if (existing) {
            return {
              ...current,
              episodeDecisions: current.episodeDecisions.map((d) =>
                d.id === existing.id
                  ? {
                      ...d,
                      status: input.status,
                      startDate: input.startDate,
                      endDate: input.endDate,
                      displayName: input.displayName !== undefined ? input.displayName : d.displayName,
                    }
                  : d,
              ),
            };
          }

          return {
            ...current,
            episodeDecisions: [
              {
                id: input.id ?? `optimistic-${normTag}-${input.startDate}`,
                destinationTag: normTag,
                status: input.status,
                startDate: input.startDate,
                endDate: input.endDate,
                displayName: input.displayName ?? null,
                dismissedCandidateTxIds: [],
              },
              ...current.episodeDecisions,
            ],
          };
        },
        rollbackOnError: true,
        populateCache: true,
        revalidate: false,
      },
    );
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : fallbackError);
    return false;
  }
}

export async function deleteTravelEpisodeDecision(id: string): Promise<boolean> {
  try {
    await mutate<TravelConfig>(
      TRAVEL_CONFIG_QUERY_KEY,
      async () => {
        const res = await deleteEpisodeDecisionAction({ id });
        if (!res?.data?.config) {
          throw new Error(extractActionError(res, "Failed to delete episode decision"));
        }
        return res.data.config;
      },
      {
        optimisticData: (current = EMPTY_CONFIG) => ({
          ...current,
          episodeDecisions: current.episodeDecisions.filter((d) => d.id !== id),
        }),
        rollbackOnError: true,
        populateCache: true,
        revalidate: false,
      },
    );
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Failed to delete episode decision");
    return false;
  }
}

export async function dismissTravelCandidate(input: DismissUntaggedCandidateDto): Promise<boolean> {
  const normTag = normalizeTravelTag(input.destinationTag);
  try {
    await mutate<TravelConfig>(
      TRAVEL_CONFIG_QUERY_KEY,
      async () => {
        const res = await dismissUntaggedCandidateAction({ ...input, destinationTag: normTag });
        if (!res?.data?.config) {
          throw new Error(extractActionError(res, "Failed to dismiss untagged candidate"));
        }
        return res.data.config;
      },
      {
        optimisticData: (current = EMPTY_CONFIG) => {
          const existing =
            (input.decisionId ? current.episodeDecisions.find((d) => d.id === input.decisionId) : undefined) ??
            matchEpisodeDecision(current.episodeDecisions, normTag, input.startDate, input.endDate, 14);

          if (existing) {
            const nextIds = Array.from(new Set([...existing.dismissedCandidateTxIds, input.txId]));
            return {
              ...current,
              episodeDecisions: current.episodeDecisions.map((d) =>
                d.id === existing.id ? { ...d, dismissedCandidateTxIds: nextIds } : d,
              ),
            };
          }

          return {
            ...current,
            episodeDecisions: [
              {
                id: `optimistic-${normTag}-${input.startDate}`,
                destinationTag: normTag,
                status: "confirmed",
                startDate: input.startDate,
                endDate: input.endDate,
                displayName: input.displayName ?? null,
                dismissedCandidateTxIds: [input.txId],
              },
              ...current.episodeDecisions,
            ],
          };
        },
        rollbackOnError: true,
        populateCache: true,
        revalidate: false,
      },
    );
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Failed to dismiss untagged candidate");
    return false;
  }
}

export async function ignoreTravelTag(input: AddTagExclusionDto): Promise<boolean> {
  const normTag = normalizeTravelTag(input.tag);
  if (!normTag) {
    toast.error("Please enter a valid tag name");
    return false;
  }

  try {
    await mutate<TravelConfig>(
      TRAVEL_CONFIG_QUERY_KEY,
      async () => {
        const res = await addTagExclusionAction({ tag: normTag, category: input.category ?? "manual" });
        if (!res?.data?.config) {
          throw new Error(extractActionError(res, "Failed to ignore tag"));
        }
        return res.data.config;
      },
      {
        optimisticData: (current = EMPTY_CONFIG) => {
          if (current.tagExclusions.some((t) => t.tag === normTag)) {
            return current;
          }
          return {
            ...current,
            tagExclusions: [
              ...current.tagExclusions,
              { tag: normTag, category: input.category ?? "manual", isBuiltIn: false },
            ],
          };
        },
        rollbackOnError: true,
        populateCache: true,
        revalidate: false,
      },
    );
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Failed to ignore tag");
    return false;
  }
}

export async function unignoreTravelTag(tag: string): Promise<boolean> {
  const normTag = normalizeTravelTag(tag);
  try {
    await mutate<TravelConfig>(
      TRAVEL_CONFIG_QUERY_KEY,
      async () => {
        const res = await removeTagExclusionAction({ tag: normTag });
        if (!res?.data?.config) {
          throw new Error(extractActionError(res, "Failed to remove ignored tag"));
        }
        return res.data.config;
      },
      {
        optimisticData: (current = EMPTY_CONFIG) => ({
          ...current,
          tagExclusions: current.tagExclusions.filter((t) => t.tag !== normTag || t.isBuiltIn),
        }),
        rollbackOnError: true,
        populateCache: true,
        revalidate: false,
      },
    );
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Failed to remove ignored tag");
    return false;
  }
}
