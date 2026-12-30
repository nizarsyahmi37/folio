"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Messages between the editor and its preview frame (same origin only). */
export type EditorMessage =
  | { type: "folio-edit:refresh" }
  | { type: "folio-edit:rendered"; error: string | null }
  | { type: "folio-edit:goto"; line: number };

/**
 * The marked block a double-click landed in. Parts of a component that
 * aren't marked themselves (a tab's label, a card's frame) go to the
 * nearest marked block before them in the text.
 */
function sourceBlock(target: Element | null): Element | null {
  const block = target?.closest?.("[data-source-line]");
  if (block || !target?.closest?.(".folio-prose")) return block ?? null;
  let before: Element | null = null;
  for (const marked of document.querySelectorAll(".folio-prose [data-source-line]")) {
    if (!(marked.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
    before = marked;
  }
  return before;
}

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
      const line = Number(sourceBlock(event.target as Element | null)?.getAttribute("data-source-line"));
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
