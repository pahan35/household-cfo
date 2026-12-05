import "server-only";

import type {
  ProviderCategory,
  ProviderCategoryInput,
  ProviderCategoryType,
  ProviderSnapshot,
  ProviderStatPoint,
  ProviderTransaction,
  ProviderTransactionInput,
} from "@/lib/schemas/provider";
import { getProvider } from "@/server/providers/index";
import type { FinancialDataProvider } from "@/server/providers/types";

/**
 * Bridges the provider port to the application's existing data envelope.
 * The UI keeps its current DTOs while the public app is served by seed data.
 */

export interface AppSettings {
  [key: string]: unknown;
  defaultCurrency?: string;
  language?: string;
  userId?: string;
}

export interface AppCurrency {
  id: string;
  name?: string;
  symbol?: string;
  rate?: number;
  [key: string]: unknown;
}

export interface AppCategory {
  id: string;
  name: string;
  categoryType: number;
  currencyId?: string;
  order?: number;
  amount?: number;
  currentAmount?: number;
  limitAmount?: number;
  deleted?: boolean;
  parentUid?: string | null;
  icon?: string;
  [key: string]: unknown;
}

export interface AppTransaction {
  id: string;
  dateTimestamp?: number;
  dateTimestampISO?: string;
  sourceId?: string;
  destinationId?: string;
  sourceName?: string;
  destinationName?: string;
  sourceAmount?: number;
  destinationAmount?: number;
  amount?: number;
  comment?: string | null;
  tags?: string[];
  deleted?: boolean;
  [key: string]: unknown;
}

export interface AppStatPoint {
  id: string;
  date?: string;
  categories: Array<{
    id: string;
    name?: string;
    amount?: number;
    value?: number;
    limitAmount?: number;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export interface AppSyncConfig {
  id: string;
  sync_version: number;
  sync_status: "idle" | "syncing" | "reconciling" | "error";
  last_synced_at: string | null;
  last_warm_reconcile_at: string | null;
  last_full_reconcile_at: string | null;
  last_cron_run_at: string | null;
  last_error: string | null;
  watermark_tx_ticks: number;
  hot_pull_months: number;
  auto_poll_interval_minutes: number;
  settings_json: AppSettings;
  currencies_json: AppCurrency[];
  updated_at: string;
}

export interface AppSnapshot {
  syncConfig: AppSyncConfig;
  settings: AppSettings;
  currencies: AppCurrency[];
  categories: AppCategory[];
  transactions: AppTransaction[];
  statPoints: AppStatPoint[];
}

export interface AppSyncResult {
  success: boolean;
  tier: "hot" | "warm" | "cold";
  escalated: boolean;
  changed: boolean;
  syncVersion: number;
  recordsSynced: { categories: number; transactions: number; currencies: number; statPoints: number };
  error?: string;
}

const CATEGORY_TYPE_VALUES: Record<ProviderCategoryType, number> = {
  unknown: 0,
  income: 1,
  account: 2,
  expense: 3,
  goal: 4,
  debt: 5,
};

const PROVIDER_TYPE_VALUES: Record<number, ProviderCategoryType> = {
  0: "unknown",
  1: "income",
  2: "account",
  3: "expense",
  4: "goal",
  5: "debt",
  6: "goal",
  7: "account",
};

const TICKS_EPOCH = 621355968000000000;

function toProviderType(value: number | undefined): ProviderCategoryType {
  return PROVIDER_TYPE_VALUES[value ?? 0] ?? "unknown";
}

function transactionMs(transaction: AppTransaction): number {
  const iso = transaction.dateTimestampISO;
  if (iso) {
    const parsed = Date.parse(iso);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  const raw = transaction.dateTimestamp ?? 0;
  return raw > 1e15 ? Math.round((raw - TICKS_EPOCH) / 10000) : raw;
}

function toAppSettings(snapshot: ProviderSnapshot): AppSettings {
  const settings = snapshot.settings;
  return {
    ...settings,
    defaultCurrency: settings.defaultCurrencyId,
    language: settings.language,
    userId: settings.userId,
  };
}

function toAppCategory(category: ProviderCategory): AppCategory {
  return {
    id: category.id,
    name: category.name,
    categoryType: CATEGORY_TYPE_VALUES[category.type],
    currencyId: category.currencyId,
    order: category.order,
    amount: category.amount,
    currentAmount: category.currentAmount,
    limitAmount: category.limitAmount,
    deleted: category.deleted,
    parentUid: category.parentId,
    icon: category.icon,
  };
}

function toProviderCategory(category: AppCategory): ProviderCategoryInput & { id?: string } {
  return {
    id: category.id,
    name: category.name,
    type: toProviderType(category.categoryType),
    currencyId: category.currencyId,
    order: category.order,
    amount: category.amount,
    currentAmount: category.currentAmount,
    limitAmount: category.limitAmount,
    deleted: category.deleted,
    parentId: category.parentUid as string | null | undefined,
    icon: category.icon,
  };
}

function toAppTransaction(transaction: ProviderTransaction): AppTransaction {
  const ms = Date.parse(transaction.date);
  return {
    id: transaction.id,
    dateTimestamp: ms,
    dateTimestampISO: transaction.date,
    timestamp: ms * 10000 + TICKS_EPOCH,
    sourceId: transaction.sourceId,
    destinationId: transaction.destinationId,
    sourceAmount: transaction.sourceAmount,
    destinationAmount: transaction.destinationAmount,
    sourceName: transaction.sourceName,
    destinationName: transaction.destinationName,
    amount: transaction.amount,
    comment: transaction.comment,
    tags: transaction.tags,
    deleted: transaction.deleted,
  };
}

function toProviderTransaction(transaction: AppTransaction): ProviderTransactionInput {
  return {
    date: new Date(transactionMs(transaction)).toISOString(),
    sourceId: transaction.sourceId,
    destinationId: transaction.destinationId,
    sourceAmount: transaction.sourceAmount,
    destinationAmount: transaction.destinationAmount,
    sourceName: transaction.sourceName,
    destinationName: transaction.destinationName,
    amount: transaction.amount,
    comment: transaction.comment,
    tags: transaction.tags,
    deleted: transaction.deleted,
  };
}

function toAppStatPoint(point: ProviderStatPoint): AppStatPoint {
  return {
    id: point.id,
    date: point.date,
    categories: point.categories.map((category) => ({
      id: category.id,
      name: category.name,
      amount: category.amount,
      value: category.value,
      limitAmount: category.limitAmount,
    })),
  };
}

function toAppSnapshot(snapshot: ProviderSnapshot): AppSnapshot {
  const settings = toAppSettings(snapshot);
  const currencies = snapshot.currencies.map((currency) => ({ ...currency }));
  return {
    syncConfig: {
      id: snapshot.sync.providerId,
      sync_version: snapshot.sync.version,
      sync_status: snapshot.sync.status === "error" ? "error" : "idle",
      last_synced_at: snapshot.sync.lastSyncedAt ?? null,
      last_warm_reconcile_at: null,
      last_full_reconcile_at: null,
      last_cron_run_at: null,
      last_error: snapshot.sync.lastError ?? null,
      watermark_tx_ticks: 0,
      hot_pull_months: 3,
      auto_poll_interval_minutes: 0,
      settings_json: settings,
      currencies_json: currencies,
      updated_at: snapshot.sync.lastSyncedAt ?? new Date(0).toISOString(),
    },
    settings,
    currencies,
    categories: snapshot.categories.map(toAppCategory),
    transactions: snapshot.transactions.map(toAppTransaction),
    statPoints: snapshot.statPoints.map(toAppStatPoint),
  };
}

/** Implements the application's adapter contract using the provider port. */
export class ProviderBackedAdapter {
  readonly mode = "external-provider" as const;
  private readonly provider: FinancialDataProvider;

  constructor(provider: FinancialDataProvider = getProvider()) {
    this.provider = provider;
  }

  async getSettings() {
    return { isSuccess: true, data: (await this.provider.getSettings()) as AppSettings };
  }

  async exchangePing(payload?: { items?: Array<{ key: number; entityJson: string | null }> }) {
    const categoryItem = payload?.items?.find((item) => item.key === 2 && item.entityJson);
    if (categoryItem?.entityJson) {
      try {
        const parsed = JSON.parse(categoryItem.entityJson);
        if (Array.isArray(parsed)) {
          for (const category of parsed as AppCategory[]) {
            await this.provider.upsertCategory(toProviderCategory(category));
          }
        }
      } catch {
        // Ignore malformed envelopes; reads still return the current provider state.
      }
    }
    const snapshot = toAppSnapshot(await this.provider.getSnapshot());
    return {
      isSuccess: true,
      data: {
        items: [
          { key: 0, entityJson: JSON.stringify(snapshot.settings) },
          { key: 2, entityJson: JSON.stringify(snapshot.categories) },
          { key: 4, entityJson: JSON.stringify(snapshot.currencies) },
        ],
      },
    };
  }

  async getTransactions(query?: { skip?: number; take?: number; categoryIds?: string[] }) {
    const transactions = await this.provider.getTransactions({
      categoryIds: query?.categoryIds,
      offset: query?.skip,
      limit: query?.take ?? 50,
    });
    return {
      transactions: transactions.map(toAppTransaction),
      importedTransactions: [],
      hasMoreData: (query?.skip ?? 0) + (query?.take ?? 50) < transactions.length,
    };
  }

  async createTransactions(transactions: AppTransaction[]) {
    const created = [];
    for (const transaction of transactions) {
      created.push(toAppTransaction(await this.provider.createTransaction(toProviderTransaction(transaction))));
    }
    return created;
  }

  async updateTransaction(transaction: AppTransaction) {
    const updated = await this.provider.updateTransaction(transaction.id, toProviderTransaction(transaction));
    return toAppTransaction(updated);
  }

  async statPing() {
    const points = await this.provider.getStatPoints();
    return { isSuccess: true, data: { selection: { periodType: 3, points: points.map(toAppStatPoint) } } };
  }

  async getSnapshot() {
    return toAppSnapshot(await this.provider.getSnapshot());
  }

  async upsertCategories(categories: AppCategory[]) {
    const upserted = [];
    for (const category of categories) {
      upserted.push(toAppCategory(await this.provider.upsertCategory(toProviderCategory(category))));
    }
    return upserted;
  }

  async sync(options?: { tier?: "hot" | "warm" | "cold" }): Promise<AppSyncResult> {
    const result = await this.provider.sync?.();
    const snapshot = await this.provider.getSnapshot();
    return {
      success: result?.success ?? true,
      tier: options?.tier ?? "hot",
      escalated: false,
      changed: result?.changed ?? false,
      syncVersion: result?.version ?? snapshot.sync.version,
      recordsSynced: {
        categories: snapshot.categories.length,
        transactions: snapshot.transactions.length,
        currencies: snapshot.currencies.length,
        statPoints: snapshot.statPoints.length,
      },
      error: result?.error,
    };
  }

  async resetToSeed() {
    const snapshot = (await this.provider.reset?.()) ?? (await this.provider.getSnapshot());
    return toAppSnapshot(snapshot);
  }
}
