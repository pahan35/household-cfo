import "server-only";

import { isRedirectError } from "./credentials";
import { createHash } from "node:crypto";

export const PROXY_CACHE_TTL_MS = 5 * 60 * 60 * 1000; // 5 hours
export const MAX_CACHE_ENTRIES = 100;
export const UPSTREAM_COOLDOWN_MS = 30 * 1000; // 30 seconds

export type CachedProxyResponse = {
  status: number;
  headers: [string, string][];
  body: Uint8Array;
  expiresAt: number;
};

type ProxyCacheState = {
  entries: Map<string, CachedProxyResponse>;
  inflight: Map<string, Promise<CachedProxyResponse>>;
  cooldownUntil?: number;
};

const globalState = globalThis as unknown as { __externalProviderProxyCache?: ProxyCacheState };
globalState.__externalProviderProxyCache ??= {
  entries: new Map(),
  inflight: new Map(),
};
const proxyCacheState: ProxyCacheState = globalState.__externalProviderProxyCache;

export function buildProxyCacheKey(
  method: string,
  pathname: string,
  search: string,
  body?: ArrayBuffer | Uint8Array | null,
): string {
  let normalizedSearch = search;
  if (search.length > 0) {
    const rawSearch = search.startsWith("?") ? search.slice(1) : search;
    const params = new URLSearchParams(rawSearch);
    if (pathname === "/stat/ping") {
      params.delete("ts");
    }
    const entries = [...params.entries()].sort(([aKey, aVal], [bKey, bVal]) => {
      const cmp = aKey.localeCompare(bKey);
      return cmp !== 0 ? cmp : aVal.localeCompare(bVal);
    });
    const sorted = new URLSearchParams(entries);
    const sortedStr = sorted.toString();
    normalizedSearch = sortedStr.length > 0 ? `?${sortedStr}` : "";
  }

  let bodyHash = "";
  if (body !== undefined && body !== null && body.byteLength > 0) {
    const view = body instanceof Uint8Array ? body : new Uint8Array(body);
    bodyHash = `:${createHash("sha256").update(view).digest("hex")}`;
  }

  return `${method.toUpperCase()}:${pathname}:${normalizedSearch}${bodyHash}`;
}

export function getProxyCachedResponse(
  key: string,
  options?: { allowStale?: boolean },
): CachedProxyResponse | undefined {
  const entry = proxyCacheState.entries.get(key);
  if (!entry) {
    return undefined;
  }
  if (Date.now() > entry.expiresAt) {
    return options?.allowStale ? entry : undefined;
  }
  return entry;
}

export function setProxyCachedResponse(
  key: string,
  response: Omit<CachedProxyResponse, "expiresAt">,
  ttlMs: number = PROXY_CACHE_TTL_MS,
): CachedProxyResponse {
  const expiresAt = Date.now() + ttlMs;
  const entry: CachedProxyResponse = { ...response, expiresAt };

  if (proxyCacheState.entries.has(key)) {
    proxyCacheState.entries.delete(key);
  } else if (proxyCacheState.entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = proxyCacheState.entries.keys().next().value;
    if (oldestKey !== undefined) {
      proxyCacheState.entries.delete(oldestKey);
    }
  }

  proxyCacheState.entries.set(key, entry);
  return entry;
}

export async function fetchWithProxyCache(
  key: string,
  fetcher: () => Promise<CachedProxyResponse>,
  options?: { bypassCache?: boolean; ttlMs?: number },
): Promise<CachedProxyResponse> {
  const bypass = options?.bypassCache ?? false;

  if (!bypass) {
    const cached = getProxyCachedResponse(key);
    if (cached !== undefined) {
      return cached;
    }

    const inflight = proxyCacheState.inflight.get(key);
    if (inflight !== undefined) {
      return inflight;
    }
  }

  const now = Date.now();
  const cooldownUntil = proxyCacheState.cooldownUntil ?? 0;
  if (now < cooldownUntil) {
    const stale = proxyCacheState.entries.get(key);
    if (stale) {
      return stale;
    }
    const retryAfterSec = Math.max(1, Math.ceil((cooldownUntil - now) / 1000));
    const body = JSON.stringify({
      error: {
        message: "Upstream temporarily unavailable (cooldown active)",
        code: "upstream_cooldown",
      },
    });
    return {
      status: 503,
      headers: [
        ["content-type", "application/json"],
        ["retry-after", String(retryAfterSec)],
      ],
      body: new TextEncoder().encode(body),
      expiresAt: 0,
    };
  }

  const promise = (async () => {
    try {
      const res = await fetcher();
      if (res.status >= 200 && res.status < 300) {
        proxyCacheState.cooldownUntil = 0;
        setProxyCachedResponse(key, res, options?.ttlMs ?? PROXY_CACHE_TTL_MS);
      } else if (res.status === 429 || res.status >= 500) {
        proxyCacheState.cooldownUntil = Date.now() + UPSTREAM_COOLDOWN_MS;
        const stale = proxyCacheState.entries.get(key);
        if (stale) {
          return stale;
        }
      }
      return res;
    } catch (err) {
      if (isRedirectError(err)) {
        throw err;
      }
      proxyCacheState.cooldownUntil = Date.now() + UPSTREAM_COOLDOWN_MS;
      // SWR fallback: if fetch failed, serve stale cached response if available
      const stale = proxyCacheState.entries.get(key);
      if (stale) {
        return stale;
      }
      throw err;
    } finally {
      proxyCacheState.inflight.delete(key);
    }
  })();

  proxyCacheState.inflight.set(key, promise);
  return promise;
}

export function clearProxyCache(): void {
  proxyCacheState.entries.clear();
  proxyCacheState.inflight.clear();
  proxyCacheState.cooldownUntil = 0;
}

/**
 * Invalidates cached proxy responses whose pathname matches or starts with the given prefix.
 * Non-destructively marks matching entries as stale for SWR unless deleteNow is true.
 */
export function invalidateProxyCacheByPathPrefix(pathnamePrefix: string, options?: { deleteNow?: boolean }): void {
  const normalizedPrefix = pathnamePrefix.startsWith("/") ? pathnamePrefix : `/${pathnamePrefix}`;

  for (const [key, entry] of proxyCacheState.entries.entries()) {
    // Key format is METHOD:pathname:search:bodyHash
    const parts = key.split(":");
    const pathname = parts[1];
    if (
      pathname &&
      (pathname === normalizedPrefix ||
        pathname.startsWith(normalizedPrefix.endsWith("/") ? normalizedPrefix : `${normalizedPrefix}/`))
    ) {
      if (options?.deleteNow) {
        proxyCacheState.entries.delete(key);
      } else {
        entry.expiresAt = 0; // Expired, but preserved for SWR fallback
      }
    }
  }

  for (const key of proxyCacheState.inflight.keys()) {
    const parts = key.split(":");
    const pathname = parts[1];
    if (
      pathname &&
      (pathname === normalizedPrefix ||
        pathname.startsWith(normalizedPrefix.endsWith("/") ? normalizedPrefix : `${normalizedPrefix}/`))
    ) {
      proxyCacheState.inflight.delete(key);
    }
  }
}
