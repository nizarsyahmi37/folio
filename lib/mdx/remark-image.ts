import fs from "node:fs";
import path from "node:path";
import { imageSize } from "image-size";
import type { Image, Root } from "mdast";
import type { MdxJsxAttribute, MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { contentDir } from "@/lib/source/root";

export const CONTENT_ASSET_PREFIX = "/docs-assets";

/**
 * Content folders whose images are served, and the route serving each. The
 * docs folder is content/docs, or the snapshot of another content source.
 */
export const ASSET_ROOTS: { readonly dir: string; prefix: string }[] = [
  {
    get dir() {
      return contentDir();
    },
    prefix: CONTENT_ASSET_PREFIX,
  },
  { dir: path.join(process.cwd(), "content/blog"), prefix: "/blog-assets" },
  { dir: path.join(process.cwd(), "content/changelog"), prefix: "/changelog-assets" },
];
export const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]);

type Size = { width: number; height: number };
const remoteSizes = new Map<string, Promise<Size | null>>();

function isRemote(src: string) {
  return /^https?:\/\//.test(src);
}

function sizeOfFile(file: string): Size | null {
  try {
    const { width, height } = imageSize(fs.readFileSync(file));
    return width && height ? { width, height } : null;
  } catch {
    return null;
  }
}

async function fetchSize(src: string): Promise<Size | null> {
  try {
    const response = await fetch(src, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const { width, height } = imageSize(new Uint8Array(await response.arrayBuffer()));
    return width && height ? { width, height } : null;
  } catch {
    // Offline builds still work; the image just renders without a size.
    return null;
  }
}

/**
 * Where an image's file is and the URL to serve it from. `./a.png` and
 * `../a.png` are next to the page, `/a.png` is in `public/`.
 */
export function resolveImage(src: string, page?: string): { file?: string; url: string } {
  if (isRemote(src) || src.startsWith("data:") || src.startsWith("//")) return { url: src };
  if (src.startsWith("/")) return { file: path.join(process.cwd(), "public", decodeURI(src)), url: src };
  if (!page) return { url: src };
  const file = path.resolve(path.dirname(page), decodeURI(src.split(/[?#]/)[0]));
  // An image must sit in the same content folder as its page.
  const root = ASSET_ROOTS.find(({ dir }) => path.resolve(page).startsWith(dir + path.sep));
  const rel = root ? path.relative(root.dir, file) : "..";
  if (!root || rel.startsWith("..") || path.isAbsolute(rel)) {
    const folder = root ? path.relative(process.cwd(), root.dir) : "the content folders";
    throw new Error(`${page}: image ${src} is outside ${folder}`);
  }
  return { file, url: `${root.prefix}/${rel.split(path.sep).map(encodeURIComponent).join("/")}` };
}

async function measure(src: string, page?: string) {
  const { file, url } = resolveImage(src, page);
  if (file) return { url, size: sizeOfFile(file) };
  if (!isRemote(url)) return { url, size: null };
  let pending = remoteSizes.get(url);
  if (!pending) remoteSizes.set(url, (pending = fetchSize(url)));
  return { url, size: await pending };
}

function setAttr(node: MdxJsxFlowElement | MdxJsxTextElement, name: string, value: string) {
  const attr = node.attributes.find(
    (a): a is MdxJsxAttribute => a.type === "mdxJsxAttribute" && a.name === name
  );
  if (attr) attr.value = value;
  else node.attributes.push({ type: "mdxJsxAttribute", name, value });
}

function getAttr(node: MdxJsxFlowElement | MdxJsxTextElement, name: string) {
  const attr = node.attributes.find(
    (a): a is MdxJsxAttribute => a.type === "mdxJsxAttribute" && a.name === name
  );
  return typeof attr?.value === "string" ? attr.value : undefined;
}

/**
 * Gives every image its width and height at build time, so the page does
 * not shift as images load, and serves images that sit next to the page.
 * Covers markdown images, `<img>` and `<FolioImage>`. Sizes already
 * written are kept.
 */
export function remarkImage() {
  return async (tree: Root, file: VFile) => {
    const jobs: Promise<void>[] = [];

    visit(tree, "image", (node: Image) => {
      jobs.push(
        measure(node.url, file.path).then(({ url, size }) => {
          node.url = url;
          if (!size) return;
          const props = ((node.data ??= {}).hProperties ??= {}) as Record<string, unknown>;
          props.width ??= size.width;
          props.height ??= size.height;
        })
      );
    });

    visit(tree, (node) => {
      if (node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") return;
      const element = node as MdxJsxFlowElement | MdxJsxTextElement;
      if (element.name !== "img" && element.name !== "FolioImage") return;
      const src = getAttr(element, "src");
      if (!src) return;
      jobs.push(
        measure(src, file.path).then(({ url, size }) => {
          setAttr(element, "src", url);
          if (!size || getAttr(element, "width") || getAttr(element, "height")) return;
          setAttr(element, "width", String(size.width));
          setAttr(element, "height", String(size.height));
        })
      );
    });

    await Promise.all(jobs);
  };
}
