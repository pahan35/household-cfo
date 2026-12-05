"use server";

import { z } from "zod";

import {
  addTagExclusionSchema,
  deleteEpisodeDecisionSchema,
  dismissUntaggedCandidateSchema,
  removeTagExclusionSchema,
  upsertEpisodeDecisionSchema,
} from "@/lib/schemas/travel-config";
import {
  addTagExclusion,
  deleteEpisodeDecision,
  dismissUntaggedCandidate,
  getTravelConfig,
  removeTagExclusion,
  upsertEpisodeDecision,
} from "@/server/services/travel-config-service";

import { authActionClient } from "./action-client";

export const getTravelConfigAction = authActionClient
  .inputSchema(z.object({}))
  .action(({ ctx }) => getTravelConfig(ctx.auth));

export const upsertEpisodeDecisionAction = authActionClient
  .inputSchema(upsertEpisodeDecisionSchema)
  .action(({ parsedInput, ctx }) => upsertEpisodeDecision(ctx.auth, parsedInput));

export const deleteEpisodeDecisionAction = authActionClient
  .inputSchema(deleteEpisodeDecisionSchema)
  .action(({ parsedInput, ctx }) => deleteEpisodeDecision(ctx.auth, parsedInput));

export const dismissUntaggedCandidateAction = authActionClient
  .inputSchema(dismissUntaggedCandidateSchema)
  .action(({ parsedInput, ctx }) => dismissUntaggedCandidate(ctx.auth, parsedInput));

export const addTagExclusionAction = authActionClient
  .inputSchema(addTagExclusionSchema)
  .action(({ parsedInput, ctx }) => addTagExclusion(ctx.auth, parsedInput));

export const removeTagExclusionAction = authActionClient
  .inputSchema(removeTagExclusionSchema)
  .action(({ parsedInput, ctx }) => removeTagExclusion(ctx.auth, parsedInput));
