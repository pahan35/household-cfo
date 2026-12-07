import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { clearProxyCache, fetchWithProxyCache, setProxyCachedResponse } from "../cache";

describe("fetchWithProxyCache circuit breaker & stale fallback", () => {
  beforeEach(() => {
    clearProxyCache();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearProxyCache();
  });

  it("opens a 30s cooldown after a 5xx response and avoids calling fetcher during cooldown", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      status: 502,
      headers: [["content-type", "application/json"]],
      body: new TextEncoder().encode('{"error":"bad gateway"}'),
      expiresAt: 0,
    });

    const first = await fetchWithProxyCache("GET:/settings/get:", fetcher);
    expect(first.status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const second = await fetchWithProxyCache("GET:/Exchange/Ping:", fetcher);
    expect(second.status).toBe(503);
    expect(new TextDecoder().decode(second.body)).toContain("upstream_cooldown");
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(31_000);
    await fetchWithProxyCache("GET:/Exchange/Ping:", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("serves stale cached response when upstream returns 429/5xx or throws during cooldown", async () => {
    setProxyCachedResponse(
      "GET:/settings/get:",
      {
        status: 200,
        headers: [["content-type", "application/json"]],
        body: new TextEncoder().encode('{"ok":true}'),
      },
      1_000,
    );

    vi.advanceTimersByTime(2_000);

    const fetcher = vi.fn().mockRejectedValue(new Error("fetch failed"));
    const res = await fetchWithProxyCache("GET:/settings/get:", fetcher);
    expect(res.status).toBe(200);
    expect(new TextDecoder().decode(res.body)).toBe('{"ok":true}');
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Subsequent call during cooldown also serves stale without calling fetcher
    const resDuringCooldown = await fetchWithProxyCache("GET:/settings/get:", fetcher);
    expect(resDuringCooldown.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not trigger cooldown on redirect errors", async () => {
    const redirectErr = new TypeError("fetch failed", { cause: { code: "ERR_FR_REDIRECTION" } });
    // Match isRedirectError message check
    Object.assign(redirectErr, { message: "Unexpected redirect" });
    const fetcher = vi.fn().mockRejectedValueOnce(redirectErr).mockResolvedValueOnce({
      status: 200,
      headers: [],
      body: new Uint8Array(),
      expiresAt: 0,
    });

    await expect(fetchWithProxyCache("GET:/settings/get:", fetcher)).rejects.toThrow("Unexpected redirect");
    const next = await fetchWithProxyCache("GET:/settings/get:", fetcher);
    expect(next.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
