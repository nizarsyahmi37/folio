"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The URL fragment without `#`, decoded. Empty on the server. */
export function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return window.location.hash.slice(1);
      }
    },
    () => ""
  );
}
