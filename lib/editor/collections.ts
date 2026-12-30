// The content the editor edits, shared by its server and browser code.

export type Collection = "docs" | "blog" | "changelog";

export const COLLECTIONS: { name: Collection; label: string; heading: string; folder: string; placeholder: string }[] = [
  { name: "docs", label: "Docs page", heading: "Docs pages", folder: "content/docs", placeholder: "guides/my-page.mdx" },
  { name: "blog", label: "Blog post", heading: "Blog posts", folder: "content/blog", placeholder: "my-post.mdx" },
  { name: "changelog", label: "Changelog entry", heading: "Changelog entries", folder: "content/changelog", placeholder: "1-0-0.mdx" },
];
