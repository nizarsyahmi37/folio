import type { Code, Root, RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";

export const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

/** Shared by every package-manager group, so one choice applies to all. */
export const PACKAGE_MANAGER_GROUP = "package-manager";

const INSTALL = new Set(["install", "i", "add"]);
const DEV_FLAGS = new Set(["-D", "--save-dev"]);

function convertLine(line: string, pm: PackageManager): string {
  const indent = /^\s*/.exec(line)?.[0] ?? "";
  const words = line.trim().split(/\s+/);
  const [cmd, sub, ...rest] = words;
  if (pm === "npm" || !cmd) return line;

  const out = (parts: (string | undefined)[]) =>
    indent + parts.filter((p) => p !== undefined && p !== "").join(" ");

  if (cmd === "npx") {
    const runner = { pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx" }[pm];
    return out([runner, ...words.slice(1)]);
  }
  if (cmd !== "npm") return line;

  if (sub === undefined) return out([pm]);

  if (INSTALL.has(sub)) {
    if (rest.length === 0) return out([pm === "yarn" ? "yarn" : `${pm} install`]);
    const flags = rest.map((w) => {
      if (DEV_FLAGS.has(w)) return pm === "bun" ? "-d" : "-D";
      if (w === "-g" || w === "--global") return pm === "yarn" ? undefined : "-g";
      return w;
    });
    const global = rest.some((w) => w === "-g" || w === "--global");
    if (pm === "yarn" && global) return out(["yarn global add", ...flags]);
    return out([pm, "add", ...flags]);
  }

  if (sub === "uninstall" || sub === "remove" || sub === "rm") {
    return out([pm, "remove", ...rest]);
  }

  if (sub === "run" || sub === "run-script") {
    const [script, ...args] = rest;
    const tail = args[0] === "--" ? args.slice(1) : args;
    if (pm === "bun") return out(["bun run", script, ...tail]);
    return out([pm, script, ...tail]);
  }

  if (sub === "create" || sub === "init" || sub === "exec") {
    if (sub === "exec") {
      const runner = { pnpm: "pnpm exec", yarn: "yarn exec", bun: "bunx" }[pm];
      return out([runner, ...rest]);
    }
    return out([pm, sub, ...rest]);
  }

  if (sub === "test" || sub === "start") return out([pm, sub, ...rest]);
  if (sub === "ci") {
    const frozen = {
      pnpm: "pnpm install --frozen-lockfile",
      yarn: "yarn install --immutable",
      bun: "bun install --frozen-lockfile",
    }[pm];
    return out([frozen]);
  }

  return out([pm, sub, ...rest]);
}

/** The same commands for another package manager, line by line. */
export function convertNpmCommand(source: string, pm: PackageManager): string {
  return source
    .split("\n")
    .map((line) => convertLine(line, pm))
    .join("\n");
}

/**
 * Turns ```` ```npm ```` code blocks into a `<CodeGroup>` with npm, pnpm,
 * yarn and bun tabs. The reader's choice is remembered and shared by every
 * such group.
 */
export function remarkNpm() {
  return (tree: Root) => {
    visit(tree, "code", (node: Code, index, parent) => {
      if (node.lang !== "npm" || index === undefined || !parent) return;
      const group: MdxJsxFlowElement = {
        type: "mdxJsxFlowElement",
        name: "CodeGroup",
        attributes: [
          { type: "mdxJsxAttribute", name: "groupId", value: PACKAGE_MANAGER_GROUP },
        ],
        children: PACKAGE_MANAGERS.map(
          (pm): Code => ({
            type: "code",
            lang: "bash",
            meta: `title="${pm}"`,
            value: convertNpmCommand(node.value, pm),
          })
        ),
      };
      // Where it came from, for the editor's preview.
      group.position = node.position;
      parent.children.splice(index, 1, group as RootContent);
    });
  };
}
