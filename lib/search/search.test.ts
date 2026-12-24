import { describe, expect, it } from "vitest";
import { createLoader } from "@/lib/source/loader";
import { memorySource } from "@/lib/source/test-utils";
import { buildSearchIndex } from "./build-index";
import { toDocuments } from "./types";
import { excerpt, highlight, queryTerms } from "./highlight";

const loader = createLoader(
  memorySource({
    "index.mdx": "---\ntitle: Home\ndescription: Start here.\n---\n# Home\n\nIntro text.\n\n## Install\n\nRun the installer.\n\n#### Detail\n\nDeep text.\n\n## Empty\n",
    "wip.mdx": "---\ntitle: WIP\ndraft: true\n---\n## Secret\n\nNot ready.\n",
  })
);

describe("buildSearchIndex", () => {
  const documents = toDocuments(buildSearchIndex(loader.pages));

  it("adds one document per page and per heading", () => {
    expect(documents.map((d) => d.id)).toEqual(["/docs", "/docs#install", "/docs#empty"]);
  });

  it("puts the description and text before the first ## on the page document", () => {
    expect(documents[0]).toMatchObject({
      page: "Home",
      heading: "",
      anchor: "",
      content: "Start here. Intro text.",
    });
  });

  it("keeps #### text with the ## above it", () => {
    expect(documents[1]).toMatchObject({
      heading: "Install",
      anchor: "install",
      content: "Run the installer. Deep text.",
    });
  });

  it("skips draft pages", () => {
    expect(documents.some((d) => d.href === "/docs/wip")).toBe(false);
  });
});

describe("highlight", () => {
  it("marks every term, case-insensitively, longest first", () => {
    expect(highlight("Set up the setup", ["set", "setup"])).toEqual([
      { text: "Set", match: true },
      { text: " up the ", match: false },
      { text: "setup", match: true },
    ]);
  });

  it("escapes regex characters in the query", () => {
    expect(highlight("a.b (c)", queryTerms("a.b (c)"))).toEqual([
      { text: "a", match: true },
      { text: ".", match: false },
      { text: "b", match: true },
      { text: " (", match: false },
      { text: "c", match: true },
      { text: ")", match: false },
    ]);
  });
});

describe("excerpt", () => {
  const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");

  it("returns short text whole", () => {
    expect(excerpt("short", ["x"])).toBe("short");
  });

  it("centres on the first match and marks the cuts", () => {
    const result = excerpt(text, ["word40"], 60);
    expect(result).toContain("word40");
    expect(result.startsWith("…")).toBe(true);
    expect(result.endsWith("…")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(62);
  });
});
