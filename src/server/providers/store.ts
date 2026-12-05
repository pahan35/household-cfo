import "server-only";

import { emptyProviderSnapshot, type ProviderSnapshot, providerSnapshotSchema } from "@/lib/schemas/provider";
import type { ProviderStore } from "@/server/providers/types";

import fs from "node:fs";
import path from "node:path";

interface StoredSnapshot {
  snapshot: ProviderSnapshot;
}

export class InMemoryProviderStore implements ProviderStore {
  private snapshot: ProviderSnapshot;

  constructor(providerId: string) {
    this.snapshot = emptyProviderSnapshot(providerId);
  }

  async read(): Promise<ProviderSnapshot> {
    return structuredClone(this.snapshot);
  }

  async write(snapshot: ProviderSnapshot): Promise<void> {
    this.snapshot = structuredClone(snapshot);
  }

  async clear(): Promise<void> {
    this.snapshot = emptyProviderSnapshot(this.snapshot.sync.providerId);
  }
}

export class LocalFileProviderStore implements ProviderStore {
  private readonly filePath: string;

  constructor(providerId: string, filePath?: string) {
    this.filePath =
      filePath ??
      path.join(process.cwd(), ".cache", providerId === "seed" ? "provider-seed-store.json" : "provider-store.json");
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
  }

  private empty(): ProviderSnapshot {
    const providerId = path.basename(this.filePath).startsWith("provider-seed") ? "seed" : "local";
    return emptyProviderSnapshot(providerId);
  }

  async read(): Promise<ProviderSnapshot> {
    if (!fs.existsSync(this.filePath)) {
      return this.empty();
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, "utf-8")) as StoredSnapshot;
      return providerSnapshotSchema.parse(raw.snapshot);
    } catch {
      return this.empty();
    }
  }

  async write(snapshot: ProviderSnapshot): Promise<void> {
    const payload: StoredSnapshot = { snapshot };
    fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), "utf-8");
  }

  async clear(): Promise<void> {
    if (fs.existsSync(this.filePath)) {
      fs.rmSync(this.filePath);
    }
  }
}
