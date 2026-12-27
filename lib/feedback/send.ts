import { z } from "zod";
import { isStaticExport } from "@/lib/static-export";
import { createRateLimiter } from "./rate-limit";

export const feedbackSchema = z.object({
  // `/docs/…`, or a translation such as `/fr/docs/…`.
  url: z.string().regex(/^(\/[a-z]{2,3}(-[A-Za-z0-9]{2,8})*)?\/docs(\/|$)/).max(500),
  helpful: z.boolean(),
  comment: z.string().trim().max(2000).optional(),
});

export type Feedback = z.infer<typeof feedbackSchema>;
export type FeedbackResult = { ok: true } | { ok: false; error: string };

const allow = createRateLimiter({ limit: 5, windowMs: 60_000 });

/** Page feedback is on when a webhook is set and the site has a server. */
export function isFeedbackEnabled(): boolean {
  return Boolean(process.env.FEEDBACK_WEBHOOK_URL) && !isStaticExport;
}

/**
 * Forwards page feedback to `FEEDBACK_WEBHOOK_URL` as JSON:
 * `{ url, helpful, comment, createdAt }`. Slack, Discord (with `/slack`),
 * Zapier and most form tools accept this directly. `ip` is only used for
 * rate limiting.
 */
export async function sendFeedback(input: unknown, ip: string): Promise<FeedbackResult> {
  const webhook = process.env.FEEDBACK_WEBHOOK_URL;
  if (!webhook) return { ok: false, error: "Feedback is not set up on this site." };

  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That feedback could not be read." };

  if (!allow(ip)) {
    return { ok: false, error: "Too much feedback in a short time. Try again in a minute." };
  }

  const { url, helpful, comment } = parsed.data;
  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url,
        helpful,
        comment: comment || undefined,
        createdAt: new Date().toISOString(),
        // Slack-style incoming webhooks show `text`.
        text: `${helpful ? "👍" : "👎"} ${url}${comment ? `\n${comment}` : ""}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, error: "Feedback could not be sent. Try again later." };
  } catch {
    return { ok: false, error: "Feedback could not be sent. Try again later." };
  }
  return { ok: true };
}
