import "server-only";

import type {
  ProviderCategory,
  ProviderCategoryInput,
  ProviderCurrency,
  ProviderSettings,
  ProviderSnapshot,
  ProviderStatPoint,
  ProviderSyncOptions,
  ProviderSyncResult,
  ProviderSyncStatus,
  ProviderTransaction,
  ProviderTransactionInput,
  ProviderTransactionQuery,
} from "@/lib/schemas/provider";

/**
 * The single seam between application code and any data source.
 * Implementations own their transport; consumers only see generic DTOs.
 */
export interface FinancialDataProvider {
  readonly id: string;

  getSnapshot(): Promise<ProviderSnapshot>;
  getSyncStatus(): Promise<ProviderSyncStatus>;
  getSettings(): Promise<ProviderSettings>;
  getCurrencies(): Promise<ProviderCurrency[]>;
  getCategories(options?: { includeDeleted?: boolean }): Promise<ProviderCategory[]>;
  getTransactions(query?: ProviderTransactionQuery): Promise<ProviderTransaction[]>;
  getStatPoints(monthKeys?: string[]): Promise<ProviderStatPoint[]>;

  createTransaction(input: ProviderTransactionInput): Promise<ProviderTransaction>;
  updateTransaction(id: string, patch: Partial<ProviderTransactionInput>): Promise<ProviderTransaction>;
  deleteTransaction(id: string): Promise<void>;
  upsertCategory(input: ProviderCategoryInput & { id?: string }): Promise<ProviderCategory>;
  updateCategoryOrder(updates: Array<{ id: string; order: number }>): Promise<ProviderCategory[]>;
  renameTag(from: string, to: string): Promise<{ updated: number }>;
  updateSettings(patch: Partial<ProviderSettings>): Promise<ProviderSettings>;

  sync?(options?: ProviderSyncOptions): Promise<ProviderSyncResult>;
  reset?(): Promise<ProviderSnapshot>;
}

export interface ProviderStore {
  read(): Promise<ProviderSnapshot>;
  write(snapshot: ProviderSnapshot): Promise<void>;
  clear(): Promise<void>;
}
