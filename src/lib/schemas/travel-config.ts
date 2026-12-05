import { z } from "zod";

/** Shared DTO contracts and window-matching utilities for Travel Episode configuration. */

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Normalizes a tag string for storage and matching: trims whitespace, strips leading `#`, lowercases. */
export function normalizeTravelTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").trim().toLowerCase();
}

export const travelTagExclusionCategorySchema = z.enum(["structural", "merchant", "manual"]);
export type TravelTagExclusionCategory = z.infer<typeof travelTagExclusionCategorySchema>;

export const travelTagExclusionSchema = z.object({
  tag: z.string().min(1).max(120),
  category: travelTagExclusionCategorySchema.default("manual"),
  isBuiltIn: z.boolean().default(false),
  createdAt: z.string().optional(),
});
export type TravelTagExclusion = z.infer<typeof travelTagExclusionSchema>;

export const travelEpisodeDecisionStatusSchema = z.enum(["confirmed", "dismissed"]);
export type TravelEpisodeDecisionStatus = z.infer<typeof travelEpisodeDecisionStatusSchema>;

const dateStringSchema = z.string().regex(ISO_DATE_REGEX, "Date must be formatted as YYYY-MM-DD");

export const travelEpisodeDecisionSchema = z.object({
  id: z.string().min(1),
  destinationTag: z.string().min(1).max(120),
  status: travelEpisodeDecisionStatusSchema,
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  displayName: z.string().max(160).nullable().optional(),
  dismissedCandidateTxIds: z.array(z.string().min(1)).default([]),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type TravelEpisodeDecision = z.infer<typeof travelEpisodeDecisionSchema>;

export const travelConfigSchema = z.object({
  tagExclusions: z.array(travelTagExclusionSchema),
  episodeDecisions: z.array(travelEpisodeDecisionSchema),
});
export type TravelConfig = z.infer<typeof travelConfigSchema>;

export const upsertEpisodeDecisionSchema = z.object({
  id: z.string().min(1).optional(),
  destinationTag: z.string().min(1).max(120),
  status: travelEpisodeDecisionStatusSchema,
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  displayName: z.string().max(160).nullable().optional(),
});
export type UpsertEpisodeDecisionDto = z.infer<typeof upsertEpisodeDecisionSchema>;

export const deleteEpisodeDecisionSchema = z.object({
  id: z.string().min(1),
});
export type DeleteEpisodeDecisionDto = z.infer<typeof deleteEpisodeDecisionSchema>;

export const dismissUntaggedCandidateSchema = z.object({
  decisionId: z.string().min(1).optional(),
  destinationTag: z.string().min(1).max(120),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  displayName: z.string().max(160).nullable().optional(),
  txId: z.string().min(1),
});
export type DismissUntaggedCandidateDto = z.infer<typeof dismissUntaggedCandidateSchema>;

export const addTagExclusionSchema = z.object({
  tag: z.string().min(1).max(120),
  category: travelTagExclusionCategorySchema.optional(),
});
export type AddTagExclusionDto = z.infer<typeof addTagExclusionSchema>;

export const removeTagExclusionSchema = z.object({
  tag: z.string().min(1).max(120),
});
export type RemoveTagExclusionDto = z.infer<typeof removeTagExclusionSchema>;

function parseUtcDateMs(dateStr: string): number {
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Matches a persisted decision to a detected episode cluster by normalized `destinationTag`
 * and overlapping `[startDate, endDate]` window within `toleranceDays` (default 14 days).
 * Selects the closest interval midpoint if multiple decisions match for a reused tag.
 */
export function matchEpisodeDecision(
  decisions: TravelEpisodeDecision[],
  destinationTag: string,
  startDate: string,
  endDate: string,
  toleranceDays = 14,
): TravelEpisodeDecision | undefined {
  const normTag = normalizeTravelTag(destinationTag);
  if (!normTag) return undefined;

  const epStart = parseUtcDateMs(startDate);
  const epEnd = parseUtcDateMs(endDate);
  const epMid = (epStart + epEnd) / 2;
  const toleranceMs = Math.max(0, toleranceDays) * DAY_MS;

  let bestMatch: TravelEpisodeDecision | undefined;
  let bestMidDistance = Number.POSITIVE_INFINITY;

  for (const decision of decisions) {
    if (normalizeTravelTag(decision.destinationTag) !== normTag) continue;

    const decStart = parseUtcDateMs(decision.startDate);
    const decEnd = parseUtcDateMs(decision.endDate);

    if (decStart - toleranceMs <= epEnd && decEnd + toleranceMs >= epStart) {
      const decMid = (decStart + decEnd) / 2;
      const distance = Math.abs(decMid - epMid);
      if (distance < bestMidDistance) {
        bestMidDistance = distance;
        bestMatch = decision;
      }
    }
  }

  return bestMatch;
}
