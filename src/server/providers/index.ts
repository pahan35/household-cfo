import "server-only";

import { getServerEnv } from "@/config/env.server";
import { LocalDbProvider } from "@/server/providers/local";
import { SeedBackedProvider } from "@/server/providers/seed";
import { InMemoryProviderStore, LocalFileProviderStore } from "@/server/providers/store";
import type { FinancialDataProvider } from "@/server/providers/types";

export type DataProviderId = "seed" | "mock" | "local";

const instances = new Map<DataProviderId, FinancialDataProvider>();
let testProvider: FinancialDataProvider | null = null;

function build(id: DataProviderId): FinancialDataProvider {
  switch (id) {
    case "seed":
      return new SeedBackedProvider({ id: "seed", store: new LocalFileProviderStore("seed") });
    case "mock":
      return new SeedBackedProvider({
        id: "mock",
        seed: 0x5eed,
        store: new InMemoryProviderStore("mock"),
      });
    case "local":
      return new LocalDbProvider();
  }
}

/** Resolves the active provider. Public builds never see a concrete upstream implementation. */
export function getProvider(): FinancialDataProvider {
  if (testProvider) {
    return testProvider;
  }
  const id = getServerEnv().DATA_PROVIDER;
  let instance = instances.get(id);
  if (!instance) {
    instance = build(id);
    instances.set(id, instance);
  }
  return instance;
}

export function setTestProvider(provider: FinancialDataProvider | null): void {
  testProvider = provider;
}

export function resetProviderCache(): void {
  instances.clear();
  testProvider = null;
}
