// @vitest-environment happy-dom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as clientModule from "../external-provider-client";
import type { ExternalProviderSnapshot } from "../external-provider-idb";
import {
  ExternalProviderSyncProvider,
  ExternalProviderSyncToolbar,
  useExternalProviderSync,
} from "../external-provider-sync-toolbar";

function ConsumerTestComponent() {
  const { syncStatus, syncVersion, hotPullMonths, autoPollIntervalMinutes } = useExternalProviderSync();
  return (
    <div>
      <div data-testid="status">{syncStatus}</div>
      <div data-testid="sync-version">{syncVersion}</div>
      <div data-testid="hot-months">{hotPullMonths}</div>
      <div data-testid="auto-poll">{autoPollIntervalMinutes}</div>
    </div>
  );
}

function buildSnapshot(overrides?: { syncVersion?: number }): ExternalProviderSnapshot {
  return {
    syncConfig: {
      id: "default",
      sync_version: overrides?.syncVersion ?? 9,
      sync_status: "idle",
      last_synced_at: "2026-11-06T12:00:00Z",
      last_warm_reconcile_at: null,
      last_full_reconcile_at: "2026-11-06T12:00:00Z",
      last_cron_run_at: null,
      last_error: null,
      watermark_tx_ticks: 0,
      hot_pull_months: 6,
      auto_poll_interval_minutes: 15,
      settings_json: {},
      currencies_json: [],
      updated_at: "2026-11-06T12:00:00Z",
    },
    settings: {},
    currencies: [],
    categories: [],
    transactions: [],
    statPoints: [],
  };
}

describe("ExternalProviderSyncProvider and ExternalProviderSyncToolbar", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.spyOn(clientModule, "hydrateClientFromIDB").mockResolvedValue(null);
    vi.spyOn(clientModule, "syncClientWithServer").mockResolvedValue({
      upToDate: true,
      syncVersion: 1,
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("throws error when useExternalProviderSync is used outside provider", () => {
    expect(() => renderToString(<ConsumerTestComponent />)).toThrow(
      "useExternalProviderSync must be used within a ExternalProviderSyncProvider",
    );
  });

  it("renders default context values in provider", () => {
    const html = renderToString(
      <ExternalProviderSyncProvider>
        <ConsumerTestComponent />
      </ExternalProviderSyncProvider>,
    );

    expect(html).toContain("idle");
    expect(html).toContain("3");
    expect(html).toContain("0");
  });

  it("renders toolbar with badge and Pull Fresh Data action", () => {
    const html = renderToString(
      <ExternalProviderSyncProvider>
        <ExternalProviderSyncToolbar />
      </ExternalProviderSyncProvider>,
    );

    expect(html).toContain("ExternalProvider Sync Engine");
    expect(html).toContain("Pull Fresh Data");
    expect(html).toContain("Synced ·");
  });

  it("awaits the shared bootstrap barrier and applies the hydrated snapshot on mount", async () => {
    const snapshot = buildSnapshot({ syncVersion: 9 });
    vi.spyOn(clientModule, "hydrateClientFromIDB").mockResolvedValue(null);
    const bootstrapSpy = vi.spyOn(clientModule, "ensureClientBootstrapped").mockResolvedValue(snapshot);
    const syncSpy = vi.spyOn(clientModule, "syncClientWithServer").mockResolvedValue({
      upToDate: true,
      syncVersion: 9,
    });

    render(
      <ExternalProviderSyncProvider>
        <ConsumerTestComponent />
      </ExternalProviderSyncProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("sync-version").textContent).toBe("9");
      expect(screen.getByTestId("hot-months").textContent).toBe("6");
      expect(screen.getByTestId("auto-poll").textContent).toBe("15");
    });

    expect(bootstrapSpy).toHaveBeenCalledTimes(1);
    // Cold browsers are hydrated inside the barrier, so the provider must not
    // issue a duplicate /api/external-provider/sync request.
    expect(syncSpy).not.toHaveBeenCalled();
  });

  it("revalidates a warm IndexedDB snapshot in the background", async () => {
    const warmSnapshot = buildSnapshot({ syncVersion: 3 });
    vi.spyOn(clientModule, "hydrateClientFromIDB").mockResolvedValue(warmSnapshot);
    vi.spyOn(clientModule, "ensureClientBootstrapped").mockResolvedValue(warmSnapshot);
    const syncSpy = vi.spyOn(clientModule, "syncClientWithServer").mockResolvedValue({
      upToDate: true,
      syncVersion: 3,
    });

    render(
      <ExternalProviderSyncProvider>
        <ConsumerTestComponent />
      </ExternalProviderSyncProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("sync-version").textContent).toBe("3");
      expect(syncSpy).toHaveBeenCalledWith({ force: false });
    });
  });
});
