import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  articleData,
  breadcrumbList,
  graph,
  hrefFromOgSegments,
  jsonLd,
  ogImageHref,
  ogSegments,
  origin,
  pageMetadata,
} from "./seo";

describe("social image paths", () => {
  it("maps a page to its image and back", () => {
    for (const href of ["/", "/docs", "/docs/guides/setup", "/blog/hello"]) {
      expect(hrefFromOgSegments(ogSegments(href))).toBe(href);
    }
    expect(ogImageHref("/")).toBe("/og/index.png");
    expect(ogImageHref("/docs/a")).toBe("/og/docs/a.png");
    expect(ogSegments("/docs/a")).toEqual(["docs", "a.png"]);
  });

  it("rejects paths that are not images", () => {
    expect(hrefFromOgSegments(["docs", "a"])).toBeNull();
  });
});

describe("absoluteUrl", () => {
  it("prefixes paths with the site origin and keeps absolute URLs", () => {
    expect(origin()).not.toMatch(/\/$/);
    expect(absoluteUrl("/docs")).toBe(`${origin()}/docs`);
    expect(absoluteUrl("https://example.com/x")).toBe("https://example.com/x");
  });
});

describe("pageMetadata", () => {
  it("sets the canonical URL, cards and the generated image", () => {
    const meta = pageMetadata({ title: "Setup", description: "Install it.", href: "/docs/setup" });
    expect(meta.alternates?.canonical).toBe("/docs/setup");
    expect(meta.openGraph).toMatchObject({ type: "website", url: "/docs/setup", images: [{ url: "/og/docs/setup.png", alt: expect.any(String) }] });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [{ url: "/og/docs/setup.png", alt: expect.any(String) }] });
    expect(meta.robots).toBeUndefined();
  });

  it("adds article fields, a custom image and noindex for drafts", () => {
    const meta = pageMetadata({
      title: "Post",
      href: "/blog/post",
      type: "article",
      image: "/cover.png",
      draft: true,
      published: new Date("2026-12-01T00:00:00Z"),
      authors: ["Ada"],
      tags: ["news"],
    });
    expect(meta.openGraph).toMatchObject({
      type: "article",
      images: [{ url: "/cover.png", alt: expect.any(String) }],
      publishedTime: "2026-12-01T00:00:00.000Z",
      authors: ["Ada"],
      tags: ["news"],
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});

describe("structured data", () => {
  it("escapes < so the JSON cannot close its script tag", () => {
    expect(jsonLd({ a: "</script>" })).toBe('{"a":"\\u003c/script>"}');
  });

  it("builds breadcrumbs from linked, distinct crumbs", () => {
    const list = breadcrumbList([
      { title: "Docs", href: "/docs" },
      { title: "Guides" },
      { title: "Docs again", href: "/docs" },
      { title: "Setup", href: "/docs/setup" },
    ]);
    expect(list.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Docs", item: `${origin()}/docs` },
      { "@type": "ListItem", position: 2, name: "Setup", item: `${origin()}/docs/setup` },
    ]);
  });

  it("describes an article, crediting people or the site", () => {
    const post = articleData({
      type: "BlogPosting",
      title: "Hello",
      href: "/blog/hello",
      published: new Date("2026-12-01T00:00:00Z"),
      authors: ["Ada"],
      keywords: ["a", "b"],
    });
    expect(post).toMatchObject({
      "@type": "BlogPosting",
      headline: "Hello",
      url: `${origin()}/blog/hello`,
      image: `${origin()}/og/blog/hello.png`,
      datePublished: "2026-12-01T00:00:00.000Z",
      dateModified: "2026-12-01T00:00:00.000Z",
      author: [{ "@type": "Person", name: "Ada" }],
      keywords: "a, b",
    });
    const doc = articleData({ type: "TechArticle", title: "Docs", href: "/docs" });
    expect(doc.author).toMatchObject({ "@type": "Organization" });
    expect(graph(doc)).toEqual({ "@context": "https://schema.org", "@graph": [doc] });
  });
});
