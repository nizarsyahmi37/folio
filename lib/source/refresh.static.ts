/** The tag on pulled content (see ./refresh.ts). */
export const CONTENT_TAG = "folio-content";

/**
 * `freshContent` for `npm run build:static`: a static export has no server
 * to refresh on, so the content is the snapshot from `npm run sync:content`.
 */
export async function freshContent(): Promise<void> {}
