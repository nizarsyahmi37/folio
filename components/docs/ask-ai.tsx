"use client";

import { Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useI18n, useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// The chat (and its Markdown renderer) loads when the panel first opens.
function Loading() {
  const t = useT();
  return <p className="px-4 text-muted-foreground">{t("loading")}</p>;
}

const AskAiPanel = dynamic(() => import("./ask-ai-panel"), { loading: Loading });

/** Header button that opens the Ask AI panel. */
export function AskAi({ baseUrl }: { baseUrl: string }) {
  const t = useT();
  const { dir } = useI18n();
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="ghost" size="sm">
            <Sparkles aria-hidden />
            <span className="sr-only sm:not-sr-only">{t("askAi")}</span>
          </Button>
        }
      />
      <SheetContent side={dir === "rtl" ? "left" : "right"} closeLabel={t("close")} className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="text-start">
          <SheetTitle className="font-serif font-medium">{t("askAi")}</SheetTitle>
          <SheetDescription>{t("askAiDescription")}</SheetDescription>
        </SheetHeader>
        <AskAiPanel baseUrl={baseUrl} />
      </SheetContent>
    </Sheet>
  );
}
