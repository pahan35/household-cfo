import "server-only";

import type {
  ProviderCategory,
  ProviderCategoryInput,
  ProviderSettings,
  ProviderSnapshot,
  ProviderSyncOptions,
  ProviderSyncResult,
  ProviderSyncStatus,
  ProviderTransaction,
  ProviderTransactionInput,
  ProviderTransactionQuery,
} from "@/lib/schemas/provider";
import { createRandomSeed, generateSeedSnapshot } from "@/server/providers/seed-data";
import { InMemoryProviderStore } from "@/server/providers/store";
import type { FinancialDataProvider, ProviderStore } from "@/server/providers/types";

import { randomUUID } from "node:crypto";

export interface SeedProviderOptions {
  id: string;
  seed?: number;
  store?: ProviderStore;
  autoSeed?: boolean;
}

/** Snapshot-backed provider. Auto-seeding makes the public app useful without credentials. */
export class SeedBackedProvider implements FinancialDataProvider {
  readonly id: string;
  protected readonly seed?: number;
  protected readonly autoSeed: boolean;
  protected readonly store: ProviderStore;

  constructor(options: SeedProviderOptions) {
    this.id = options.id;
    this.seed = options.seed;
    this.autoSeed = options.autoSeed ?? true;
    this.store = options.store ?? new InMemoryProviderStore(options.id);
  }

  private async snapshot(): Promise<ProviderSnapshot> {
    const current = await this.store.read();
    if (this.autoSeed && current.categories.length === 0 && current.transactions.length === 0) {
      const generated = generateSeedSnapshot(this.seed ?? createRandomSeed(), this.id);
      await this.store.write(generated);
      return generated;
    }
    return current;
  }

  private async save(snapshot: ProviderSnapshot): Promise<void> {
    await this.store.write({ ...snapshot, sync: { ...snapshot.sync, version: snapshot.sync.version + 1 } });
  }

  protected async writeSnapshot(snapshot: ProviderSnapshot): Promise<void> {
    await this.store.write(snapshot);
  }

  async getSnapshot(): Promise<ProviderSnapshot> {
    return this.snapshot();
  }

  async getSyncStatus(): Promise<ProviderSyncStatus> {
    return (await this.snapshot()).sync;
  }

  async getSettings(): Promise<ProviderSettings> {
    return (await this.snapshot()).settings;
  }

  async getCurrencies() {
    return (await this.snapshot()).currencies;
  }

  async getCategories(options?: { includeDeleted?: boolean }): Promise<ProviderCategory[]> {
    const categories = (await this.snapshot()).categories;
    return options?.includeDeleted ? categories : categories.filter((category) => !category.deleted);
  }

  async getTransactions(query?: ProviderTransactionQuery): Promise<ProviderTransaction[]> {
    let transactions = (await this.snapshot()).transactions;
    const fromDate = query?.fromDate;
    const toDate = query?.toDate;
    if (fromDate) {
      transactions = transactions.filter((transaction) => transaction.date >= fromDate);
    }
    if (toDate) {
      transactions = transactions.filter((transaction) => transaction.date <= toDate);
    }
    if (query?.categoryIds?.length) {
      transactions = transactions.filter(
        (transaction) =>
          (transaction.sourceId && query.categoryIds?.includes(transaction.sourceId)) ||
          (transaction.destinationId && query.categoryIds?.includes(transaction.destinationId)),
      );
    }
    const offset = query?.offset ?? 0;
    return transactions.slice(offset, query?.limit ? offset + query.limit : undefined);
  }

  async getStatPoints(monthKeys?: string[]) {
    const points = (await this.snapshot()).statPoints;
    if (!monthKeys?.length) {
      return points;
    }
    return points.filter((point) => point.date && monthKeys.includes(point.date.slice(0, 10)));
  }

  async createTransaction(input: ProviderTransactionInput): Promise<ProviderTransaction> {
    const snapshot = await this.snapshot();
    const transaction: ProviderTransaction = { ...input, id: `tx-${randomUUID()}` };
    await this.save({ ...snapshot, transactions: [...snapshot.transactions, transaction] });
    return transaction;
  }

  async updateTransaction(id: string, patch: Partial<ProviderTransactionInput>): Promise<ProviderTransaction> {
    const snapshot = await this.snapshot();
    const existing = snapshot.transactions.find((transaction) => transaction.id === id);
    if (!existing) {
      throw new Error(`Unknown transaction: ${id}`);
    }
    const updated = { ...existing, ...patch, id };
    await this.save({
      ...snapshot,
      transactions: snapshot.transactions.map((transaction) => (transaction.id === id ? updated : transaction)),
    });
    return updated;
  }

  async deleteTransaction(id: string): Promise<void> {
    const snapshot = await this.snapshot();
    await this.save({
      ...snapshot,
      transactions: snapshot.transactions.filter((transaction) => transaction.id !== id),
    });
  }

  async upsertCategory(input: ProviderCategoryInput & { id?: string }): Promise<ProviderCategory> {
    const snapshot = await this.snapshot();
    const category: ProviderCategory = { ...input, id: input.id ?? `cat-${randomUUID()}` };
    const exists = snapshot.categories.some((item) => item.id === category.id);
    await this.save({
      ...snapshot,
      categories: exists
        ? snapshot.categories.map((item) => (item.id === category.id ? category : item))
        : [...snapshot.categories, category],
    });
    return category;
  }

  async updateCategoryOrder(updates: Array<{ id: string; order: number }>): Promise<ProviderCategory[]> {
    const snapshot = await this.snapshot();
    const orders = new Map(updates.map((update) => [update.id, update.order]));
    const categories = snapshot.categories.map((category) =>
      orders.has(category.id) ? { ...category, order: orders.get(category.id) } : category,
    );
    await this.save({ ...snapshot, categories });
    return categories;
  }

  async renameTag(from: string, to: string): Promise<{ updated: number }> {
    const snapshot = await this.snapshot();
    let updated = 0;
    const transactions = snapshot.transactions.map((transaction) => {
      if (!transaction.tags?.includes(from)) {
        return transaction;
      }
      updated += 1;
      return { ...transaction, tags: transaction.tags.map((tag) => (tag === from ? to : tag)) };
    });
    if (updated > 0) {
      await this.save({ ...snapshot, transactions });
    }
    return { updated };
  }

  async updateSettings(patch: Partial<ProviderSettings>): Promise<ProviderSettings> {
    const snapshot = await this.snapshot();
    const settings = { ...snapshot.settings, ...patch };
    await this.save({ ...snapshot, settings });
    return settings;
  }

  async sync(_options?: ProviderSyncOptions): Promise<ProviderSyncResult> {
    const snapshot = await this.snapshot();
    await this.save(snapshot);
    return {
      success: true,
      changed: false,
      version: snapshot.sync.version + 1,
      records: { categories: snapshot.categories.length, transactions: snapshot.transactions.length },
    };
  }

  async reset(): Promise<ProviderSnapshot> {
    await this.store.clear();
    const fresh = generateSeedSnapshot(this.seed ?? createRandomSeed(), this.id);
    await this.store.write(fresh);
    return fresh;
  }
}
