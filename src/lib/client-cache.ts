"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();

function notifyKey(key: string): void {
  const subs = listeners.get(key);
  if (!subs) {
    return;
  }
  for (const fn of subs) {
    fn();
  }
}

function subscribeKey(key: string, listener: () => void): () => void {
  let subs = listeners.get(key);
  if (!subs) {
    subs = new Set();
    listeners.set(key, subs);
  }
  subs.add(listener);
  return () => {
    subs.delete(listener);
    if (subs.size === 0) {
      listeners.delete(key);
    }
  };
}

export function getCachedData<T>(key: string): T | undefined {
  const entry = store.get(key);
  return entry ? (entry.data as T) : undefined;
}

export function setCachedData<T>(key: string, data: T): void {
  store.set(key, { data, updatedAt: Date.now() });
  notifyKey(key);
}

export function invalidateAdminCache(prefix?: string): void {
  if (!prefix) {
    for (const [key, entry] of store.entries()) {
      store.set(key, { data: entry.data, updatedAt: 0 });
    }
    return;
  }
  for (const [key, entry] of store.entries()) {
    if (key.startsWith(prefix)) {
      store.set(key, { data: entry.data, updatedAt: 0 });
    }
  }
}

export function clearAdminCache(): void {
  store.clear();
  inflight.clear();
}

export async function fetchJsonCached<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Gagal memuat data.");
  }
  return payload;
}

export async function primeAdminCache<T>(
  key: string,
  url: string,
  staleMs = 25_000
): Promise<T | null> {
  const existing = store.get(key);
  if (existing && Date.now() - existing.updatedAt < staleMs) {
    return existing.data as T;
  }
  const running = inflight.get(key);
  if (running) {
    try {
      return (await running) as T;
    } catch {
      return null;
    }
  }
  const promise = fetchJsonCached<T>(url)
    .then((data) => {
      store.set(key, { data, updatedAt: Date.now() });
      notifyKey(key);
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  try {
    return await promise;
  } catch {
    return null;
  }
}

export function useCachedQuery<T>(
  key: string | null,
  url: string | null,
  options?: { staleMs?: number }
): {
  data: T | undefined;
  error: string | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
  mutate: (next: T) => void;
} {
  const staleMs = options?.staleMs ?? 20_000;
  const [, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!key) {
      return;
    }
    return subscribeKey(key, () => {
      if (mountedRef.current) {
        setTick((t) => t + 1);
      }
    });
  }, [key]);

  const runFetch = useCallback(
    async (force: boolean) => {
      if (!key || !url) {
        return;
      }
      const existing = store.get(key);
      if (!force && existing && Date.now() - existing.updatedAt < staleMs) {
        return;
      }
      const running = inflight.get(key);
      if (running) {
        try {
          await running;
        } catch (err) {
          if (mountedRef.current && !store.has(key)) {
            setError(
              err instanceof Error ? err.message : "Gagal memuat data."
            );
          }
        }
        return;
      }
      const promise = fetchJsonCached<T>(url)
        .then((result) => {
          store.set(key, { data: result, updatedAt: Date.now() });
          if (mountedRef.current) {
            setError(null);
          }
          notifyKey(key);
          return result;
        })
        .catch((err) => {
          if (mountedRef.current && !store.has(key)) {
            setError(
              err instanceof Error ? err.message : "Gagal memuat data."
            );
          }
          throw err;
        })
        .finally(() => {
          inflight.delete(key);
        });
      inflight.set(key, promise);
      try {
        await promise;
      } catch {
        return;
      }
    },
    [key, url, staleMs]
  );

  useEffect(() => {
    void runFetch(false);
  }, [runFetch]);

  const cached = key ? (store.get(key)?.data as T | undefined) : undefined;

  const refresh = useCallback(async () => {
    await runFetch(true);
  }, [runFetch]);

  const mutate = useCallback(
    (next: T) => {
      if (!key) {
        return;
      }
      setCachedData(key, next);
    },
    [key]
  );

  return {
    data: cached,
    error,
    isLoading: Boolean(key && url && cached === undefined && !error),
    refresh,
    mutate,
  };
}
