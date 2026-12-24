import { z } from "zod";

/**
 * `meta.json` sets sidebar titles, order and visibility for the files and
 * folders next to it, keyed by name:
 *
 *   { "setup": { "title": "Setup", "order": 1 }, "drafts": { "hidden": true } }
 *   { "setup": "Setup" }                     // title only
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

export type FolderMeta = {
  entries: Record<string, MetaEntry>;
};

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
