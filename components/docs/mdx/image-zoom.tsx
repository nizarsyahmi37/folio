"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/components/i18n-provider";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

/**
 * Wraps an image in a button that shows it full size in a dialog. Esc, the
 * close button or a click outside closes it; the dialog image keeps the
 * same alt text. Fades are dropped for reduced motion.
 */
export function ImageZoom({
  src,
  alt,
  children,
}: {
  src: string;
  alt: string;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className={cn(focusRing, "inline-block max-w-full cursor-zoom-in rounded-md align-top")}
        aria-label={alt ? t("enlargeImageOf", { alt }) : t("enlargeImage")}
      >
        {children}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/70 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed inset-0 z-50 flex items-center justify-center p-4 outline-none transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none sm:p-10">
          <Dialog.Title className="sr-only">{alt || t("image")}</Dialog.Title>
          <Dialog.Close
            className="absolute inset-0 cursor-zoom-out"
            aria-label={t("closeImage")}
            tabIndex={-1}
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- the original file, full size */}
          <img
            src={src}
            alt={alt}
            className="relative max-h-full max-w-full rounded-md bg-background object-contain shadow-2xl"
          />
          <Dialog.Close
            className={cn(
              focusRing,
              "absolute top-4 end-4 inline-flex size-11 items-center justify-center rounded-full bg-background text-foreground shadow"
            )}
            aria-label={t("closeImage")}
          >
            <X aria-hidden className="size-5" />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
