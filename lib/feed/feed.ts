/** Escapes text for XML. */
export function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export type FeedItem = {
  title: string;
  /** Absolute URL. */
  url: string;
  date: Date;
  description?: string;
  authors?: string[];
  categories?: string[];
};

export type Feed = {
  title: string;
  description: string;
  /** Absolute URL of the page the feed belongs to. */
  url: string;
  /** Absolute URL of the feed itself. */
  feedUrl: string;
  items: FeedItem[];
};

/** RSS 2.0. */
export function rss(feed: Feed): string {
  const items = feed.items
    .map(
      (item) => `    <item>
      <title>${xml(item.title)}</title>
      <link>${xml(item.url)}</link>
      <guid isPermaLink="true">${xml(item.url)}</guid>
      <pubDate>${item.date.toUTCString()}</pubDate>${
        item.description ? `\n      <description>${xml(item.description)}</description>` : ""
      }${(item.authors ?? []).map((a) => `\n      <dc:creator>${xml(a)}</dc:creator>`).join("")}${(item.categories ?? [])
        .map((c) => `\n      <category>${xml(c)}</category>`)
        .join("")}
    </item>`
    )
    .join("\n");
  const updated = feed.items[0]?.date ?? new Date(0);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xml(feed.title)}</title>
    <link>${xml(feed.url)}</link>
    <description>${xml(feed.description)}</description>
    <atom:link href="${xml(feed.feedUrl)}" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${updated.toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

/** Atom 1.0. */
export function atom(feed: Feed): string {
  const updated = (feed.items[0]?.date ?? new Date(0)).toISOString();
  const entries = feed.items
    .map(
      (item) => `  <entry>
    <title>${xml(item.title)}</title>
    <link href="${xml(item.url)}"/>
    <id>${xml(item.url)}</id>
    <updated>${item.date.toISOString()}</updated>${
      item.description ? `\n    <summary>${xml(item.description)}</summary>` : ""
    }${(item.authors ?? []).map((a) => `\n    <author><name>${xml(a)}</name></author>`).join("")}${(item.categories ?? [])
      .map((c) => `\n    <category term="${xml(c)}"/>`)
      .join("")}
  </entry>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${xml(feed.title)}</title>
  <subtitle>${xml(feed.description)}</subtitle>
  <link href="${xml(feed.url)}"/>
  <link href="${xml(feed.feedUrl)}" rel="self"/>
  <id>${xml(feed.url)}</id>
  <updated>${updated}</updated>
${entries}
</feed>
`;
}

/** A feed response; static, written to a file by `next build`. */
export function feedResponse(body: string, type: "rss" | "atom"): Response {
  return new Response(body, {
    headers: { "Content-Type": `application/${type}+xml; charset=utf-8` },
  });
}
