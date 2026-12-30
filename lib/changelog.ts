import path from "node:path";
import type { z } from "zod";
import { cachedCollection, readCollection, type Entry } from "@/lib/collections/collection";
import { entrySchema } from "@/lib/collections/schema";

export type ChangelogEntry = Entry<z.output<typeof entrySchema>> & {
  /** `#<slug>` on the changelog page. */
  id: string;
  href: string;
  date: Date;
};

/** The folder changelog entries are read from. */
export const CHANGELOG_DIR = path.join(process.cwd(), "content/changelog");

/** An entry from its file: its anchor on the changelog page and its date. */
export function toChangelogEntry(entry: Entry<z.output<typeof entrySchema>>): ChangelogEntry {
  return { ...entry, id: entry.slug, href: `/changelog#${entry.slug}`, date: entry.frontmatter.date };
}

const allEntries = cachedCollection(() =>
  readCollection(CHANGELOG_DIR, entrySchema)
    .map(toChangelogEntry)
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.slug.localeCompare(a.slug))
);

/** Published changelog entries, newest first. */
export function getChangelog(): ChangelogEntry[] {
  return allEntries().filter((entry) => !entry.frontmatter.draft);
}
