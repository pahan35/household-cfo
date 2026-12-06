import { z } from "zod";

/** Shared Zod DTO contracts for bulk tag rename, merge, and English-language validation. */

export const tagValidationSummarySchema = z.object({
  valid: z.boolean(),
  reason: z.enum(["diacritics", "polish_word"]).optional(),
  suggestion: z.string().optional(),
  isAccountingExempt: z.boolean(),
});
export type TagValidationSummary = z.infer<typeof tagValidationSummarySchema>;

export const tagRenamePreviewInputSchema = z.object({
  fromTag: z.string().trim().min(1),
  toTag: z.string().trim().min(1),
});
export type TagRenamePreviewInput = z.infer<typeof tagRenamePreviewInputSchema>;

export const tagRenamePreviewResultSchema = z.object({
  fromTag: z.string(),
  toTag: z.string(),
  matchedCount: z.number().int().nonnegative(),
  alreadyHasTargetCount: z.number().int().nonnegative(),
  isMerge: z.boolean(),
  earliestDate: z.string().nullable(),
  latestDate: z.string().nullable(),
  sampleTransactionIds: z.array(z.string()),
  targetValidation: tagValidationSummarySchema,
});
export type TagRenamePreviewResult = z.infer<typeof tagRenamePreviewResultSchema>;

export const tagRenameExecuteInputSchema = z.object({
  fromTag: z.string().trim().min(1),
  toTag: z.string().trim().min(1),
  retryTxIds: z.array(z.string().min(1)).optional(),
});
export type TagRenameExecuteInput = z.infer<typeof tagRenameExecuteInputSchema>;

export const tagRenameExecuteResultSchema = z.object({
  fromTag: z.string(),
  toTag: z.string(),
  matchedCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  failedIds: z.array(z.string()),
  cascadedDecisions: z.number().int().nonnegative(),
  cascadedExclusions: z.number().int().nonnegative(),
});
export type TagRenameExecuteResult = z.infer<typeof tagRenameExecuteResultSchema>;

export const tagUsageItemSchema = z.object({
  tag: z.string(),
  count: z.number().int().nonnegative(),
  earliestDate: z.string().nullable(),
  latestDate: z.string().nullable(),
  validation: tagValidationSummarySchema,
});
export type TagUsageItem = z.infer<typeof tagUsageItemSchema>;
