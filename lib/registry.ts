import fs from "node:fs";
import path from "node:path";

/**
 * Folio's components as a shadcn registry (https://ui.shadcn.com/docs/registry).
 * registry.json lists the items and their files; `/r/<name>.json` serves
 * each item with the files' contents, so a site can run
 *
 *   npx shadcn add https://your-site/r/callout.json
 *
 * and own the component. Files keep Folio's paths (`target`), so their
 * `@/…` imports work in a project whose `@/` alias is its root.
 */

export type RegistryFile = {
  path: string;
  type: string;
  target?: string;
};

export type RegistryEntry = {
  name: string;
  type: string;
  title?: string;
  description?: string;
  dependencies?: string[];
  registryDependencies?: string[];
  files: RegistryFile[];
  meta?: {
    /** Theme tokens the item reads, copied from app/globals.css as cssVars. */
    cssTokens?: string[];
    /** Rules the item needs, copied from app/globals.css (`@layer components`). */
    cssRules?: string[];
  };
};

export type Registry = {
  $schema?: string;
  name: string;
  homepage: string;
  items: RegistryEntry[];
};

export type RegistryItem = Omit<RegistryEntry, "meta" | "files"> & {
  $schema: string;
  files: (RegistryFile & { content: string })[];
  cssVars?: { theme?: Record<string, string>; light?: Record<string, string>; dark?: Record<string, string> };
  css?: Record<string, Record<string, Record<string, string>>>;
};

const ITEM_SCHEMA = "https://ui.shadcn.com/schema/registry-item.json";

function readFile(file: string): string {
  // Read at build time; next.config.ts traces these files for /r.
  return fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ process.cwd(), file), "utf8");
}

export function readRegistry(): Registry {
  return JSON.parse(readFile("registry.json")) as Registry;
}

export function registryItemNames(registry: Registry = readRegistry()): string[] {
  return registry.items.map((item) => item.name);
}

/** The declarations of the first rule for `selector` in `css`. */
function ruleBody(css: string, selector: string): Record<string, string> | undefined {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*");
  const match = new RegExp(`(?:^|[\\n}])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) return undefined;
  const declarations: Record<string, string> = {};
  for (const part of match[1].replace(/\/\*[\s\S]*?\*\//g, "").split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const prop = part.slice(0, colon).trim();
    const value = part.slice(colon + 1).trim();
    if (prop && value) declarations[prop] = value;
  }
  return declarations;
}

function token(css: string, block: ":root" | ".dark", name: string): string | undefined {
  return ruleBody(css, block)?.[`--${name}`];
}

/** An item from registry.json in shadcn's registry-item format, with file contents. */
export function buildRegistryItem(name: string, baseUrl: string, registry: Registry = readRegistry()): RegistryItem | undefined {
  const entry = registry.items.find((item) => item.name === name);
  if (!entry) return undefined;
  const own = new Set(registryItemNames(registry));
  const base = baseUrl.replace(/\/+$/, "");
  const { meta, files, ...rest } = entry;

  const item: RegistryItem = {
    $schema: ITEM_SCHEMA,
    ...rest,
    registryDependencies: entry.registryDependencies?.map((dep) => (own.has(dep) ? `${base}/r/${dep}.json` : dep)),
    files: files.map((file) => ({ ...file, target: file.target ?? file.path, content: readFile(file.path) })),
  };
  if (!item.registryDependencies?.length) delete item.registryDependencies;

  if (meta?.cssTokens?.length || meta?.cssRules?.length) {
    const css = readFile("app/globals.css");
    if (meta.cssTokens?.length) {
      const theme: Record<string, string> = {};
      const light: Record<string, string> = {};
      const dark: Record<string, string> = {};
      for (const name of meta.cssTokens) {
        const lightValue = token(css, ":root", name);
        const darkValue = token(css, ".dark", name);
        if (!lightValue || !darkValue) throw new Error(`registry.json: --${name} is not in app/globals.css`);
        theme[`color-${name}`] = `var(--${name})`;
        light[name] = lightValue;
        dark[name] = darkValue;
      }
      item.cssVars = { theme, light, dark };
    }
    if (meta.cssRules?.length) {
      const rules: Record<string, Record<string, string>> = {};
      for (const selector of meta.cssRules) {
        const body = ruleBody(css, selector);
        if (!body) throw new Error(`registry.json: no rule for "${selector}" in app/globals.css`);
        rules[selector] = body;
      }
      item.css = { "@layer components": rules };
    }
  }
  return item;
}

/** `/r/registry.json`: the registry's items without file contents. */
export function buildRegistryIndex(baseUrl: string, registry: Registry = readRegistry()) {
  const own = new Set(registryItemNames(registry));
  const base = baseUrl.replace(/\/+$/, "");
  return {
    $schema: "https://ui.shadcn.com/schema/registry.json",
    name: registry.name,
    homepage: registry.homepage,
    items: registry.items.map((entry) => {
      const item = { ...entry };
      delete item.meta;
      return {
      ...item,
      registryDependencies: item.registryDependencies?.map((dep) => (own.has(dep) ? `${base}/r/${dep}.json` : dep)),
      files: item.files.map((file) => ({ ...file, target: file.target ?? file.path })),
      };
    }),
  };
}
