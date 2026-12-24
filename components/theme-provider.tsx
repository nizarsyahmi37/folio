"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import type { ComponentProps } from "react";
import { useSyncExternalStore } from "react";

function ThemeStatusAnnouncer() {
  const { theme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  // Derived during render (no effect + setState): empty on the server and
  // first client render, then follows the theme so the live region announces
  // changes.
  const message = !mounted
    ? ""
    : theme === "system"
      ? `Color theme set to system (${resolvedTheme ?? "light"})`
      : `Color theme set to ${theme}`;

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {message}
    </div>
  );
}

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <ThemeStatusAnnouncer />
      {children}
    </NextThemesProvider>
  );
}
