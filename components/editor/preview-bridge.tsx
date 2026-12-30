"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Messages between the editor and its preview frame (same origin only). */
export type EditorMessage =
  | { type: "folio-edit:refresh" }
  | { type: "folio-edit:rendered"; error: string | null }
  | { type: "folio-edit:goto"; line: number };

/**
 * In the preview frame: re-renders when the editor sends new text (keeping
 * the scroll position), tells the editor whether the page rendered, and
 * sends the source line of a double-clicked block. Links don't navigate the
 * frame away; links to headings still scroll.
 */
export function PreviewBridge({ lineOffset, error }: { lineOffset: number; error: string | null }) {
  const router = useRouter();

  useEffect(() => {
    if (window.parent === window) return;
    window.parent.postMessage({ type: "folio-edit:rendered", error } satisfies EditorMessage, location.origin);
  }, [error]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<EditorMessage>) => {
      if (event.origin === location.origin && event.data?.type === "folio-edit:refresh") router.refresh();
    };
    const onDoubleClick = (event: MouseEvent) => {
      const block = (event.target as Element | null)?.closest?.("[data-source-line]");
      const line = Number(block?.getAttribute("data-source-line"));
      if (line) window.parent.postMessage({ type: "folio-edit:goto", line: line + lineOffset } satisfies EditorMessage, location.origin);
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (link && !link.getAttribute("href")!.startsWith("#")) event.preventDefault();
    };
    window.addEventListener("message", onMessage);
    document.addEventListener("dblclick", onDoubleClick);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("dblclick", onDoubleClick);
      document.removeEventListener("click", onClick);
    };
  }, [router, lineOffset]);

  return null;
}
