"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { api, ApiError } from "./api";
import { redirectFor } from "./session";
import type { Me } from "./types";

const POLL_MS = 3000;

/** Loads data and repeats it, also after an error. A null path loads nothing. */
export function useApi<T>(path: string | null, pollMs = POLL_MS) {
  const router = useRouter();
  return useSWR<T, Error>(path, (key: string) => api<T>(key), {
    refreshInterval: pollMs,
    onError: (error) => {
      const target = redirectFor(error);
      if (target) router.replace(target);
    },
    // SWR waits longer after each error. Here people must see new data as soon as it is back.
    onErrorRetry: (error, _key, _config, revalidate, { retryCount }) => {
      if (isFinal(error)) return;
      setTimeout(() => revalidate({ retryCount }), pollMs || POLL_MS);
    },
  });
}

/** Asking again can't help. Waiting for approval can change, so it isn't final. */
function isFinal(error: Error): boolean {
  if (!(error instanceof ApiError) || error.status >= 500) return false;
  return error.code !== "PENDING" && error.code !== "SUSPENDED";
}

export function useList<T>(path: string | null, pollMs?: number) {
  return useApi<{ items: T[] }>(path, pollMs);
}

export function useMe(pollMs = 5000) {
  return useApi<Me>("/auth/me", pollMs);
}

/** The run chosen in the address, as "?run=3", or "" for the newest run. */
export function useRunQuery(): string {
  const run = useSearchParams().get("run");
  return run ? `?run=${encodeURIComponent(run)}` : "";
}

/** Tells which ids came after the first load, so that only those are animated, and only once. */
export function useArrivals<Id extends string | number>(ids: Id[] | undefined) {
  const [seen, setSeen] = useState<ReadonlySet<Id> | null>(null);
  if (ids && !seen) setSeen(new Set(ids));
  return {
    isNew: (id: Id) => seen !== null && !seen.has(id),
    markSeen: (id: Id) => setSeen((old) => new Set(old).add(id)),
  };
}
