import { describe, expect, it } from "vitest";
import { localPath, matchesSecret } from "./secret";

describe("matchesSecret", () => {
  it("needs both values and an exact match", () => {
    expect(matchesSecret("abc", "abc")).toBe(true);
    expect(matchesSecret("abd", "abc")).toBe(false);
    expect(matchesSecret("abc", undefined)).toBe(false);
    expect(matchesSecret(null, "abc")).toBe(false);
    expect(matchesSecret("", "")).toBe(false);
  });
});

describe("localPath", () => {
  it("keeps paths on this site", () => {
    expect(localPath("/docs/a?x=1#b")).toBe("/docs/a?x=1#b");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "docs", "/a\nb", null])("refuses %j", (value) => {
    expect(localPath(value)).toBe("/docs");
  });
});
