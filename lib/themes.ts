/**
 * Theme presets. Pick one with `theme` in lib/site-config.ts.
 *
 * - `paper`: warm off-white and brown-black, Folio's default (app/globals.css).
 * - `ink`: white paper, blue-black ink and a blue accent (app/themes.css).
 * - `slate`: cool grey, for product and API docs (app/themes.css).
 *
 * Each has a light and a dark half, and all of them meet WCAG 2.1 AAA
 * contrast; `npm run verify:a11y` checks every preset.
 *
 * scripts/verify-contrast.mjs imports this file, so it has no imports.
 */
export const THEMES = ["paper", "ink", "slate"] as const;

export type ThemeName = (typeof THEMES)[number];

/**
 * Colors for pictures drawn outside CSS (social images), as hex: the light
 * half's `--background`, `--foreground`, `--muted-foreground` and `--border`.
 * `npm run verify:a11y` checks they match the CSS.
 */
export const THEME_IMAGE_COLORS: Record<
  ThemeName,
  { background: string; foreground: string; muted: string; border: string }
> = {
  paper: { background: "#fdfcf9", foreground: "#0f0703", muted: "#3b3029", border: "#90837b" },
  ink: { background: "#ffffff", foreground: "#070d1a", muted: "#333d52", border: "#758099" },
  slate: { background: "#f9fafb", foreground: "#0b1016", muted: "#313942", border: "#78818c" },
};

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** The `data-folio-theme` value for `<html>`; none for the default. */
export function themeAttribute(theme: ThemeName): string | undefined {
  return theme === "paper" ? undefined : theme;
}
