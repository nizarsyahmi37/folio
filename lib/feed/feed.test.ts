import { describe, expect, it } from "vitest";
import { atom, feedResponse, rss, xml, type Feed } from "./feed";

const feed: Feed = {
  title: "Blog & news",
  description: "What's new",
  url: "https://docs.test/blog",
  feedUrl: "https://docs.test/blog/rss.xml",
  items: [
    {
      title: "Second <post>",
      url: "https://docs.test/blog/second",
      date: new Date("2026-12-02T00:00:00Z"),
      description: "More",
      authors: ["Ada"],
      categories: ["news"],
    },
    { title: "First", url: "https://docs.test/blog/first", date: new Date("2026-12-01T00:00:00Z") },
  ],
};

describe("xml", () => {
  it("escapes the five XML characters", () => {
    expect(xml(`<a href="x">Tom & Jerry's</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;");
  });
});

describe("rss", () => {
  it("writes an RSS 2.0 channel with escaped items", () => {
    const out = rss(feed);
    expect(out).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
    expect(out).toContain("<title>Blog &amp; news</title>");
    expect(out).toContain('<atom:link href="https://docs.test/blog/rss.xml" rel="self" type="application/rss+xml"/>');
    expect(out).toContain("<lastBuildDate>Wed, 02 Dec 2026 00:00:00 GMT</lastBuildDate>");
    expect(out).toContain("<title>Second &lt;post&gt;</title>");
    expect(out).toContain('<guid isPermaLink="true">https://docs.test/blog/second</guid>');
    expect(out).toContain("<dc:creator>Ada</dc:creator>");
    expect(out).toContain("<category>news</category>");
    expect(out.match(/<item>/g)).toHaveLength(2);
  });
});

describe("atom", () => {
  it("writes an Atom feed updated at the newest item", () => {
    const out = atom(feed);
    expect(out).toContain('<feed xmlns="http://www.w3.org/2005/Atom">');
    expect(out).toContain("<updated>2026-12-02T00:00:00.000Z</updated>");
    expect(out).toContain('<link href="https://docs.test/blog/rss.xml" rel="self"/>');
    expect(out).toContain("<author><name>Ada</name></author>");
    expect(out).toContain('<category term="news"/>');
    expect(out.match(/<entry>/g)).toHaveLength(2);
  });

  it("handles an empty feed", () => {
    expect(atom({ ...feed, items: [] })).toContain("<updated>1970-01-01T00:00:00.000Z</updated>");
  });
});

describe("feedResponse", () => {
  it("sets the feed content type", () => {
    expect(feedResponse("<rss/>", "rss").headers.get("Content-Type")).toBe("application/rss+xml; charset=utf-8");
    expect(feedResponse("<feed/>", "atom").headers.get("Content-Type")).toBe("application/atom+xml; charset=utf-8");
  });
});
