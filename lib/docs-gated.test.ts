import { describe, expect, it } from "vitest";
import { canServeGated, gatedHref, gatedRewrite } from "./docs-gated";

describe("gated docs", () => {
  it("maps docs URLs to the gated route", () => {
    expect(gatedHref("/docs")).toBe("/docs-gated");
    expect(gatedHref("/docs/internal/runbook")).toBe("/docs-gated/internal/runbook");
    expect(gatedHref("/blog/post")).toBe("/blog/post");
  });

  it("rewrites nothing while sign-in and draft mode are off", () => {
    expect(canServeGated()).toBe(false);
    expect(gatedRewrite("/docs/anything")).toBeNull();
  });
});
