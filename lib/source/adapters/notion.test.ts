import { describe, expect, it } from "vitest";
import { pullSource } from ".";
import { notionId } from "./notion";

const ROOT = "11111111111111111111111111111111";
const CHILD = "22222222222222222222222222222222";
const LEAF = "33333333333333333333333333333333";

const text = (content: string, extra: Record<string, unknown> = {}) => ({ type: "text", plain_text: content, href: null, annotations: {}, ...extra });
const block = (id: string, type: string, data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id, type, [type]: data, has_children: false, ...extra });
const page = (title: string) => ({ last_edited_time: "2024-06-01T00:00:00.000Z", properties: { Name: { type: "title", title: [text(title)] } } });

const responses: Record<string, unknown> = {
  [`/pages/${ROOT}`]: page("Handbook"),
  [`/blocks/${ROOT}/children?page_size=100`]: {
    has_more: true,
    next_cursor: "c2",
    results: [
      block("b1", "heading_1", { rich_text: [text("Welcome")] }),
      block("b2", "paragraph", {
        rich_text: [
          text("Read "),
          text("the guide", { annotations: { bold: true }, href: `https://www.notion.so/Guide-${CHILD}` }),
          text(" or {run} <code>", {}),
        ],
      }),
    ],
  },
  [`/blocks/${ROOT}/children?page_size=100&start_cursor=c2`]: {
    has_more: false,
    next_cursor: null,
    results: [
      block("b3", "bulleted_list_item", { rich_text: [text("One")] }),
      block("b4", "bulleted_list_item", { rich_text: [text("Two")] }, { has_children: true }),
      block("b5", "callout", { rich_text: [text("Careful")], icon: { emoji: "⚠️" } }),
      block("b6", "code", { rich_text: [text("npm i")], language: "shell" }),
      block("b7", "image", { type: "external", external: { url: "https://img.example.com/a.png" }, caption: [text("Diagram")] }),
      block("b8", "toggle", { rich_text: [text("More")] }, { has_children: true }),
      block(CHILD, "child_page", { title: "Guide" }, { has_children: true }),
    ],
  },
  "/blocks/b4/children?page_size=100": { has_more: false, next_cursor: null, results: [block("b41", "bulleted_list_item", { rich_text: [text("Nested")] })] },
  "/blocks/b8/children?page_size=100": { has_more: false, next_cursor: null, results: [block("b81", "paragraph", { rich_text: [text("Hidden text")] })] },
  [`/pages/${CHILD}`]: page("Guide"),
  [`/blocks/${CHILD}/children?page_size=100`]: { has_more: false, next_cursor: null, results: [block(LEAF, "child_page", { title: "Setup" })] },
  [`/pages/${LEAF}`]: page("Setup"),
  [`/blocks/${LEAF}/children?page_size=100`]: { has_more: false, next_cursor: null, results: [block("l1", "paragraph", { rich_text: [text("Steps")] })] },
};

const fakeFetch = (async (input: string | URL, init?: RequestInit) => {
  const url = String(input);
  if (url === "https://img.example.com/a.png") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
  const headers = init?.headers as Record<string, string>;
  if (headers.authorization !== "Bearer secret_x" || headers["notion-version"] !== "2022-06-28") return new Response("{}", { status: 401 });
  const body = responses[url.replace("https://api.notion.com/v1", "")];
  return body ? Response.json(body) : Response.json({ message: `no ${url}` }, { status: 404 });
}) as typeof fetch;

describe("notion", () => {
  it("reads page ids from URLs", () => {
    expect(notionId(`https://www.notion.so/acme/Handbook-${ROOT}?pvs=4`)).toBe(ROOT);
    expect(notionId("11111111-1111-1111-1111-111111111111")).toBe(ROOT);
    expect(() => notionId("nope")).toThrow();
  });

  it("needs the token", async () => {
    await expect(pullSource({ type: "notion", page: ROOT }, { env: {}, fetch: fakeFetch })).rejects.toThrow(/NOTION_TOKEN/);
  });

  it("turns the page tree into pages, folders and Markdown", async () => {
    const files = await pullSource({ type: "notion", page: ROOT }, { env: { NOTION_TOKEN: "secret_x" }, fetch: fakeFetch });
    const byPath = Object.fromEntries(files.map((f) => [f.path, f]));
    expect(Object.keys(byPath).sort()).toEqual(["guide/index.mdx", "guide/meta.json", "guide/setup.mdx", "index-1.png", "index.mdx", "meta.json"]);
    const home = byPath["index.mdx"].text!;
    expect(home).toContain("---\ntitle: Handbook\n---");
    expect(home).toContain("## Welcome");
    expect(home).toContain("Read [**the guide**](/docs/guide) or \\{run} \\<code>");
    expect(home).toContain("- One\n- Two\n  - Nested");
    expect(home).toContain(':::warning\nCareful\n:::');
    expect(home).toContain("```sh\nnpm i\n```");
    expect(home).toContain("![Diagram](./index-1.png)");
    expect(home).toContain('<Accordions type="multiple">');
    expect(home).toContain('<Accordion title="More">');
    expect(byPath["index-1.png"].base64).toBe(Buffer.from([1, 2, 3]).toString("base64"));
    expect(byPath["guide/setup.mdx"].text).toContain("title: Setup");
    expect(JSON.parse(byPath["meta.json"].text!)).toEqual({ guide: { title: "Guide", order: 1 } });
    expect(byPath["guide/index.mdx"].lastModified).toBe("2024-06-01T00:00:00.000Z");
  });
});
