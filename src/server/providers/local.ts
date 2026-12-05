import "server-only";

import type { ProviderSnapshot } from "@/lib/schemas/provider";
import { SeedBackedProvider } from "@/server/providers/seed";
import { LocalFileProviderStore } from "@/server/providers/store";
import type { ProviderStore } from "@/server/providers/types";

/**
 * Default provider for a persisted deployment. A Supabase-backed store can be
 * supplied later without changing any consumer: the port stays identical.
 */
export class LocalDbProvider extends SeedBackedProvider {
  constructor(store?: ProviderStore) {
    super({ id: "local", autoSeed: false, store: store ?? new LocalFileProviderStore("local") });
  }

  async importSnapshot(snapshot: ProviderSnapshot): Promise<void> {
    await this.writeSnapshot(snapshot);
  }

  async reset(): Promise<ProviderSnapshot> {
    await this.store.clear();
    return this.getSnapshot();
  }
}
