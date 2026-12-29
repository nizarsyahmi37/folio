import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildRegistryIndex, buildRegistryItem, readRegistry, type RegistryEntry } from "./registry";

const registry = readRegistry();
const byName = new Map(registry.items.map((item) => [item.name, item]));
/** Packages every Next.js project already has. */
const PROVIDED = new Set(["react", "react-dom", "next"]);

function closure(item: RegistryEntry, seen = new Set<string>()): RegistryEntry[] {
  if (seen.has(item.name)) return [];
  seen.add(item.name);
  return [
    item,
    ...(item.registryDependencies ?? []).flatMap((dep) => {
      const own = byName.get(dep);
      return own ? closure(own, seen) : [];
    }),
  ];
}

function imports(file: string): string[] {
  const source = fs.readFileSync(file, "utf8");
  return [...source.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+"([^"]+)"/gm)].map((m) => m[1]);
}

function resolveLocal(spec: string, from: string): string | undefined {
  const base = spec.startsWith("@/") ? spec.slice(2) : path.join(path.dirname(from), spec);
  return [".ts", ".tsx", "/index.ts", "/index.tsx"].map((ext) => path.normalize(base + ext)).find((f) => fs.existsSync(f));
}

function packageName(spec: string): string {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

describe("registry.json", () => {
  it("has unique item names", () => {
    expect(new Set(byName.keys()).size).toBe(registry.items.length);
  });

  for (const item of registry.items) {
    it(`${item.name}: every import is shipped or declared`, () => {
      const items = closure(item);
      const files = new Set(items.flatMap((i) => i.files.map((f) => path.normalize(f.path))));
      const deps = new Set(items.flatMap((i) => i.dependencies ?? []));
      const shadcn = new Set(items.flatMap((i) => (i.registryDependencies ?? []).filter((d) => !byName.has(d))));
      const problems: string[] = [];
      for (const dep of item.registryDependencies ?? []) {
        if (!byName.has(dep) && dep !== "utils") problems.push(`unknown registry dependency ${dep}`);
      }
      for (const file of item.files) {
        expect(fs.existsSync(file.path), file.path).toBe(true);
        for (const spec of imports(file.path)) {
          if (spec === "@/lib/utils") {
            if (!shadcn.has("utils")) problems.push(`${file.path}: imports @/lib/utils without the "utils" dependency`);
          } else if (spec.startsWith("@/") || spec.startsWith(".")) {
            const target = resolveLocal(spec, file.path);
            if (!target || !files.has(target)) problems.push(`${file.path}: ${spec} is not in the item or its registry dependencies`);
          } else if (!spec.startsWith("node:") && !PROVIDED.has(packageName(spec)) && !deps.has(packageName(spec))) {
            problems.push(`${file.path}: ${packageName(spec)} is not in dependencies`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }

  it("builds every item with contents, CSS and absolute dependency URLs", () => {
    for (const { name } of registry.items) {
      const item = buildRegistryItem(name, "https://docs.example.com/")!;
      expect(item.files.every((f) => f.content.length > 0 && f.target)).toBe(true);
      for (const dep of item.registryDependencies ?? []) {
        expect(dep === "utils" || dep.startsWith("https://docs.example.com/r/")).toBe(true);
      }
    }
    const callout = buildRegistryItem("callout", "https://docs.example.com")!;
    expect(callout.cssVars?.theme?.["color-callout-tip"]).toBe("var(--callout-tip)");
    expect(callout.cssVars?.light?.["callout-tip"]).toMatch(/^oklch\(/);
    expect(callout.cssVars?.dark?.["callout-tip"]).toMatch(/^oklch\(/);
    const steps = buildRegistryItem("steps", "https://docs.example.com")!;
    expect(steps.css?.["@layer components"][".folio-step::before"]?.content).toBe("counter(step)");
    expect(steps.css?.["@layer components"][".folio-steps"]?.["counter-reset"]).toBe("step");
    expect(buildRegistryItem("missing", "https://docs.example.com")).toBeUndefined();
  });

  it("lists items without contents in the index", () => {
    const index = buildRegistryIndex("https://docs.example.com");
    expect(index.items.map((i) => i.name)).toEqual(registry.items.map((i) => i.name));
    expect(JSON.stringify(index)).not.toContain('"content"');
    expect(JSON.stringify(index)).not.toContain("cssTokens");
  });
});
