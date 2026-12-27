"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import type { FeedbackResult } from "@/lib/feedback/send";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

async function postFeedback(
  body: {
    url: string;
    helpful: boolean;
    comment?: string;
  },
  failed: string
): Promise<FeedbackResult> {
  try {
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as FeedbackResult;
  } catch {
    return { ok: false, error: failed };
  }
}

/** "Was this page helpful?" with an optional comment. */
export function DocFeedback({ url }: { url: string }) {
  const id = useId();
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const t = useT();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (helpful === null) return;
    startTransition(async () => {
      const result = await postFeedback({ url, helpful, comment: comment || undefined }, t("feedbackFailed"));
      if (result.ok) setState("sent");
      else {
        setState("error");
        setError(result.error);
      }
    });
  }

  if (state === "sent") {
    return (
      <p role="status" className="text-sm text-foreground">
        {t("feedbackThanks")}
      </p>
    );
  }

  const choice = (value: boolean, label: string, Icon: typeof ThumbsUp) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={helpful === value}
      onClick={() => setHelpful(value)}
      className={cn(helpful === value && "border-foreground bg-muted")}
    >
      <Icon aria-hidden />
      {label}
    </Button>
  );

  return (
    <form onSubmit={submit} aria-labelledby={`${id}-q`} className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p id={`${id}-q`} className="text-sm font-medium text-foreground">
          {t("feedbackQuestion")}
        </p>
        <div className="flex gap-2">
          {choice(true, t("yes"), ThumbsUp)}
          {choice(false, t("no"), ThumbsDown)}
        </div>
      </div>
      {helpful !== null ? (
        <div className="space-y-2">
          <label htmlFor={`${id}-comment`} className="block text-sm text-foreground">
            {helpful ? t("feedbackGood") : t("feedbackBad")}
          </label>
          <textarea
            id={`${id}-comment`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={2000}
            rows={3}
            className={cn(
              focusRing,
              "block w-full max-w-lg rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            )}
          />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? t("sending") : t("sendFeedback")}
          </Button>
        </div>
      ) : null}
      <p role="status" aria-live="polite" className="text-sm text-destructive empty:hidden">
        {state === "error" ? error : ""}
      </p>
    </form>
  );
}
