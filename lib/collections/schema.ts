import { z } from "zod";

/** `2026-12-26` or a full ISO date, as a `Date`. */
const date = z.union([z.string(), z.date()]).transform((value, ctx) => {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    ctx.addIssue({ code: "custom", message: "Expected a date such as 2026-12-26" });
    return z.NEVER;
  }
  return parsed;
});

/** One name, or a list of names. */
const names = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : [value]));

/** Frontmatter of a blog post in content/blog. */
export const postSchema = z.looseObject({
  title: z.string(),
  description: z.string().optional(),
  date,
  /** `author: Ada` or `authors: [Ada, Grace]`. */
  author: names.optional(),
  authors: names.optional(),
  tags: z.array(z.string()).optional(),
  /** Social preview image URL or path. */
  image: z.string().optional(),
  /** Left out of the list, feeds and sitemap; the page is still built. */
  draft: z.boolean().optional(),
  lang: z.string().optional(),
});

/** Frontmatter of a changelog entry in content/changelog. */
export const entrySchema = z.looseObject({
  title: z.string(),
  description: z.string().optional(),
  date,
  /** A version such as `1.2.0`, shown next to the title. */
  version: z.string().optional(),
  draft: z.boolean().optional(),
});

/** Validates frontmatter against `schema`, naming the file and fields when it is wrong. */
export function parseWith<T extends z.ZodType>(schema: T, data: unknown, file: string): z.output<T> {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid frontmatter in ${file}:\n${problems}`);
}
