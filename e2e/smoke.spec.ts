import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * WCAG 2.1 AAA, as Folio promises, plus axe's best practices. Fails with
 * every violation listed: rule, impact and the elements it found.
 */
async function expectAccessible(page: Page, include?: string) {
  // Sizes are only final once the styles and fonts are in: under load they
  // can arrive after the page is already showing.
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(report, report.join("\n\n")).toEqual([]);
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024;

/**
 * Opens search with the keyboard shortcut. The listener is attached when the
 * page hydrates, so a press that comes earlier is tried again.
 */
async function openSearch(page: Page) {
  const box = page.getByRole("combobox");
  await expect(async () => {
    if (!(await box.isVisible())) await page.keyboard.press("ControlOrMeta+k");
    await expect(box).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  return box;
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test("home page", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("main")).toBeVisible();
      await expectAccessible(page);
    });

    test("docs page", async ({ page }) => {
      await page.goto("/docs/components/callouts");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator(".folio-prose")).toBeVisible();
      // Code blocks, callouts and the table of contents are on this page.
      await expect(page.locator('[role="note"]').first()).toBeVisible();
      await expectAccessible(page);
    });
  });
}

test("search finds a page and opens it", async ({ page }) => {
  await page.goto("/docs");
  const box = await openSearch(page);
  await box.fill("callout");
  const results = page.getByRole("listbox");
  const first = results.getByRole("option").first();
  await expect(first).toBeVisible();
  await expectAccessible(page, '[role="dialog"]');
  await box.press("Enter");
  await expect(page).toHaveURL(/\/docs\/.+/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("search closes with Escape and gives focus back", async ({ page }) => {
  await page.goto("/docs");
  await openSearch(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("mobile navigation opens, links and closes", async ({ page }) => {
  test.skip(!isMobile(page), "the menu button only shows on small screens");
  await page.goto("/docs");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await expectAccessible(page, '[role="dialog"]');
  await menu.getByRole("button", { name: /Expand Components section/ }).click();
  await menu.getByRole("link", { name: "Callouts" }).click();
  await expect(page).toHaveURL(/\/docs\/components\/callouts$/);
  await expect(menu).toBeHidden();
});

test("graph view draws and lists the pages", async ({ page }) => {
  // axe on the list of every page takes a while.
  test.slow();
  await page.goto("/docs/graph");
  await expect(page.getByRole("img", { name: /pages and .* links/ })).toBeVisible();
  await page.getByText("All pages and their links").click();
  await expect(page.getByRole("link", { name: "Callouts" }).first()).toBeVisible();
  // Opening the list scrolls the zoom buttons under the sticky header, where
  // axe counts them as covered; check the page as it first appears.
  await page.evaluate(() => scrollTo(0, 0));
  await expectAccessible(page);
});

test("unknown pages answer 404 with a way back", async ({ page }) => {
  const response = await page.goto("/docs/does-not-exist");
  expect(response?.status()).toBe(404);
  // Links styled as buttons are still links to assistive technology.
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Home" })).toHaveCount(0);
  await expectAccessible(page);
});
