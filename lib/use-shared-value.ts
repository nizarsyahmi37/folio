"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";

const values = new Map<string, string>();
const listeners = new Map<string, Set<() => void>>();

function subscribe(key: string, onChange: () => void) {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(onChange);
  return () => set.delete(onChange);
}

function write(key: string, value: string) {
  values.set(key, value);
  for (const listener of listeners.get(key) ?? []) listener();
}

/** A string shared by every component on the page that uses the same key. */
function useMemoryValue(key: string) {
  const value = useSyncExternalStore(
    useCallback((onChange) => subscribe(key, onChange), [key]),
    () => values.get(key) ?? null,
    () => null
  );
  const set = useCallback((next: string) => write(key, next), [key]);
  return [value, set] as const;
}

/**
 * A value shared by every component with the same key: for this page
 * visit, or kept in `localStorage` with `persist`.
 */
export function useSharedValue(key: string, persist: boolean) {
  const memory = useMemoryValue(key);
  const stored = useLocalStorage(key);
  const [value, set] = persist ? stored : memory;
  return [value, set as (next: string) => void] as const;
}
