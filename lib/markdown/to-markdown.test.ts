import { describe, expect, it } from "vitest";
import { PAGE } from "@/lib/mdx/test-utils";
import { mdxToMarkdown, pageToMarkdown } from "./to-markdown";

const md = (source: string) => mdxToMarkdown(source, { baseUrl: "https://docs.test", filePath: PAGE });

describe("mdxToMarkdown", () => {
  it("turns callouts into GitHub alerts", async () => {
    expect(await md(`<Callout type="warning">Back up first.</Callout>`)).toBe("> [!WARNING]\n> Back up first.\n");
    expect(await md(`> [!TIP]\n> Faster.`)).toBe("> [!TIP]\n> Faster.\n");
    expect(await md(`:::danger[Careful]\nIt deletes.\n:::`)).toBe(
      "> [!CAUTION]\n> **Careful**\n>\n> It deletes.\n"
    );
  });

  it("puts each tab under its label", async () => {
    const out = await md(`<Tabs items={["A", "B"]}>\n  <Tab>One</Tab>\n  <Tab value="Bee">Two</Tab>\n</Tabs>`);
    expect(out).toBe("**A**\n\nOne\n\n**Bee**\n\nTwo\n");
  });

  it("numbers explicit steps and keeps heading steps", async () => {
    expect(await md(`<Steps>\n  <Step>Open it.</Step>\n  <Step>Close it.</Step>\n</Steps>`)).toBe(
      "1. Open it.\n2. Close it.\n"
    );
    expect(await md(`<Steps>\n\n### Install\n\nRun it.\n\n</Steps>`)).toBe("### Install\n\nRun it.\n");
  });

  it("lists cards as links with absolute URLs", async () => {
    const out = await md(`<Cards>\n  <Card title="Setup" href="/docs/setup" description="Get going" />\n</Cards>`);
    expect(out).toBe("- [Setup](https://docs.test/docs/setup): Get going\n");
  });

  it("writes file trees as text", async () => {
    const out = await md(
      `<Files>\n  <Folder name="app" defaultOpen>\n    <File name="a.ts" />\n    <File name="b.ts" />\n  </Folder>\n</Files>`
    );
    expect(out).toBe("```text\napp/\n├── a.ts\n└── b.ts\n```\n");
  });

  it("writes type tables as tables", async () => {
    const out = await md(
      `<TypeTable type={{ size: { type: '"sm" | "md"', default: '"md"', description: "How big." }, label: { type: "string", required: true } }} />`
    );
    expect(out).toContain("| `size`             | `\"sm\" \\| \"md\"` | `\"md\"`  | How big.    |");
    expect(out).toContain("`label` (required)");
  });

  it("resolves includes", async () => {
    expect(await md(`<include>./shared.mdx</include>`)).toContain("Shared **setup** text.");
  });

  it("cleans up code blocks", async () => {
    expect(await md("```npm\nnpm i x\n```")).toBe("```bash\nnpm i x\n```\n");
    expect(await md("```ts\nconst a = 1; // [!code highlight]\nold(); // [!code --]\n```")).toBe(
      "```ts\nconst a = 1;\n```\n"
    );
    expect(await md("```ts twoslash title=\"a.ts\"\nconst a = 1;\n//    ^?\n```")).toBe(
      '```ts title="a.ts"\nconst a = 1;\n```\n'
    );
  });

  it("makes root-relative links and images absolute", async () => {
    expect(await md("[Home](/docs) and [here](#x) ![Logo](/logo.png)")).toBe(
      "[Home](https://docs.test/docs) and [here](#x) ![Logo](https://docs.test/logo.png)\n"
    );
  });

  it("drops what only works in the browser and keeps the rest", async () => {
    expect(await md(`import X from "x"\n\n<InlineTOC />\n\nPress <kbd>K</kbd>, at 10:30.`)).toBe(
      "Press `K`, at 10:30.\n"
    );
    expect(await md(`<Unknown>\n\nKept **text**.\n\n</Unknown>`)).toBe("Kept **text**.\n");
  });
});

describe("pageToMarkdown", () => {
  it("starts with the title and description, without repeating the # heading", async () => {
    const out = await pageToMarkdown(
      { title: "Setup", description: "Get going.", content: "# Setup\n\nText.", url: "https://docs.test/docs/setup" },
      "https://docs.test"
    );
    expect(out).toBe("# Setup\n\nSource: https://docs.test/docs/setup\n\n> Get going.\n\nText.\n");
  });

  it("also drops the heading after a leading comment", async () => {
    const out = await pageToMarkdown(
      { title: "Setup", content: "{/* Generated. */}\n\n# Setup\n\nText." },
      "https://docs.test"
    );
    expect(out).toBe("# Setup\n\nText.\n");
  });

  it("keeps code in type table descriptions", async () => {
    const out = await md(`<APIPage document="content/api/notes.openapi.yaml" operation="listNotes" />`);
    expect(out).toContain("The `next` value");
  });

  it("writes API pages as plain Markdown, without the playground", async () => {
    const out = await md(`<APIPage document="content/api/notes.openapi.yaml" operation="getNote" />`);
    expect(out).toContain("**GET** `/notes/{noteId}`");
    expect(out).toContain("## Responses");
    expect(out).toContain("- `title` (`string`, required)");
    expect(out).toContain("(`string<uuid>`, required, read-only)");
    expect(out).not.toContain("APIPlayground");
    expect(out).not.toMatch(/<[A-Z]/);
  });
});
