import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, test, type Page } from "@playwright/test";

/**
 * Every page in the sitemap, checked against WCAG 2.2 at level AAA where a
 * browser can tell: axe's rules, plus the ones axe leaves to people (reflow,
 * text spacing, target size, visible focus, visual presentation) and the
 * reader's own settings (forced colors, reduced motion, zoom).
 */

const TAGS = ["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag21aaa", "wcag22aa", "best-practice"];

async function sitemapPaths(page: Page): Promise<string[]> {
  const response = await page.request.get("/sitemap.xml");
  const xml = await response.text();
  const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const all = [...new Set([...paths, "/print", "/this-page-does-not-exist"])];
  // A11Y_PATHS=/docs,/print checks only those pages.
  const only = process.env.A11Y_PATHS?.split(",").filter(Boolean);
  return only?.length ? all.filter((p) => only.includes(p)) : all;
}

async function axe(page: Page, forcedColors = false): Promise<string[]> {
  // Sizes are only final once the styles and fonts are in: under load they
  // can arrive after the page is already showing.
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  // In forced colors the reader's system picks every color, so contrast is its to keep.
  if (forcedColors) builder = builder.disableRules(["color-contrast", "color-contrast-enhanced"]);
  const { violations } = await builder.analyze();
  return violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join(", ")}`);
}

/** Browser-side checks axe doesn't make. Returns one line per problem. */
function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const describe = (el: Element) => {
      const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${text}"`;
    };

    // 2.5.5 Target Size (Enhanced): 44×44, except links inside a sentence or block of text.
    const controls = document.querySelectorAll<HTMLElement>(
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="link"], [role="checkbox"], [role="switch"], [role="option"]'
    );
    for (const el of controls) {
      if (!visible(el) || el.closest("[aria-hidden='true'], [inert]")) continue;
      const inline = el.closest("p, li, td, th, dd, blockquote, figcaption, .folio-prose :is(h1,h2,h3,h4,h5,h6)") && getComputedStyle(el).display.startsWith("inline");
      if (inline) continue;
      if (el.closest('[role="listbox"], [role="dialog"] [role="option"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) problems.push(`target-size ${Math.round(r.width)}×${Math.round(r.height)}: ${describe(el)}`);
    }

    // 1.4.8 Visual Presentation: text not justified, line height ≥ 1.5, lines ≤ 80 characters.
    for (const p of document.querySelectorAll<HTMLElement>("main p, main li")) {
      if (!visible(p) || p.closest("pre, table, nav")) continue;
      const s = getComputedStyle(p);
      if (s.textAlign === "justify") problems.push(`justified text: ${describe(p)}`);
      const size = parseFloat(s.fontSize);
      const lh = s.lineHeight === "normal" ? 1.2 * size : parseFloat(s.lineHeight);
      if (lh / size < 1.5 - 0.01) problems.push(`line-height ${(lh / size).toFixed(2)}: ${describe(p)}`);
      // Measure with the element's own font: width of "0" ≈ 1ch.
      const probe = document.createElement("span");
      probe.textContent = "0".repeat(80);
      probe.style.cssText = `font:${s.font};letter-spacing:${s.letterSpacing};position:absolute;visibility:hidden;white-space:nowrap`;
      document.body.append(probe);
      const eighty = probe.getBoundingClientRect().width;
      probe.remove();
      // Only text long enough to fill a line counts. An item holding a nested
      // list or block joins its children's text without making a long line;
      // the children are measured themselves.
      const blocks = p.querySelector("ul, ol, p, div, pre, table, figure");
      if (!blocks && (p.textContent ?? "").trim().length > 80 && p.getBoundingClientRect().width > eighty * 1.08) problems.push(`line length over 80 characters: ${describe(p)}`);
    }

    // 1.4.4 / UAAG: the reader can zoom.
    const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
    if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(viewport)) problems.push(`viewport blocks zoom: ${viewport}`);
    if (!document.documentElement.lang) problems.push("html has no lang");
    return problems;
  });
}

/** 1.4.10 Reflow: at 320 CSS pixels, nothing but code, tables, maths and diagrams scrolls sideways. */
function reflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) {
      const wide = [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1)
        .filter((el) => !el.closest("pre, table, .katex-display, [data-diagram], svg, [data-scroll], [role='region'][tabindex]"))
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")}`);
      if (wide.length) problems.push(`reflow: page is ${doc.scrollWidth}px wide at 320px (${wide.join(", ")})`);
    }
    return problems;
  });
}

/** 1.4.12 Text Spacing: with the spacing WCAG names, no text is cut off. */
async function spacingProblems(page: Page): Promise<string[]> {
  await page.addStyleTag({
    content: "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }",
  });
  return page.evaluate(() => {
    const problems: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const s = getComputedStyle(el);
      if (!(s.overflow.includes("hidden") || s.overflowY === "hidden" || s.textOverflow === "ellipsis")) continue;
      // Closed accordions and other hidden content are out of view on purpose.
      if (!el.textContent?.trim() || el.closest("[aria-hidden='true'], [hidden], pre, svg") || el.getBoundingClientRect().height === 0) continue;
      // Text for screen readers only (sr-only, KaTeX's MathML) is clipped on purpose.
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1 || s.clip.startsWith("rect") || s.clipPath.startsWith("inset")) continue;
      if (el.scrollHeight > el.clientHeight + 2 || (s.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1)) {
        problems.push(`text-spacing clips: ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 40)}"`);
      }
    }
    return problems.slice(0, 5);
  });
}

/** 2.4.7 / 2.4.13: every control reached with Tab shows a focus indicator. */
async function focusProblems(page: Page, forcedColors = false): Promise<string[]> {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const result = await page.evaluate((forced) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2;
      const ring = s.boxShadow !== "none";
      const key = `${el.tagName}:${el.getAttribute("href") ?? ""}:${(el.textContent ?? "").trim().slice(0, 30)}`;
      return { key, ok: forced ? outline : outline || ring, label: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40)}"` };
    }, forcedColors);
    if (!result) continue;
    if (seen.has(result.key)) break;
    seen.add(result.key);
    if (!result.ok) problems.push(`${forcedColors ? "[forced colors] " : ""}no visible focus: ${result.label}`);
  }
  return problems;
}

test.describe.configure({ mode: "parallel" });
test.skip(({ isMobile }) => isMobile, "Runs once, at desktop size; reflow is checked at 320px.");
test.setTimeout(600_000);

const SHARDS = 12;

/**
 * Pages slow enough to check that each gets a run of its own, so they don't
 * hold up a shard: /print is every docs page in one (about a minute).
 */
const ON_THEIR_OWN = ["/print"];

async function auditPage(page: Page, browser: Browser, path: string): Promise<string[]> {
  const started = Date.now();
  const problems: string[] = [];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, forcedColors: "none" });
    await page.goto(path);
    problems.push(...(await axe(page)).map((p) => `[${colorScheme}] ${p}`));
  }
  problems.push(...(await layoutProblems(page)));
  await page.goto(path);
  problems.push(...(await focusProblems(page)));

  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(path);
  problems.push(...(await axe(page, true)).map((p) => `[forced colors] ${p}`));
  problems.push(...(await focusProblems(page, true)));
  await page.emulateMedia({ forcedColors: "none" });

  const narrow = await browser.newPage({ viewport: { width: 320, height: 800 } });
  await narrow.goto(new URL(path, page.url()).href);
  problems.push(...(await reflowProblems(narrow)));
  problems.push(...(await spacingProblems(narrow)));
  await narrow.close();

  if (process.env.A11Y_PROGRESS) console.log(`${path}: ${Date.now() - started} ms, ${problems.length} problem(s)${problems.length ? `\n  ${problems.join("\n  ")}` : ""}`);
  return [...new Set(problems)];
}

for (let shard = 0; shard < SHARDS; shard++) {
  test(`pages meet WCAG 2.2 AAA where a browser can check (${shard + 1}/${SHARDS})`, async ({ page, browser }) => {
    const paths = (await sitemapPaths(page)).filter((path) => !ON_THEIR_OWN.includes(path)).filter((_, i) => i % SHARDS === shard);
    const report: string[] = [];
    for (const path of paths) {
      const problems = await auditPage(page, browser, path);
      if (problems.length) report.push(`${path}\n  ${problems.join("\n  ")}`);
    }
    expect(report, report.join("\n\n")).toEqual([]);
  });
}

for (const path of ON_THEIR_OWN) {
  test(`${path} meets WCAG 2.2 AAA where a browser can check`, async ({ page, browser }) => {
    test.skip(!(await sitemapPaths(page)).includes(path), `${path} is not in this site's pages.`);
    const problems = await auditPage(page, browser, path);
    expect(problems, `${path}\n  ${problems.join("\n  ")}`).toEqual([]);
  });
}
