"use client";

import Link from "next/link";
import { FolioLogo } from "@/components/folio-logo";
import { useI18n, useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";

/** The 404 page, in the language of the root layout it renders in. */
export function NotFoundPage() {
  const t = useT();
  const { docsHref } = useI18n();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-6">
          <FolioLogo />
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex max-w-lg flex-1 flex-col justify-center px-6 py-16"
      >
        <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">
          {t("notFoundTitle")}
        </h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">{t("notFoundText")}</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button nativeButton={false} render={<Link href={docsHref} />}>
            {t("knowledgeBase")}
          </Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
            {t("home")}
          </Button>
        </div>
      </main>
    </div>
  );
}
