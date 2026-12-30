import { type ImageText, renderImage } from "./render";

/** `socialImage` for `npm run build:static`, which draws every image once at build time (see ./image.ts). */
export async function socialImage(page: ImageText): Promise<Uint8Array> {
  return renderImage(page);
}
