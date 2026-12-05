import "server-only";

import type {
  ProviderCategory,
  ProviderCategoryType,
  ProviderSnapshot,
  ProviderStatCategory,
  ProviderStatPoint,
  ProviderTransaction,
} from "@/lib/schemas/provider";

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRandomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

const CURRENCIES = [
  { id: "currency-pln", name: "PLN", symbol: "zł", rate: 1 },
  { id: "currency-eur", name: "EUR", symbol: "€", rate: 0.23 },
  { id: "currency-usd", name: "USD", symbol: "$", rate: 0.25 },
];

const EXPENSES = [
  { id: "cat-expense-groceries", name: "Groceries", limit: 2400 },
  { id: "cat-expense-housing", name: "Housing", limit: 3200 },
  { id: "cat-expense-transport", name: "Transport", limit: 700 },
  { id: "cat-expense-health", name: "Health", limit: 500 },
  { id: "cat-expense-leisure", name: "Leisure", limit: 600 },
  { id: "cat-expense-education", name: "Education", limit: 400 },
];

function category(
  id: string,
  name: string,
  type: ProviderCategoryType,
  order: number,
  extra: Partial<ProviderCategory> = {},
): ProviderCategory {
  return { id, name, type, order, ...extra };
}

/** Generates a complete, provider-neutral demo snapshot from a seed. */
export function generateSeedSnapshot(seed: number, providerId: string): ProviderSnapshot {
  const random = mulberry32(seed);
  const now = new Date();
  const categories: ProviderCategory[] = [
    category("cat-income-salary", "Salary", "income", 0, { currencyId: "currency-pln" }),
    category("cat-income-sidegig", "Side Gig", "income", 1, { currencyId: "currency-pln" }),
    category("cat-account-main", "Main Account", "account", 0, {
      currencyId: "currency-pln",
      amount: 15000,
      currentAmount: 15000,
    }),
    category("cat-account-savings", "Savings", "account", 1, {
      currencyId: "currency-eur",
      amount: 5000,
      currentAmount: 5000,
    }),
    category("cat-account-debt", "Friend Loan", "debt", 2, {
      currencyId: "currency-pln",
      amount: -2500,
      currentAmount: -2500,
    }),
    category("cat-goal-reserve", "Reserve Fund", "goal", 0, { currencyId: "currency-pln", limitAmount: 20000 }),
    ...EXPENSES.map((expense, index) =>
      category(expense.id, expense.name, "expense", index, {
        currencyId: "currency-pln",
        limitAmount: expense.limit,
      }),
    ),
  ];

  const transactions: ProviderTransaction[] = [];
  const statPoints: ProviderStatPoint[] = [];
  const monthKeys: string[] = [];

  for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo -= 1) {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
    const monthKey = monthStart.toISOString().slice(0, 10);
    monthKeys.push(monthKey);
    const expenseTotals = new Map(EXPENSES.map((expense) => [expense.id, 0]));

    transactions.push({
      id: `tx-${monthKey}-income`,
      date: new Date(monthStart.getTime() + 2 * 86400000).toISOString(),
      sourceId: "cat-income-salary",
      destinationId: "cat-account-main",
      sourceName: "Salary",
      destinationName: "Main Account",
      amount: Math.round((8200 + random() * 1800) * 100) / 100,
      currencyId: "currency-pln",
      tags: ["#income"],
    });

    EXPENSES.forEach((expense, expenseIndex) => {
      const count = 1 + Math.floor(random() * 3);
      for (let index = 0; index < count; index += 1) {
        const amount = Math.round((60 + random() * (expense.limit / 3)) * 100) / 100;
        const day = 3 + Math.floor(random() * 24);
        expenseTotals.set(expense.id, (expenseTotals.get(expense.id) ?? 0) + amount);
        transactions.push({
          id: `tx-${monthKey}-${expenseIndex}-${index}`,
          date: new Date(monthStart.getTime() + day * 86400000).toISOString(),
          sourceId: "cat-account-main",
          destinationId: expense.id,
          sourceName: "Main Account",
          destinationName: expense.name,
          amount,
          currencyId: "currency-pln",
          comment: `${expense.name} expense`,
          tags: [`#${expense.name.toLowerCase().replace(/\s+/g, "-")}`],
        });
      }
    });

    const statCategories: ProviderStatCategory[] = EXPENSES.map((expense) => ({
      id: expense.id,
      name: expense.name,
      amount: Math.round((expenseTotals.get(expense.id) ?? 0) * 100) / 100,
      value: Math.round((expenseTotals.get(expense.id) ?? 0) * 100) / 100,
      limitAmount: expense.limit,
    }));
    statPoints.push({ id: `stat-${monthKey}`, date: monthKey, categories: statCategories });
  }

  return {
    settings: {
      defaultCurrencyId: "currency-pln",
      language: "en",
      userId: `demo-user-${seed.toString(16)}`,
      periodStartsAt: `${monthKeys[0]}T00:00:00.000Z`,
    },
    currencies: CURRENCIES,
    categories,
    transactions,
    statPoints,
    sync: {
      providerId,
      version: 1,
      status: "idle",
      lastSyncedAt: now.toISOString(),
      lastError: null,
    },
  };
}
