import "server-only";

import {
  type AddTagExclusionDto,
  type DismissUntaggedCandidateDto,
  matchEpisodeDecision,
  normalizeTravelTag,
  type TravelConfig,
  type TravelEpisodeDecision,
  type TravelEpisodeDecisionStatus,
  type TravelTagExclusion,
  type TravelTagExclusionCategory,
  type UpsertEpisodeDecisionDto,
} from "@/lib/schemas/travel-config";
import { resolveSupabaseCredentials } from "@/server/supabase/config";

export const DEFAULT_STRUCTURAL_TAG_EXCLUSIONS: readonly TravelTagExclusion[] = [
  { tag: "subscription", category: "structural", isBuiltIn: true },
  { tag: "subscriptions", category: "structural", isBuiltIn: true },
  { tag: "sub", category: "structural", isBuiltIn: true },
  { tag: "tax", category: "structural", isBuiltIn: true },
  { tag: "taxes", category: "structural", isBuiltIn: true },
  { tag: "zus", category: "structural", isBuiltIn: true },
  { tag: "vat-7", category: "structural", isBuiltIn: true },
  { tag: "vat", category: "structural", isBuiltIn: true },
  { tag: "ppe", category: "structural", isBuiltIn: true },
  { tag: "salary", category: "structural", isBuiltIn: true },
  { tag: "transfer", category: "structural", isBuiltIn: true },
  { tag: "cash", category: "structural", isBuiltIn: true },
  { tag: "refund", category: "structural", isBuiltIn: true },
  { tag: "wc", category: "structural", isBuiltIn: true },
];

export const DEFAULT_LEGACY_MERCHANT_TAG_EXCLUSIONS: readonly TravelTagExclusion[] = [
  { tag: "wolt", category: "merchant", isBuiltIn: false },
  { tag: "myheritage", category: "merchant", isBuiltIn: false },
  { tag: "youtube", category: "merchant", isBuiltIn: false },
  { tag: "storytel", category: "merchant", isBuiltIn: false },
  { tag: "evernote", category: "merchant", isBuiltIn: false },
  { tag: "googledrive", category: "merchant", isBuiltIn: false },
  { tag: "polytopia", category: "merchant", isBuiltIn: false },
  { tag: "nizhelskyi", category: "merchant", isBuiltIn: false },
  { tag: "jetbrains", category: "merchant", isBuiltIn: false },
  { tag: "google", category: "merchant", isBuiltIn: false },
  { tag: "netflix", category: "merchant", isBuiltIn: false },
  { tag: "spotify", category: "merchant", isBuiltIn: false },
  { tag: "apple", category: "merchant", isBuiltIn: false },
  { tag: "icloud", category: "merchant", isBuiltIn: false },
];

export const DEFAULT_TAG_EXCLUSIONS: TravelTagExclusion[] = [
  ...DEFAULT_STRUCTURAL_TAG_EXCLUSIONS,
  ...DEFAULT_LEGACY_MERCHANT_TAG_EXCLUSIONS,
];

export interface TravelTagExclusionRow {
  tag: string;
  category: TravelTagExclusionCategory;
  is_built_in: boolean;
  created_at?: string;
}

export interface TravelEpisodeDecisionRow {
  id: string;
  destination_tag: string;
  status: TravelEpisodeDecisionStatus;
  start_date: string;
  end_date: string;
  display_name: string | null;
  dismissed_candidate_tx_ids: string[];
  created_at?: string;
  updated_at?: string;
}

export function tagExclusionRowToDomain(row: TravelTagExclusionRow): TravelTagExclusion {
  return {
    tag: normalizeTravelTag(row.tag),
    category: row.category ?? "manual",
    isBuiltIn: Boolean(row.is_built_in),
    createdAt: row.created_at,
  };
}

export function domainToTagExclusionRow(exclusion: TravelTagExclusion): TravelTagExclusionRow {
  return {
    tag: normalizeTravelTag(exclusion.tag),
    category: exclusion.category,
    is_built_in: Boolean(exclusion.isBuiltIn),
    ...(exclusion.createdAt ? { created_at: exclusion.createdAt } : {}),
  };
}

export function episodeDecisionRowToDomain(row: TravelEpisodeDecisionRow): TravelEpisodeDecision {
  return {
    id: row.id,
    destinationTag: normalizeTravelTag(row.destination_tag),
    status: row.status,
    startDate: String(row.start_date).slice(0, 10),
    endDate: String(row.end_date).slice(0, 10),
    displayName: row.display_name ?? null,
    dismissedCandidateTxIds: Array.isArray(row.dismissed_candidate_tx_ids) ? row.dismissed_candidate_tx_ids : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface TravelConfigStore {
  loadConfig(): Promise<TravelConfig>;
  seedIfEmpty(exclusions?: TravelTagExclusion[]): Promise<TravelConfig>;
  upsertEpisodeDecision(input: UpsertEpisodeDecisionDto): Promise<TravelEpisodeDecision>;
  deleteEpisodeDecision(id: string): Promise<boolean>;
  dismissUntaggedCandidate(input: DismissUntaggedCandidateDto): Promise<TravelEpisodeDecision>;
  addTagExclusion(input: AddTagExclusionDto): Promise<TravelTagExclusion>;
  removeTagExclusion(tag: string): Promise<boolean>;
  renameTag(fromTag: string, toTag: string): Promise<{ cascadedDecisions: number; cascadedExclusions: number }>;
}

function sortExclusions(exclusions: TravelTagExclusion[]): TravelTagExclusion[] {
  return [...exclusions].sort((a, b) => {
    if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
    return a.tag.localeCompare(b.tag);
  });
}

function sortDecisions(decisions: TravelEpisodeDecision[]): TravelEpisodeDecision[] {
  return [...decisions].sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export class InMemoryTravelConfigStore implements TravelConfigStore {
  private exclusions = new Map<string, TravelTagExclusion>();
  private decisions = new Map<string, TravelEpisodeDecision>();

  constructor(initial?: Partial<TravelConfig>) {
    for (const ex of initial?.tagExclusions ?? []) {
      const norm = normalizeTravelTag(ex.tag);
      this.exclusions.set(norm, { ...structuredClone(ex), tag: norm });
    }
    for (const dec of initial?.episodeDecisions ?? []) {
      this.decisions.set(dec.id, {
        ...structuredClone(dec),
        destinationTag: normalizeTravelTag(dec.destinationTag),
      });
    }
  }

  async loadConfig(): Promise<TravelConfig> {
    return {
      tagExclusions: sortExclusions(Array.from(this.exclusions.values()).map((item) => structuredClone(item))),
      episodeDecisions: sortDecisions(Array.from(this.decisions.values()).map((item) => structuredClone(item))),
    };
  }

  async seedIfEmpty(exclusions: TravelTagExclusion[] = DEFAULT_TAG_EXCLUSIONS): Promise<TravelConfig> {
    if (this.exclusions.size === 0) {
      const now = new Date().toISOString();
      for (const ex of exclusions) {
        const norm = normalizeTravelTag(ex.tag);
        if (!norm || this.exclusions.has(norm)) continue;
        this.exclusions.set(norm, {
          tag: norm,
          category: ex.category,
          isBuiltIn: Boolean(ex.isBuiltIn),
          createdAt: ex.createdAt ?? now,
        });
      }
    }
    return this.loadConfig();
  }

  async upsertEpisodeDecision(input: UpsertEpisodeDecisionDto): Promise<TravelEpisodeDecision> {
    const normTag = normalizeTravelTag(input.destinationTag);
    const now = new Date().toISOString();

    const existing =
      (input.id ? this.decisions.get(input.id) : undefined) ??
      matchEpisodeDecision(Array.from(this.decisions.values()), normTag, input.startDate, input.endDate, 14);

    if (existing) {
      const updated: TravelEpisodeDecision = {
        ...existing,
        destinationTag: normTag,
        status: input.status,
        startDate: input.startDate,
        endDate: input.endDate,
        displayName: input.displayName !== undefined ? input.displayName : existing.displayName,
        updatedAt: now,
      };
      this.decisions.set(updated.id, structuredClone(updated));
      return structuredClone(updated);
    }

    const created: TravelEpisodeDecision = {
      id: input.id ?? crypto.randomUUID(),
      destinationTag: normTag,
      status: input.status,
      startDate: input.startDate,
      endDate: input.endDate,
      displayName: input.displayName ?? null,
      dismissedCandidateTxIds: [],
      createdAt: now,
      updatedAt: now,
    };
    this.decisions.set(created.id, structuredClone(created));
    return structuredClone(created);
  }

  async deleteEpisodeDecision(id: string): Promise<boolean> {
    return this.decisions.delete(id);
  }

  async dismissUntaggedCandidate(input: DismissUntaggedCandidateDto): Promise<TravelEpisodeDecision> {
    const normTag = normalizeTravelTag(input.destinationTag);
    const now = new Date().toISOString();

    const existing =
      (input.decisionId ? this.decisions.get(input.decisionId) : undefined) ??
      matchEpisodeDecision(Array.from(this.decisions.values()), normTag, input.startDate, input.endDate, 14);

    if (existing) {
      const dismissedSet = new Set(existing.dismissedCandidateTxIds);
      dismissedSet.add(input.txId);
      const updated: TravelEpisodeDecision = {
        ...existing,
        dismissedCandidateTxIds: Array.from(dismissedSet),
        updatedAt: now,
      };
      this.decisions.set(updated.id, structuredClone(updated));
      return structuredClone(updated);
    }

    const created: TravelEpisodeDecision = {
      id: crypto.randomUUID(),
      destinationTag: normTag,
      status: "confirmed",
      startDate: input.startDate,
      endDate: input.endDate,
      displayName: input.displayName ?? null,
      dismissedCandidateTxIds: [input.txId],
      createdAt: now,
      updatedAt: now,
    };
    this.decisions.set(created.id, structuredClone(created));
    return structuredClone(created);
  }

  async addTagExclusion(input: AddTagExclusionDto): Promise<TravelTagExclusion> {
    const norm = normalizeTravelTag(input.tag);
    const existing = this.exclusions.get(norm);
    if (existing) {
      return structuredClone(existing);
    }

    const created: TravelTagExclusion = {
      tag: norm,
      category: input.category ?? "manual",
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
    };
    this.exclusions.set(norm, structuredClone(created));
    return structuredClone(created);
  }

  async removeTagExclusion(tag: string): Promise<boolean> {
    const norm = normalizeTravelTag(tag);
    return this.exclusions.delete(norm);
  }

  async renameTag(fromTag: string, toTag: string): Promise<{ cascadedDecisions: number; cascadedExclusions: number }> {
    const normFrom = normalizeTravelTag(fromTag);
    const normTo = normalizeTravelTag(toTag);
    if (!normFrom || !normTo || normFrom === normTo) {
      return { cascadedDecisions: 0, cascadedExclusions: 0 };
    }

    const now = new Date().toISOString();
    let cascadedDecisions = 0;

    for (const [id, decision] of this.decisions.entries()) {
      if (normalizeTravelTag(decision.destinationTag) === normFrom) {
        this.decisions.set(id, {
          ...decision,
          destinationTag: normTo,
          updatedAt: now,
        });
        cascadedDecisions += 1;
      }
    }

    let cascadedExclusions = 0;
    const fromExclusion = this.exclusions.get(normFrom);
    if (fromExclusion) {
      this.exclusions.delete(normFrom);
      if (!this.exclusions.has(normTo)) {
        this.exclusions.set(normTo, {
          ...structuredClone(fromExclusion),
          tag: normTo,
        });
      }
      cascadedExclusions = 1;
    }

    return { cascadedDecisions, cascadedExclusions };
  }
}

export class SupabaseRestTravelConfigStore implements TravelConfigStore {
  private url: string;
  private key: string;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.url = supabaseUrl.replace(/\/+$/, "");
    this.key = serviceRoleKey;
  }

  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1${path}`, {
      ...options,
      headers: {
        apikey: this.key,
        ...(!this.key.startsWith("sb_") ? { Authorization: `Bearer ${this.key}` } : {}),
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Supabase REST error (${res.status} ${res.statusText}): ${text}`);
    }

    const text = await res.text();
    if (!text || text.trim().length === 0) {
      return null as T;
    }
    return JSON.parse(text) as T;
  }

  async loadConfig(): Promise<TravelConfig> {
    const [exclusionRows, decisionRows] = await Promise.all([
      this.request<TravelTagExclusionRow[]>("/travel_tag_exclusions?select=*&order=is_built_in.desc,tag.asc"),
      this.request<TravelEpisodeDecisionRow[]>(
        "/travel_episode_decisions?select=*&order=start_date.desc,created_at.desc",
      ),
    ]);

    return {
      tagExclusions: Array.isArray(exclusionRows) ? exclusionRows.map(tagExclusionRowToDomain) : [],
      episodeDecisions: Array.isArray(decisionRows) ? decisionRows.map(episodeDecisionRowToDomain) : [],
    };
  }

  async seedIfEmpty(exclusions: TravelTagExclusion[] = DEFAULT_TAG_EXCLUSIONS): Promise<TravelConfig> {
    const current = await this.loadConfig();
    if (current.tagExclusions.length > 0 || exclusions.length === 0) {
      return current;
    }

    const rows = exclusions.map(domainToTagExclusionRow);
    await this.request<TravelTagExclusionRow[]>("/travel_tag_exclusions", {
      method: "POST",
      headers: {
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify(rows),
    });

    return this.loadConfig();
  }

  private async loadDecisionsForTag(normTag: string): Promise<TravelEpisodeDecision[]> {
    const rows = await this.request<TravelEpisodeDecisionRow[]>(
      `/travel_episode_decisions?destination_tag=eq.${encodeURIComponent(normTag)}&select=*`,
    );
    return Array.isArray(rows) ? rows.map(episodeDecisionRowToDomain) : [];
  }

  async upsertEpisodeDecision(input: UpsertEpisodeDecisionDto): Promise<TravelEpisodeDecision> {
    const normTag = normalizeTravelTag(input.destinationTag);
    const now = new Date().toISOString();

    let existing: TravelEpisodeDecision | undefined;
    if (input.id) {
      const rows = await this.request<TravelEpisodeDecisionRow[]>(
        `/travel_episode_decisions?id=eq.${encodeURIComponent(input.id)}&select=*`,
      );
      existing = rows?.[0] ? episodeDecisionRowToDomain(rows[0]) : undefined;
    } else {
      const tagDecisions = await this.loadDecisionsForTag(normTag);
      existing = matchEpisodeDecision(tagDecisions, normTag, input.startDate, input.endDate, 14);
    }

    if (existing) {
      const updatedRows = await this.request<TravelEpisodeDecisionRow[]>(
        `/travel_episode_decisions?id=eq.${encodeURIComponent(existing.id)}`,
        {
          method: "PATCH",
          headers: {
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            destination_tag: normTag,
            status: input.status,
            start_date: input.startDate,
            end_date: input.endDate,
            display_name: input.displayName !== undefined ? input.displayName : (existing.displayName ?? null),
            updated_at: now,
          }),
        },
      );
      const saved = updatedRows?.[0];
      if (!saved) {
        throw new Error(`Failed to update travel episode decision: ${existing.id}`);
      }
      return episodeDecisionRowToDomain(saved);
    }

    const insertedRows = await this.request<TravelEpisodeDecisionRow[]>("/travel_episode_decisions", {
      method: "POST",
      headers: {
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        ...(input.id ? { id: input.id } : {}),
        destination_tag: normTag,
        status: input.status,
        start_date: input.startDate,
        end_date: input.endDate,
        display_name: input.displayName ?? null,
        dismissed_candidate_tx_ids: [],
        created_at: now,
        updated_at: now,
      }),
    });
    const saved = insertedRows?.[0];
    if (!saved) {
      throw new Error(`Failed to insert travel episode decision for #${normTag}`);
    }
    return episodeDecisionRowToDomain(saved);
  }

  async deleteEpisodeDecision(id: string): Promise<boolean> {
    const deleted = await this.request<TravelEpisodeDecisionRow[]>(
      `/travel_episode_decisions?id=eq.${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: {
          Prefer: "return=representation",
        },
      },
    );
    return Array.isArray(deleted) && deleted.length > 0;
  }

  async dismissUntaggedCandidate(input: DismissUntaggedCandidateDto): Promise<TravelEpisodeDecision> {
    const normTag = normalizeTravelTag(input.destinationTag);
    const now = new Date().toISOString();

    let existing: TravelEpisodeDecision | undefined;
    if (input.decisionId) {
      const rows = await this.request<TravelEpisodeDecisionRow[]>(
        `/travel_episode_decisions?id=eq.${encodeURIComponent(input.decisionId)}&select=*`,
      );
      existing = rows?.[0] ? episodeDecisionRowToDomain(rows[0]) : undefined;
    } else {
      const tagDecisions = await this.loadDecisionsForTag(normTag);
      existing = matchEpisodeDecision(tagDecisions, normTag, input.startDate, input.endDate, 14);
    }

    if (existing) {
      const dismissedSet = new Set(existing.dismissedCandidateTxIds);
      dismissedSet.add(input.txId);

      const updatedRows = await this.request<TravelEpisodeDecisionRow[]>(
        `/travel_episode_decisions?id=eq.${encodeURIComponent(existing.id)}`,
        {
          method: "PATCH",
          headers: {
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            dismissed_candidate_tx_ids: Array.from(dismissedSet),
            updated_at: now,
          }),
        },
      );
      const saved = updatedRows?.[0];
      if (!saved) {
        throw new Error(`Failed to dismiss candidate for decision: ${existing.id}`);
      }
      return episodeDecisionRowToDomain(saved);
    }

    const insertedRows = await this.request<TravelEpisodeDecisionRow[]>("/travel_episode_decisions", {
      method: "POST",
      headers: {
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        destination_tag: normTag,
        status: "confirmed",
        start_date: input.startDate,
        end_date: input.endDate,
        display_name: input.displayName ?? null,
        dismissed_candidate_tx_ids: [input.txId],
        created_at: now,
        updated_at: now,
      }),
    });
    const saved = insertedRows?.[0];
    if (!saved) {
      throw new Error(`Failed to create decision when dismissing candidate for #${normTag}`);
    }
    return episodeDecisionRowToDomain(saved);
  }

  async addTagExclusion(input: AddTagExclusionDto): Promise<TravelTagExclusion> {
    const norm = normalizeTravelTag(input.tag);
    const rows = await this.request<TravelTagExclusionRow[]>("/travel_tag_exclusions", {
      method: "POST",
      headers: {
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify({
        tag: norm,
        category: input.category ?? "manual",
        is_built_in: false,
        created_at: new Date().toISOString(),
      }),
    });

    if (rows?.[0]) {
      return tagExclusionRowToDomain(rows[0]);
    }

    const existingRows = await this.request<TravelTagExclusionRow[]>(
      `/travel_tag_exclusions?tag=eq.${encodeURIComponent(norm)}&select=*`,
    );
    const existing = existingRows?.[0];
    if (!existing) {
      throw new Error(`Failed to add tag exclusion: ${norm}`);
    }
    return tagExclusionRowToDomain(existing);
  }

  async removeTagExclusion(tag: string): Promise<boolean> {
    const norm = normalizeTravelTag(tag);
    const deleted = await this.request<TravelTagExclusionRow[]>(
      `/travel_tag_exclusions?tag=eq.${encodeURIComponent(norm)}`,
      {
        method: "DELETE",
        headers: {
          Prefer: "return=representation",
        },
      },
    );
    return Array.isArray(deleted) && deleted.length > 0;
  }

  async renameTag(fromTag: string, toTag: string): Promise<{ cascadedDecisions: number; cascadedExclusions: number }> {
    const normFrom = normalizeTravelTag(fromTag);
    const normTo = normalizeTravelTag(toTag);
    if (!normFrom || !normTo || normFrom === normTo) {
      return { cascadedDecisions: 0, cascadedExclusions: 0 };
    }

    const now = new Date().toISOString();
    const updatedDecisions = await this.request<TravelEpisodeDecisionRow[]>(
      `/travel_episode_decisions?destination_tag=eq.${encodeURIComponent(normFrom)}`,
      {
        method: "PATCH",
        headers: {
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          destination_tag: normTo,
          updated_at: now,
        }),
      },
    );
    const cascadedDecisions = Array.isArray(updatedDecisions) ? updatedDecisions.length : 0;

    let cascadedExclusions = 0;
    const existingExclusions = await this.request<TravelTagExclusionRow[]>(
      `/travel_tag_exclusions?tag=eq.${encodeURIComponent(normFrom)}&select=*`,
    );
    const existingExclusion = existingExclusions?.[0];
    if (existingExclusion) {
      await this.request<TravelTagExclusionRow[]>("/travel_tag_exclusions", {
        method: "POST",
        headers: {
          Prefer: "resolution=ignore-duplicates",
        },
        body: JSON.stringify({
          tag: normTo,
          category: existingExclusion.category ?? "manual",
          is_built_in: Boolean(existingExclusion.is_built_in),
          created_at: existingExclusion.created_at ?? now,
        }),
      });
      await this.request<TravelTagExclusionRow[]>(`/travel_tag_exclusions?tag=eq.${encodeURIComponent(normFrom)}`, {
        method: "DELETE",
      });
      cascadedExclusions = 1;
    }

    return { cascadedDecisions, cascadedExclusions };
  }
}

let activeTravelConfigStore: TravelConfigStore | null = null;
let activeTravelConfigStoreKey: string | null = null;

export function getTravelConfigStore(): TravelConfigStore {
  const creds = resolveSupabaseCredentials();
  const currentKey = creds ? `remote:${creds.url}` : "in-memory";

  if (activeTravelConfigStore && (activeTravelConfigStoreKey === currentKey || activeTravelConfigStoreKey === "test")) {
    return activeTravelConfigStore;
  }

  if (creds) {
    activeTravelConfigStore = new SupabaseRestTravelConfigStore(creds.url, creds.key);
  } else {
    activeTravelConfigStore = new InMemoryTravelConfigStore();
  }

  activeTravelConfigStoreKey = currentKey;
  return activeTravelConfigStore;
}

export function setTestTravelConfigStore(store: TravelConfigStore | null): void {
  activeTravelConfigStore = store;
  activeTravelConfigStoreKey = store ? "test" : null;
}
