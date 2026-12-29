import { z } from "zod";

/**
 * `meta.json` controls the sidebar for its folder. Two styles work, alone or
 * together:
 *
 * Per-child entries (keyed by file or folder name):
 *   { "setup": { "title": "Setup", "order": 1 }, "drafts": { "hidden": true } }
 *   { "setup": "Setup" }                     // title only
 *
 * Folder settings:
 *   {
 *     "title": "Guides",                     // folder title
 *     "root": true,                          // top-level section (navbar tabs)
 *     "defaultOpen": true,                   // expanded in the sidebar
 *     "icon": "book",
 *     "access": "signed-in",                 // who may read the pages inside (lib/source/access.ts)
 *     "pages": [
 *       "setup",                             // a child by name
 *       "---Advanced---",                    // separator with a label
 *       "---",                               // divider without a label
 *       "...",                               // every other child, sorted
 *       "[GitHub](https://github.com/x/y)"   // link
 *     ]
 *   }
 *
 * With `pages`, children not listed are left out unless `"..."` is present.
 * `title`, `root`, `defaultOpen`, `icon`, `access` and `pages` are folder settings
 * when their value is a string, boolean or array; an object value is still
 * read as a child entry.
 */

const entrySchema = z.union([
  z.string(),
  z.object({
    title: z.string().optional(),
    order: z.number().optional(),
    hidden: z.boolean().optional(),
  }),
]);

export type MetaEntry = z.infer<typeof entrySchema>;

export type PagesItem =
  | { type: "name"; name: string }
  | { type: "rest" }
  | { type: "separator"; title: string }
  | { type: "link"; title: string; href: string };

export type FolderMeta = {
  title?: string;
  root?: boolean;
  defaultOpen?: boolean;
  icon?: string;
  access?: string | string[];
  pages?: PagesItem[];
  entries: Record<string, MetaEntry>;
};

const SETTINGS: Record<string, (value: unknown) => boolean> = {
  title: (v) => typeof v === "string",
  icon: (v) => typeof v === "string",
  root: (v) => typeof v === "boolean",
  defaultOpen: (v) => typeof v === "boolean",
  pages: (v) => Array.isArray(v),
  access: (v) => typeof v === "string" || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string")),
};

export function parsePagesItem(item: string): PagesItem {
  if (item === "...") return { type: "rest" };
  if (item === "---") return { type: "separator", title: "" };
  const separator = /^---(.*)---$/.exec(item);
  if (separator) return { type: "separator", title: separator[1].trim() };
  const link = /^\[(.+)\]\((.+)\)$/.exec(item);
  if (link) return { type: "link", title: link[1], href: link[2] };
  return { type: "name", name: item };
}

/** Parses a meta.json file; throws with the file name when it is invalid. */
export function parseMeta(raw: string, file: string): FolderMeta {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${(error as Error).message}`);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error(`Invalid ${file}: expected an object`);
  }

  const meta: FolderMeta = { entries: {} };
  const problems: string[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (SETTINGS[key]?.(value)) {
      if (key === "pages") {
        const pages = value as unknown[];
        if (!pages.every((p) => typeof p === "string")) {
          problems.push(`pages: every item must be a string`);
          continue;
        }
        meta.pages = (pages as string[]).map(parsePagesItem);
      } else {
        (meta as Record<string, unknown>)[key] = value;
      }
      continue;
    }

    const entry = entrySchema.safeParse(value);
    if (entry.success) {
      meta.entries[key] = entry.data;
    } else {
      problems.push(
        `${key}: expected a title string or { title, order, hidden }`
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid ${file}:\n${problems.map((p) => `  - ${p}`).join("\n")}`
    );
  }
  return meta;
}
