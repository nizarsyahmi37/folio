import { cacheLife, cacheTag } from "next/cache";
import { CONTENT_TAG } from "@/lib/source/refresh";
import { type ImageText, renderImage } from "./render";

/**
 * A page's social image, drawn the first time someone asks for it and kept
 * until its text changes (the text is the cache key) or the content is
 * revalidated (`POST /api/revalidate`).
 */
export async function socialImage(page: ImageText): Promise<Uint8Array> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("max");
  return renderImage(page);
}
