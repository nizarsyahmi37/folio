import NextImage from "next/image";
import type { ComponentPropsWithoutRef } from "react";
import { ImageZoom } from "@/components/docs/mdx/image-zoom";
import { booleanProp, numberProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";

export type DocImageProps = Omit<ComponentPropsWithoutRef<"img">, "width" | "height" | "src"> & {
  src?: string;
  width?: number | string;
  height?: number | string;
  /** Click to enlarge. On unless `zoom={false}`. */
  zoom?: boolean | string;
};

/**
 * Every image in a page. Local images with a known size (`remarkImage`
 * measures them at build) go through `next/image`; others render as
 * `<img>` with their size, so nothing shifts as they load.
 */
export function DocImage({ src, alt = "", width, height, zoom, className, ...props }: DocImageProps) {
  if (!src) return null;
  const w = numberProp(width, 0) || undefined;
  const h = numberProp(height, 0) || undefined;
  const classes = cn("h-auto max-w-full rounded-md border border-border", className);

  const image =
    src.startsWith("/") && !src.startsWith("//") && w && h ? (
      <NextImage
        src={src}
        alt={alt}
        width={w}
        height={h}
        sizes="(min-width: 768px) 70ch, 100vw"
        className={classes}
        unoptimized={src.endsWith(".svg")}
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element -- remote or unsized images
      <img src={src} alt={alt} width={w} height={h} loading="lazy" decoding="async" className={classes} {...props} />
    );

  if (zoom !== undefined && !booleanProp(zoom)) return image;
  return (
    <ImageZoom src={src} alt={alt}>
      {image}
    </ImageZoom>
  );
}
