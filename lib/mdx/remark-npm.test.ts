import type { Code, Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";
import { convertNpmCommand, remarkNpm } from "./remark-npm";

const all = (cmd: string) => ({
  pnpm: convertNpmCommand(cmd, "pnpm"),
  yarn: convertNpmCommand(cmd, "yarn"),
  bun: convertNpmCommand(cmd, "bun"),
});

describe("convertNpmCommand", () => {
  it("keeps npm commands as written", () => {
    expect(convertNpmCommand("npm i -D vitest", "npm")).toBe("npm i -D vitest");
  });

  it("converts installs, with dev and global flags", () => {
    expect(all("npm install")).toEqual({ pnpm: "pnpm install", yarn: "yarn", bun: "bun install" });
    expect(all("npm install -D vitest")).toEqual({
      pnpm: "pnpm add -D vitest",
      yarn: "yarn add -D vitest",
      bun: "bun add -d vitest",
    });
    expect(all("npm i --save-dev a b")).toEqual({
      pnpm: "pnpm add -D a b",
      yarn: "yarn add -D a b",
      bun: "bun add -d a b",
    });
    expect(all("npm install -g serve")).toEqual({
      pnpm: "pnpm add -g serve",
      yarn: "yarn global add serve",
      bun: "bun add -g serve",
    });
  });

  it("converts scripts, npx, create and ci", () => {
    expect(all("npm run dev -- --port 4000")).toEqual({
      pnpm: "pnpm dev --port 4000",
      yarn: "yarn dev --port 4000",
      bun: "bun run dev --port 4000",
    });
    expect(all("npx shadcn add button")).toEqual({
      pnpm: "pnpm dlx shadcn add button",
      yarn: "yarn dlx shadcn add button",
      bun: "bunx shadcn add button",
    });
    expect(all("npm create folio@latest my-docs")).toEqual({
      pnpm: "pnpm create folio@latest my-docs",
      yarn: "yarn create folio@latest my-docs",
      bun: "bun create folio@latest my-docs",
    });
    expect(all("npm ci").yarn).toBe("yarn install --immutable");
    expect(all("npm uninstall a").bun).toBe("bun remove a");
  });

  it("converts each line and leaves other commands alone", () => {
    expect(convertNpmCommand("cd app\nnpm install\n  npm run build", "pnpm")).toBe(
      "cd app\npnpm install\n  pnpm build"
    );
  });
});

describe("remarkNpm", () => {
  it("turns an npm block into a CodeGroup with one tab per package manager", () => {
    const processor = unified().use(remarkParse).use(remarkMdx).use(remarkNpm);
    const tree = processor.runSync(processor.parse("```npm\nnpm i zod\n```\n")) as Root;
    const group = tree.children[0] as MdxJsxFlowElement;
    expect(group.type).toBe("mdxJsxFlowElement");
    expect(group.name).toBe("CodeGroup");
    expect(group.attributes).toEqual([
      { type: "mdxJsxAttribute", name: "groupId", value: "package-manager" },
    ]);
    const blocks = group.children as Code[];
    expect(blocks.map((b) => b.meta)).toEqual([
      'title="npm"',
      'title="pnpm"',
      'title="yarn"',
      'title="bun"',
    ]);
    expect(blocks.map((b) => b.value)).toEqual([
      "npm i zod",
      "pnpm add zod",
      "yarn add zod",
      "bun add zod",
    ]);
    expect(blocks.every((b) => b.lang === "bash")).toBe(true);
  });
});
