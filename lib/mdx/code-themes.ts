import githubDark from "@shikijs/themes/github-dark-high-contrast";
import githubLight from "@shikijs/themes/github-light-high-contrast";
import type { ThemeRegistration } from "shiki";

/**
 * Code block backgrounds: the `--muted` token of each theme in
 * app/globals.css, as sRGB hex. `npm run verify:a11y` checks that these
 * still match the CSS, and that every token color reaches 7:1 on them.
 */
export const CODE_BACKGROUNDS = {
  light: "#f4f1ed",
  dark: "#1f1915",
} as const;

/** WCAG 2.1 AAA (1.4.6) for normal text, with a little headroom. */
const TARGET = 7.1;

type RGB = [number, number, number];

function toRgb(hex: string): RGB | null {
  const m = /^#([\da-f]{3}|[\da-f]{6})([\da-f]{2})?$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function toHex(rgb: RGB): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio of two hex colors. */
export function contrast(a: string, b: string): number {
  const x = toRgb(a);
  const y = toRgb(b);
  if (!x || !y) return 0;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Moves `color` toward black (light backgrounds) or white (dark ones) just
 * far enough to reach the target ratio, so hues stay recognisable.
 */
export function ensureContrast(color: string, background: string): string {
  const rgb = toRgb(color);
  const bg = toRgb(background);
  if (!rgb || !bg || contrast(color, background) >= TARGET) return color;
  const target: RGB = luminance(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  for (let t = 0.02; t <= 1; t += 0.02) {
    const mixed = toHex(rgb.map((v, i) => v + (target[i] - v) * t) as RGB);
    if (contrast(mixed, background) >= TARGET) return mixed;
  }
  return toHex(target);
}

/** A copy of `theme` whose token colors all reach 7:1 on `background`. */
export function tuneTheme(
  theme: ThemeRegistration,
  name: string,
  background: string
): ThemeRegistration {
  const fix = (c: unknown) => (typeof c === "string" ? ensureContrast(c, background) : c);
  return {
    ...theme,
    name,
    colors: {
      ...theme.colors,
      "editor.background": background,
      "editor.foreground": fix(theme.colors?.["editor.foreground"]) as string,
    },
    tokenColors: (theme.tokenColors ?? []).map((rule) => ({
      ...rule,
      settings: {
        ...rule.settings,
        foreground: fix(rule.settings?.foreground) as string | undefined,
        // Token backgrounds would change the surface text is checked on.
        background: undefined,
      },
    })),
  };
}

export const codeThemes = {
  light: tuneTheme(githubLight, "folio-light", CODE_BACKGROUNDS.light),
  dark: tuneTheme(githubDark, "folio-dark", CODE_BACKGROUNDS.dark),
};
