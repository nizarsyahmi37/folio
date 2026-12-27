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

const CHANGELOG_DIR = path.join(process.cwd(), "content/changelog");

const allEntries = cachedCollection(() =>
  readCollection(CHANGELOG_DIR, entrySchema)
    .map((entry) => ({
      ...entry,
      id: entry.slug,
      href: `/changelog#${entry.slug}`,
      date: entry.frontmatter.date,
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.slug.localeCompare(a.slug))
);

/** Published changelog entries, newest first. */
export function getChangelog(): ChangelogEntry[] {
  return allEntries().filter((entry) => !entry.frontmatter.draft);
}
