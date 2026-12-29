import { describe, expect, it } from "vitest";
import { splitFrontmatter } from "./frontmatter";

describe("splitFrontmatter", () => {
  it("splits YAML frontmatter from the content", () => {
    expect(splitFrontmatter("---\ntitle: Setup\ntags: [a, b]\n---\n# Setup\n")).toEqual({
      data: { title: "Setup", tags: ["a", "b"] },
      content: "# Setup\n",
    });
    expect(splitFrontmatter("---\r\ntitle: A\r\n---\r\nBody").content).toBe("Body");
    expect(splitFrontmatter("\uFEFF---\ntitle: A\n---\nBody").data).toEqual({ title: "A" });
  });

  it("reads dates as dates", () => {
    expect(splitFrontmatter("---\ndate: 2026-12-25\n---\n").data.date).toEqual(new Date("2026-12-25T00:00:00Z"));
  });

  it("leaves pages without frontmatter alone", () => {
    expect(splitFrontmatter("# Hi\n\n---\n\nText")).toEqual({ data: {}, content: "# Hi\n\n---\n\nText" });
    expect(splitFrontmatter("---\n\nText").data).toEqual({});
    expect(splitFrontmatter("---\n---\nBody")).toEqual({ data: {}, content: "Body" });
  });

  it("never runs JavaScript frontmatter", () => {
    const evil = "---js\n{ title: (globalThis.hacked = true, 'x') }\n---\nBody";
    expect(() => splitFrontmatter(evil, "evil.mdx")).toThrow(/evil\.mdx: frontmatter must be YAML, not js/);
    expect((globalThis as { hacked?: boolean }).hacked).toBeUndefined();
    expect(() => splitFrontmatter("---javascript\n{}\n---\n")).toThrow(/YAML/);
    expect(splitFrontmatter("---yaml\ntitle: A\n---\n").data).toEqual({ title: "A" });
  });

  it("names the file when the YAML is invalid", () => {
    expect(() => splitFrontmatter("---\ntitle: [\n---\n", "bad.mdx")).toThrow(/bad\.mdx: invalid frontmatter/);
    expect(() => splitFrontmatter("---\n- a\n---\n", "list.mdx")).toThrow(/list\.mdx/);
  });
});
