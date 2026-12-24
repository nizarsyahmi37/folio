"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "folio:local-storage";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Writes a value and tells every `useLocalStorage(key)` on the page. */
export function writeLocalStorage(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: key }));
}

function subscribe(key: string, onChange: () => void) {
  const handler = (event: Event) => {
    const changed =
      event instanceof StorageEvent ? event.key : (event as CustomEvent<string>).detail;
    if (changed === key || changed === null) onChange();
  };
  window.addEventListener("storage", handler);
  window.addEventListener(EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(EVENT, handler);
  };
}

/**
 * A string kept in `localStorage` and shared by every component that uses
 * the same key, across tabs too. `null` on the server and before hydration,
 * so the first render always matches the static HTML.
 */
export function useLocalStorage(key: string) {
  const value = useSyncExternalStore(
    useCallback((onChange) => subscribe(key, onChange), [key]),
    () => read(key),
    () => null
  );
  const set = useCallback((next: string | null) => writeLocalStorage(key, next), [key]);
  return [value, set] as const;
}
