import { z } from "zod";

/**
 * Provider-agnostic data contracts. These DTOs deliberately describe our own
 * data model; upstream-specific shapes are translated inside a provider.
 */

export const providerCategoryTypeSchema = z.enum(["unknown", "income", "account", "debt", "expense", "goal"]);
export type ProviderCategoryType = z.infer<typeof providerCategoryTypeSchema>;

export const providerCurrencySchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  symbol: z.string().optional(),
  rate: z.number().optional(),
});
export type ProviderCurrency = z.infer<typeof providerCurrencySchema>;

export const providerCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  type: providerCategoryTypeSchema,
  currencyId: z.string().optional(),
  order: z.number().int().optional(),
  amount: z.number().optional(),
  currentAmount: z.number().optional(),
  limitAmount: z.number().optional(),
  deleted: z.boolean().optional(),
  parentId: z.string().nullish(),
  icon: z.string().optional(),
});
export type ProviderCategory = z.infer<typeof providerCategorySchema>;
export const providerCategoryInputSchema = providerCategorySchema.omit({ id: true });
export type ProviderCategoryInput = z.infer<typeof providerCategoryInputSchema>;

export const providerTransactionSchema = z.object({
  id: z.string(),
  /** Normalized ISO-8601 timestamp. Providers translate upstream formats. */
  date: z.string(),
  sourceId: z.string().optional(),
  destinationId: z.string().optional(),
  sourceAmount: z.number().optional(),
  destinationAmount: z.number().optional(),
  sourceName: z.string().optional(),
  destinationName: z.string().optional(),
  currencyId: z.string().optional(),
  amount: z.number().optional(),
  comment: z.string().nullish(),
  tags: z.array(z.string()).optional(),
  deleted: z.boolean().optional(),
});
export type ProviderTransaction = z.infer<typeof providerTransactionSchema>;
export const providerTransactionInputSchema = providerTransactionSchema.omit({ id: true });
export type ProviderTransactionInput = z.infer<typeof providerTransactionInputSchema>;

export const providerSettingsSchema = z.object({
  defaultCurrencyId: z.string().optional(),
  language: z.string().optional(),
  email: z.string().optional(),
  userId: z.string().optional(),
  periodStartsAt: z.string().optional(),
});
export type ProviderSettings = z.infer<typeof providerSettingsSchema>;

export const providerStatCategorySchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  amount: z.number().optional(),
  value: z.number().optional(),
  limitAmount: z.number().optional(),
});
export type ProviderStatCategory = z.infer<typeof providerStatCategorySchema>;

export const providerStatPointSchema = z.object({
  id: z.string(),
  date: z.string().optional(),
  categories: z.array(providerStatCategorySchema),
});
export type ProviderStatPoint = z.infer<typeof providerStatPointSchema>;

export const providerSyncStatusSchema = z.object({
  providerId: z.string(),
  version: z.number().int(),
  status: z.enum(["idle", "syncing", "error"]),
  lastSyncedAt: z.string().nullish(),
  lastError: z.string().nullish(),
});
export type ProviderSyncStatus = z.infer<typeof providerSyncStatusSchema>;

export const providerSnapshotSchema = z.object({
  settings: providerSettingsSchema,
  currencies: z.array(providerCurrencySchema),
  categories: z.array(providerCategorySchema),
  transactions: z.array(providerTransactionSchema),
  statPoints: z.array(providerStatPointSchema),
  sync: providerSyncStatusSchema,
});
export type ProviderSnapshot = z.infer<typeof providerSnapshotSchema>;

export const providerTransactionQuerySchema = z.object({
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  categoryIds: z.array(z.string()).optional(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional(),
});
export type ProviderTransactionQuery = z.infer<typeof providerTransactionQuerySchema>;

export const providerSyncOptionsSchema = z.object({
  force: z.boolean().optional(),
});
export type ProviderSyncOptions = z.infer<typeof providerSyncOptionsSchema>;

export const providerSyncResultSchema = z.object({
  success: z.boolean(),
  changed: z.boolean(),
  version: z.number().int(),
  records: z.object({
    categories: z.number().int(),
    transactions: z.number().int(),
  }),
  error: z.string().optional(),
});
export type ProviderSyncResult = z.infer<typeof providerSyncResultSchema>;

export function emptyProviderSnapshot(providerId: string): ProviderSnapshot {
  return {
    settings: {},
    currencies: [],
    categories: [],
    transactions: [],
    statPoints: [],
    sync: { providerId, version: 0, status: "idle", lastSyncedAt: null, lastError: null },
  };
}
