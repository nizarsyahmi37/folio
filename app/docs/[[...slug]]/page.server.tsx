// The docs page, as built by `next build` (see doc-page.tsx).
export { default, generateMetadata, generateStaticParams } from "./doc-page";

// Docs are fully static. For a URL not returned by generateStaticParams,
// the first request waits for the complete static render instead of
// streaming the shell with HTTP 200, so notFound() yields a real 404.
export const ensureStatic = "navigation";
