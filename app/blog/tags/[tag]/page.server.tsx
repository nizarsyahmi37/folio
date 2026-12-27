// The tag page, as built by `next build` (see tag-page.tsx).
export { default, generateMetadata, generateStaticParams } from "./tag-page";

// Static, so an unknown URL is a real 404 rather than a streamed 200.
export const ensureStatic = "navigation";
