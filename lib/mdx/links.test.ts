import { describe, expect, it } from "vitest";
import { collectLinks, resolvePath, validateLinks } from "./links";

describe("link validation", () => {
  it("collects markdown links, JSX hrefs and anchor targets", () => {
    const { ids, links } = collectLinks(
      '## Setup\n\nSee [intro](/docs/intro#why) and [here](#setup).\n\n<Card title="x" href="../other" />\n\n<Accordions><Accordion title="Q" id="faq">A</Accordion></Accordions>\n\n[ref]: https://example.com'
    );
    expect([...ids]).toEqual(["setup", "faq"]);
    expect(links.map((l) => l.url)).toEqual(["/docs/intro#why", "#setup", "../other", "https://example.com"]);
  });

  it("resolves relative paths", () => {
    expect(resolvePath("../setup", "/docs/guides/intro")).toBe("/docs/setup");
    expect(resolvePath("./next/", "/docs/guides/intro")).toBe("/docs/guides/next");
    expect(resolvePath("/docs", "/docs/a")).toBe("/docs");
  });

  it("reports missing pages and anchors", () => {
    const page = (href: string, source: string) => ({ href, filePath: `${href}.mdx`, links: collectLinks(source) });
    const problems = validateLinks(
      [
        page("/docs", "[ok](/docs/a#real) [bad page](/docs/missing) [bad anchor](/docs/a#nope) [self](#top) [home](/) [ext](https://x.dev)"),
        page("/docs/a", "## Real\n\n[up](../docs)"),
      ],
      new Set(["/"])
    );
    expect(problems.map((p) => [p.url, p.reason])).toEqual([
      ["/docs/missing", "no page at /docs/missing"],
      ["/docs/a#nope", "no #nope on /docs/a"],
      ["#top", "no #top on /docs"],
    ]);
  });
});
