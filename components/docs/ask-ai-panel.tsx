"use client";

import { ArrowUp, RotateCcw, Square } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import type { AskEvent, AskSource } from "@/lib/ai/ask";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

type Turn = {
  role: "user" | "assistant";
  content: string;
  sources?: AskSource[];
  error?: string;
};

const MAX_HISTORY_CHARS = 8000;

/** Links into this site stay in the app; others open in a new tab. */
function AnswerLink({ href, baseUrl, newTab, children }: { href: string; baseUrl: string; newTab: string; children: ReactNode }) {
  const local = href.startsWith(baseUrl) ? href.slice(baseUrl.length) || "/" : href.startsWith("/") ? href : null;
  const className = "underline underline-offset-2 hover:decoration-2";
  if (local) {
    return (
      <Link href={local} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> {newTab}</span>
    </a>
  );
}

function markdownComponents(baseUrl: string, newTab: string): Components {
  return {
    a: ({ href = "", children }) => (
      <AnswerLink href={href} baseUrl={baseUrl} newTab={newTab}>
        {children}
      </AnswerLink>
    ),
    p: ({ children }) => <p className="[&:not(:first-child)]:mt-3">{children}</p>,
    ul: ({ children }) => <ul className="mt-3 ms-5 list-disc space-y-1">{children}</ul>,
    ol: ({ children }) => <ol className="mt-3 ms-5 list-decimal space-y-1">{children}</ol>,
    pre: ({ children }) => (
      <pre className="mt-3 overflow-x-auto rounded-md border border-border bg-muted p-3 font-mono text-[0.8125rem] [&_code]:bg-transparent [&_code]:p-0">
        {children}
      </pre>
    ),
    code: ({ children }) => (
      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.875em]">{children}</code>
    ),
    h1: ({ children }) => <p className="mt-3 font-semibold">{children}</p>,
    h2: ({ children }) => <p className="mt-3 font-semibold">{children}</p>,
    h3: ({ children }) => <p className="mt-3 font-semibold">{children}</p>,
  };
}

async function readEvents(response: Response, onEvent: (event: AskEvent) => void) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line) as AskEvent);
    if (done) break;
  }
}

/** The Ask AI conversation: answers stream in, with the pages they used. */
export default function AskAiPanel({ baseUrl }: { baseUrl: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const t = useT();
  const components = markdownComponents(baseUrl, t("newTab"));

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);

  const updateLast = (change: (turn: Turn) => Turn) =>
    setTurns((all) => all.map((turn, i) => (i === all.length - 1 ? change(turn) : turn)));

  async function ask(question: string) {
    const history = turns
      .filter((t) => !t.error && t.content.trim())
      .map((t) => ({ role: t.role, content: t.content.slice(0, MAX_HISTORY_CHARS) }));
    setTurns((all) => [...all, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...history, { role: "user", content: question }] }),
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        updateLast((turn) => ({ ...turn, error: data.error ?? t("askFailed") }));
        return;
      }
      await readEvents(response, (event) => {
        if (event.type === "sources") updateLast((turn) => ({ ...turn, sources: event.sources }));
        else if (event.type === "text") updateLast((turn) => ({ ...turn, content: turn.content + event.text }));
        else if (event.type === "error") updateLast((turn) => ({ ...turn, error: event.message }));
      });
    } catch {
      if (!abort.signal.aborted) {
        updateLast((turn) => ({ ...turn, error: t("connectionLost") }));
      }
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = input.trim();
    if (question && !busy) void ask(question);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={log}
        role="log"
        aria-live="polite"
        aria-busy={busy}
        aria-label={t("conversation")}
        className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-4"
      >
        {turns.length === 0 ? (
          <p className="text-muted-foreground">
            {t("askIntro")}
          </p>
        ) : null}
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div key={i} className="ms-8 rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">
              <span className="sr-only">{t("you")} </span>
              {turn.content}
            </div>
          ) : (
            <div key={i} className="leading-relaxed">
              <span className="sr-only">{t("answer")} </span>
              {turn.content ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                  {turn.content}
                </ReactMarkdown>
              ) : busy && i === turns.length - 1 && !turn.error ? (
                <p className="text-muted-foreground">{t("lookingThrough")}</p>
              ) : null}
              {turn.error ? <p className="mt-2 text-destructive">{turn.error}</p> : null}
              {turn.sources?.length && turn.content && !(busy && i === turns.length - 1) ? (
                <details className="mt-3 text-muted-foreground">
                  <summary className={cn(focusRing, "cursor-pointer rounded-sm")}>
                    {t("searchedSections", { count: turn.sources.length })}
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {turn.sources.map((source) => (
                      <li key={source.url}>
                        <AnswerLink href={source.url} baseUrl={baseUrl} newTab={t("newTab")}>
                          {source.title}
                        </AnswerLink>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          )
        )}
      </div>

      <form onSubmit={submit} className="border-t border-border p-4">
        <label htmlFor={inputId} className="sr-only">
          {t("yourQuestion")}
        </label>
        <textarea
          id={inputId}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={2000}
          // The panel opens to ask a question, so start in the box.
          autoFocus
          placeholder={t("askPlaceholder")}
          className={cn(
            focusRing,
            "w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
          )}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              controller.current?.abort();
              setTurns([]);
            }}
            disabled={turns.length === 0}
          >
            <RotateCcw aria-hidden />
            {t("newChat")}
          </Button>
          {busy ? (
            <Button type="button" variant="outline" size="sm" onClick={() => controller.current?.abort()}>
              <Square aria-hidden />
              {t("stop")}
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={!input.trim()}>
              <ArrowUp aria-hidden />
              {t("ask")}
            </Button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {t("askDisclaimer")}
        </p>
      </form>
    </div>
  );
}
