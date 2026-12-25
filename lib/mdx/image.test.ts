import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveImage } from "./remark-image";
import {  } from "./test-utils";

describe("images", () => {
  it("serves images next to the page and keeps others", () => {
    const page = path.join(process.cwd(), "content/docs/writing/page.mdx");
    expect(resolveImage("./shots/a b.png", page).url).toBe("/docs-assets/writing/shots/a%20b.png");
    expect(resolveImage("/logo.png", page)).toEqual({
      file: path.join(process.cwd(), "public/logo.png"),
      url: "/logo.png",
    });
    expect(resolveImage("https://x.dev/a.png", page)).toEqual({ url: "https://x.dev/a.png" });
    expect(() => resolveImage("../../../secret.png", page)).toThrow(/outside content\/docs/);
  });
});
