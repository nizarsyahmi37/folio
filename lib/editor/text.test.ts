import { describe, expect, it } from "vitest";
import { splitFrontmatter } from "@/lib/frontmatter";
import {
  applyEdit,
  contentLineOffset,
  format,
  imageMarkdown,
  insertBlock,
  lineAndColumn,
  offsetOfLine,
  readFields,
  setField,
} from "./text";

/** Runs `format` on the text between the two `|` marks. */
function run(marked: string, kind: Parameters<typeof format>[3], extra?: Parameters<typeof format>[4]) {
  const start = marked.indexOf("|");
  const end = marked.indexOf("|", start + 1) - 1;
  const text = marked.replaceAll("|", "");
  const edit = format(text, start, end, kind, extra);
  const result = applyEdit(text, edit);
  return { result, selected: result.slice(...edit.select) };
}

describe("formatting", () => {
  it("wraps and unwraps the selection", () => {
    expect(run("a |word| b", "bold")).toEqual({ result: "a **word** b", selected: "word" });
    const bold = "a **word** b";
    expect(applyEdit(bold, format(bold, 4, 8, "bold"))).toBe("a word b");
    expect(run("a || b", "code")).toEqual({ result: "a `code` b", selected: "code" });
    // A triple-click selects the line break too; it stays outside.
    expect(run("|Start here.\n|", "bold").result).toBe("**Start here.**\n");
  });

  it("makes links, selecting the URL to type over", () => {
    expect(run("see |the docs|", "link")).toEqual({ result: "see [the docs](https://)", selected: "https://" });
    expect(run("see ||", "link", { url: "/docs" })).toEqual({ result: "see [link text](/docs)", selected: "link text" });
  });

  it("turns lines into headings, lists and quotes, and back", () => {
    expect(run("|one\ntwo|", "bulleted").result).toBe("- one\n- two");
    expect(run("|one\ntwo|", "numbered").result).toBe("1. one\n2. two");
    expect(run("|- one\n- two|", "bulleted").result).toBe("one\ntwo");
    expect(run("intro\n|Title|\nmore", "heading2").result).toBe("intro\n## Title\nmore");
    expect(run("## |Title|", "heading3").result).toBe("### Title");
  });

  it("puts blocks on their own lines", () => {
    expect(run("text|code|", "codeBlock")).toEqual({ result: "text\n\n```ts\ncode\n```", selected: "code" });
    expect(applyEdit("a\n\nb", insertBlock("a\n\nb", 3, 3, "<Steps />"))).toBe("a\n\n<Steps />\n\nb");
  });

  it("writes image Markdown, empty alt text for decorative images", () => {
    expect(imageMarkdown("/a b.png", "A [chart]")).toBe("![A chart](/a%20b.png)");
    expect(imageMarkdown("/line.png", "")).toBe("![](/line.png)");
  });
});

describe("frontmatter fields", () => {
  const page = "---\ntitle: Setup\nkeywords:\n  - a\n  - b\n---\n\n# Setup\n";

  it("reads the fields, or null when the YAML is broken", () => {
    expect(readFields(page)).toEqual({ title: "Setup", keywords: ["a", "b"] });
    expect(readFields("# No frontmatter")).toEqual({});
    expect(readFields("---\ntitle: [\n---\n")).toBeNull();
  });

  it("changes one field and leaves every other byte alone", () => {
    const next = applyEdit(page, setField(page, "title", "Set up Folio: the basics"));
    expect(next).toBe("---\ntitle: \"Set up Folio: the basics\"\nkeywords:\n  - a\n  - b\n---\n\n# Setup\n");
    expect(splitFrontmatter(next).data.title).toBe("Set up Folio: the basics");
  });

  it("adds, replaces multi-line values, and removes fields", () => {
    const added = applyEdit(page, setField(page, "description", "How to start."));
    expect(added).toBe("---\ntitle: Setup\nkeywords:\n  - a\n  - b\ndescription: How to start.\n---\n\n# Setup\n");
    const drafted = applyEdit(added, setField(added, "draft", true));
    expect(readFields(drafted)).toMatchObject({ draft: true });
    expect(applyEdit(drafted, setField(drafted, "draft", false))).toBe(added);
    expect(applyEdit(page, setField(page, "keywords", undefined))).toBe("---\ntitle: Setup\n---\n\n# Setup\n");
  });

  it("starts a frontmatter block when there is none", () => {
    expect(applyEdit("# Hi\n", setField("# Hi\n", "title", "Hi"))).toBe("---\ntitle: Hi\n---\n\n# Hi\n");
  });
});

describe("lines", () => {
  it("maps content lines to file lines past the frontmatter", () => {
    const page = "---\ntitle: A\n---\n\n# A\n";
    expect(contentLineOffset(page)).toBe(3);
    // Line 2 of the content is line 5 of the file.
    expect(splitFrontmatter(page).content.split("\n")[1]).toBe(page.split("\n")[4]);
    expect(contentLineOffset("# A")).toBe(0);
  });

  it("converts between offsets and lines", () => {
    const text = "one\ntwo\nthree";
    expect(offsetOfLine(text, 3)).toBe(8);
    expect(lineAndColumn(text, 9)).toEqual({ line: 3, column: 2 });
  });
});
