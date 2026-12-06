"use server";

import { z } from "zod";

import { tagRenameExecuteInputSchema, tagRenamePreviewInputSchema } from "@/lib/schemas/tag-management";
import { executeTagRename, listTagUsage, previewTagRename } from "@/server/services/tag-rename-service";

import { authActionClient } from "./action-client";

export const listTagUsageAction = authActionClient
  .inputSchema(z.object({}))
  .action(({ ctx }) => listTagUsage(ctx.auth));

export const previewTagRenameAction = authActionClient
  .inputSchema(tagRenamePreviewInputSchema)
  .action(({ parsedInput, ctx }) => previewTagRename(ctx.auth, parsedInput));

export const executeTagRenameAction = authActionClient
  .inputSchema(tagRenameExecuteInputSchema)
  .action(({ parsedInput, ctx }) => executeTagRename(ctx.auth, parsedInput));
