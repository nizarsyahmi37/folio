"use client";

import { useEffect } from "react";

const TOKEN = ".twoslash-hover";

/**
 * Places Twoslash type popups next to their token. They are `fixed`, so a
 * code block's horizontal scroll does not clip them; this keeps them in
 * view. Esc hides the open popup (WCAG 1.4.13) until the pointer or focus
 * leaves the token. Renders nothing.
 */
export function TwoslashPopups() {
  useEffect(() => {
    let active: HTMLElement | null = null;

    const place = () => {
      const popup = active?.querySelector<HTMLElement>(".twoslash-popup-container");
      if (!active || !popup) return;
      const rect = active.getBoundingClientRect();
      const width = popup.offsetWidth;
      const height = popup.offsetHeight;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const below = rect.bottom + 4;
      const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 4) : below;
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    };

    const activate = (event: Event) => {
      const token = (event.target as Element | null)?.closest?.<HTMLElement>(TOKEN);
      if (!token || token === active || token.classList.contains("twoslash-query-persisted")) return;
      active?.classList.remove("twoslash-dismissed");
      active = token;
      requestAnimationFrame(place);
    };
    const deactivate = (event: Event) => {
      const token = (event.target as Element | null)?.closest?.<HTMLElement>(TOKEN);
      const next = (event as FocusEvent).relatedTarget as Node | null;
      if (!token || token !== active || (next && token.contains(next))) return;
      token.classList.remove("twoslash-dismissed");
      active = null;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && active) active.classList.add("twoslash-dismissed");
    };

    document.addEventListener("pointerover", activate);
    document.addEventListener("focusin", activate);
    document.addEventListener("pointerout", deactivate);
    document.addEventListener("focusout", deactivate);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerover", activate);
      document.removeEventListener("focusin", activate);
      document.removeEventListener("pointerout", deactivate);
      document.removeEventListener("focusout", deactivate);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, []);

  return null;
}
