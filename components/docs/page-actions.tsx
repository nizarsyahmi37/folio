"use client";

import { Check, ChevronDown, Copy, ExternalLink, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Chat apps that open with a prompt from the URL. */
const OPEN_IN = [
  { name: "ChatGPT", url: (q: string) => `https://chatgpt.com/?hints=search&q=${q}` },
  { name: "Claude", url: (q: string) => `https://claude.ai/new?q=${q}` },
  { name: "Cursor", url: (q: string) => `https://cursor.com/link/prompt?text=${q}` },
  { name: "Scira AI", url: (q: string) => `https://scira.ai/?q=${q}` },
];

type CopyState = "idle" | "copied" | "failed";

async function copyMarkdown(path: string) {
  const load = async () => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  };
  // Safari only allows clipboard writes during the click, so hand it the
  // pending download instead of waiting for it first.
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    const blob = load()
      .then((r) => r.text())
      .then((text) => new Blob([text], { type: "text/plain" }));
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    return;
  }
  await navigator.clipboard.writeText(await (await load()).text());
}

/**
 * "Copy Markdown" and "Open in" for the page: the page as Markdown on the
 * clipboard, or a chat app asked to read it.
 */
export function PageActions({
  markdownPath,
  markdownUrl,
}: {
  /** Path of the page's Markdown on this site, e.g. `/docs/a.md`. */
  markdownPath: string;
  /** The same as an absolute URL, for chat apps to fetch. */
  markdownUrl: string;
}) {
  const [state, setState] = useState<CopyState>("idle");
  const t = useT();

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await copyMarkdown(markdownPath);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  const prompt = encodeURIComponent(`Read ${markdownUrl}, I want to ask questions about it.`);

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={copy}>
        {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {state === "copied" ? t("copied") : t("copyMarkdown")}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? t("copiedMarkdown") : state === "failed" ? t("copyFailed") : ""}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" aria-label={t("openInChat")}>
              {t("openIn")}
              <ChevronDown aria-hidden data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-auto min-w-48">
          <DropdownMenuLinkItem href={markdownPath} target="_blank" rel="noopener">
            <FileText aria-hidden />
            {t("viewMarkdown")}
            <span className="sr-only"> {t("newTab")}</span>
          </DropdownMenuLinkItem>
          <DropdownMenuSeparator />
          {OPEN_IN.map((app) => (
            <DropdownMenuLinkItem
              key={app.name}
              href={app.url(prompt)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink aria-hidden />
              {t("openInApp", { app: app.name })}
              <span className="sr-only"> {t("newTab")}</span>
            </DropdownMenuLinkItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
