import { describe, expect, it } from "vitest";
import { extractStructure } from "./pipeline";

describe("headings", () => {
  const ids = (source: string) =>
    extractStructure(source).headings.map((h) => h.id);

  it("collects ## and ### headings with their depth", () => {
    const { headings } = extractStructure(
      "# Title\n\n## Getting Started\n\n### Install the CLI\n\n#### Too deep\n"
    );
    expect(headings).toEqual([
      { id: "getting-started", text: "Getting Started", depth: 2 },
      { id: "install-the-cli", text: "Install the CLI", depth: 3 },
    ]);
  });

  it("uses github-slugger rules for punctuation, code and unicode", () => {
    expect(
      ids(
        "## What's new?\n\n## Use `npm create`\n\n## Café & crème\n\n## C++ / C#\n"
      )
    ).toEqual(["whats-new", "use-npm-create", "café--crème", "c--c"]);
  });

  it("uses plain text for headings with inline markup", () => {
    expect(
      extractStructure("## Use `npm` **now**\n").headings[0].text
    ).toBe("Use npm now");
  });

  it("numbers repeated headings, counting the page title too", () => {
    expect(ids("# Setup\n\n## Setup\n\n## Setup\n")).toEqual([
      "setup-1",
      "setup-2",
    ]);
  });

  it("ignores lines inside code blocks", () => {
    expect(ids("## Real\n\n```md\n## Not a heading\n```\n")).toEqual(["real"]);
  });

  it("finds headings inside MDX components", () => {
    expect(ids('<Callout title="x">\n\n## Inside\n\n</Callout>\n')).toEqual([
      "inside",
    ]);
  });
});

describe("sections", () => {
  it("groups text under the heading before it", () => {
    const { sections } = extractStructure(
      [
        "Intro text.",
        "## Install",
        "Run the **installer**.",
        "- First step",
        "- Second step",
        "```sh\nnpm install\n```",
        "| Key | Value |\n| --- | --- |\n| a | b |",
        '<Callout title="Note">',
        "",
        "Inside a callout.",
        "",
        "</Callout>",
      ].join("\n\n")
    );
    expect(sections).toEqual([
      { heading: null, text: "Intro text." },
      { heading: "install", text: "Run the installer." },
      { heading: "install", text: "First step" },
      { heading: "install", text: "Second step" },
      { heading: "install", text: "Key" },
      { heading: "install", text: "Value" },
      { heading: "install", text: "a" },
      { heading: "install", text: "b" },
      { heading: "install", text: "Inside a callout." },
    ]);
  });

  it("skips imports and exports", () => {
    expect(
      extractStructure('import x from "y"\n\nexport const a = 1\n\nText.\n')
        .sections
    ).toEqual([{ heading: null, text: "Text." }]);
  });
});
