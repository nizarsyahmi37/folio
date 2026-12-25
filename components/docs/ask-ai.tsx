"use client";

import { Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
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
const AskAiPanel = dynamic(() => import("./ask-ai-panel"), {
  loading: () => <p className="px-4 text-muted-foreground">Loading…</p>,
});

/** Header button that opens the Ask AI panel. */
export function AskAi({ baseUrl }: { baseUrl: string }) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="ghost" size="sm">
            <Sparkles aria-hidden />
            <span className="sr-only sm:not-sr-only">Ask AI</span>
          </Button>
        }
      />
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="text-left">
          <SheetTitle className="font-serif font-medium">Ask AI</SheetTitle>
          <SheetDescription>Questions about these docs, answered from their pages.</SheetDescription>
        </SheetHeader>
        <AskAiPanel baseUrl={baseUrl} />
      </SheetContent>
    </Sheet>
  );
}
