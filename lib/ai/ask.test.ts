import { describe, expect, it } from "vitest";
import { askRequestSchema, questionWithSources, searchQuery, toSources } from "./ask";

describe("askRequestSchema", () => {
  it("needs a conversation that ends with a question", () => {
    expect(askRequestSchema.safeParse({ messages: [{ role: "user", content: "How?" }] }).success).toBe(true);
    expect(askRequestSchema.safeParse({ messages: [] }).success).toBe(false);
    expect(askRequestSchema.safeParse({ messages: [{ role: "assistant", content: "Hi" }] }).success).toBe(false);
    expect(askRequestSchema.safeParse({ messages: [{ role: "system", content: "x" }] }).success).toBe(false);
    expect(askRequestSchema.safeParse({ messages: [{ role: "user", content: "x".repeat(2001) }] }).success).toBe(false);
  });
});

describe("sources", () => {
  const result = (url: string, heading = "") => ({
    id: url, url, pageUrl: url, page: "Setup", heading, excerpt: "", content: `Text of ${url}`,
  });

  it("keeps one source per URL, with absolute links", () => {
    const sources = toSources([result("/docs/a#x", "Install"), result("/docs/a#x"), result("/docs/b")], "https://docs.test");
    expect(sources.map((s) => [s.title, s.url])).toEqual([
      ["Setup › Install", "https://docs.test/docs/a#x"],
      ["Setup", "https://docs.test/docs/b"],
    ]);
  });

  it("wraps the question with the excerpts", () => {
    const prompt = questionWithSources("Why?", [{ title: 'A "b" <c>', url: "https://x/docs", content: "Body" }]);
    expect(prompt).toContain('<excerpt title="A &quot;b&quot; &lt;c>" url="https://x/docs">\nBody\n</excerpt>');
    expect(prompt.endsWith("<question>\nWhy?\n</question>")).toBe(true);
    expect(questionWithSources("Why?", [])).toContain("No page matched");
  });
});

describe("searchQuery", () => {
  it("keeps the words a question is about", () => {
    expect(searchQuery("How do I order the sidebar?")).toBe("order sidebar");
    expect(searchQuery("Can I use meta.json with next-themes?")).toBe("meta.json next-themes");
    expect(searchQuery("How do I?")).toBe("How do I?");
  });
});
