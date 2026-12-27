// The blog post, as built by `next build` (see post-page.tsx).
export { default, generateMetadata, generateStaticParams } from "./post-page";

// Static, so an unknown URL is a real 404 rather than a streamed 200.
export const ensureStatic = "navigation";
