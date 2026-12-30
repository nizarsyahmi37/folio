import { z } from "zod";

/**
 * Frontmatter every page may set. Unknown keys are kept, so sites can add
 * their own fields without touching this schema.
 */
export const frontmatterSchema = z.looseObject({
  title: z.string().optional(),
  description: z.string().optional(),
  /** BCP 47 language tag for this page (WCAG 3.1.1). */
  lang: z.string().optional(),
  /** Set `ads: false` to hide doc ad placements on this page. */
  ads: z.boolean().optional(),
  /** Icon name shown next to the page in navigation. */
  icon: z.string().optional(),
  /** HTTP method of an API reference page, shown as a badge in navigation. */
  method: z.string().optional(),
  /** Wide layout without the table of contents column. */
  full: z.boolean().optional(),
  /** Set `toc: false` to hide the table of contents. */
  toc: z.boolean().optional(),
  /** Work in progress: shown in development and in draft mode only. */
  draft: z.boolean().optional(),
  keywords: z.array(z.string()).optional(),
  /** Social preview image URL or path. */
  image: z.string().optional(),
  /** Who may read the page: `public`, `signed-in`, a role or a list of roles (see lib/source/access.ts). */
  access: z.union([z.string(), z.array(z.string())]).optional(),
  /** Accessibility checks to skip on this page, by rule id (see lib/mdx/content-a11y.ts). */
  a11yIgnore: z.array(z.string()).optional(),
});

export type DocFrontmatter = z.infer<typeof frontmatterSchema>;

/** Validates frontmatter and names the file and field when it is wrong. */
export function parseFrontmatter(data: unknown, file: string): DocFrontmatter {
  const result = frontmatterSchema.safeParse(data ?? {});
  if (result.success) return result.data;

  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid frontmatter in ${file}:\n${problems}`);
}
