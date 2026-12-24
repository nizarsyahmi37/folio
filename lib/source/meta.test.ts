import { describe, expect, it } from "vitest";
import { parseMeta, parsePagesItem } from "./meta";

describe("parsePagesItem", () => {
  it("reads names, rest, separators and links", () => {
    expect(parsePagesItem("setup")).toEqual({ type: "name", name: "setup" });
    expect(parsePagesItem("...")).toEqual({ type: "rest" });
    expect(parsePagesItem("---Advanced---")).toEqual({
      type: "separator",
      title: "Advanced",
    });
    expect(parsePagesItem("---")).toEqual({ type: "separator", title: "" });
    expect(parsePagesItem("------")).toEqual({ type: "separator", title: "" });
    expect(parsePagesItem("[Docs](https://x.dev)")).toEqual({
      type: "link",
      title: "Docs",
      href: "https://x.dev",
    });
  });
});

describe("parseMeta", () => {
  it("keeps the per-child entry format", () => {
    expect(
      parseMeta(
        JSON.stringify({ a: { title: "A", order: 1 }, b: "B", c: { hidden: true } }),
        "meta.json"
      )
    ).toEqual({
      entries: { a: { title: "A", order: 1 }, b: "B", c: { hidden: true } },
    });
  });

  it("reads folder settings by value type", () => {
    const meta = parseMeta(
      JSON.stringify({
        title: "Guides",
        root: true,
        defaultOpen: false,
        icon: "book",
        pages: ["a"],
        a: "First",
      }),
      "meta.json"
    );
    expect(meta).toEqual({
      title: "Guides",
      root: true,
      defaultOpen: false,
      icon: "book",
      pages: [{ type: "name", name: "a" }],
      entries: { a: "First" },
    });
  });

  it("treats an object under a setting name as a child entry", () => {
    expect(
      parseMeta(JSON.stringify({ title: { title: "Title page" } }), "meta.json")
    ).toEqual({ entries: { title: { title: "Title page" } } });
  });

  it("reports every invalid key with the file name", () => {
    expect(() =>
      parseMeta(
        JSON.stringify({ a: 1, b: { order: "first" }, pages: [1] }),
        "docs/meta.json"
      )
    ).toThrow(/Invalid docs\/meta\.json:\n {2}- a:.*\n {2}- b:.*\n {2}- pages:/);
  });

  it("rejects JSON that is not an object", () => {
    expect(() => parseMeta("[]", "meta.json")).toThrow(/expected an object/);
  });
});
