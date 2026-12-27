import Anthropic from "@anthropic-ai/sdk";
import {
  askRequestSchema,
  DEFAULT_ASK_AI_MODEL,
  isAskAiEnabled,
  questionWithSources,
  searchQuery,
  systemPrompt,
  toSources,
  type AskEvent,
} from "@/lib/ai/ask";
import { createRateLimiter } from "@/lib/feedback/rate-limit";
import { siteOrigin } from "@/lib/markdown/llms";
import { getServerSearch } from "@/lib/search/server";
import { siteConfig } from "@/lib/site-config";

const allow = createRateLimiter({ limit: 10, windowMs: 60_000 });
const MAX_BODY_BYTES = 64_000;

function json(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

/**
 * Answers a question about the docs with Claude, from the sections search
 * finds for it. Streams newline-separated JSON: the sources first, then
 * the answer as it is written (see `AskEvent`).
 */
export async function POST(request: Request) {
  if (!isAskAiEnabled()) return json(404, "Ask AI is not set up on this site.");

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  if (!allow(ip)) return json(429, "Too many questions in a short time. Try again in a minute.");

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, "That conversation is too long. Start a new one.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, "The question could not be read.");
  }
  const parsed = askRequestSchema.safeParse(body);
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "The question could not be read.");

  const messages = parsed.data.messages;
  const question = messages[messages.length - 1].content;
  const baseUrl = siteOrigin(siteConfig.url);
  const sources = toSources(await getServerSearch().query(searchQuery(question), 8), baseUrl);

  const client = new Anthropic();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AskEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      send({ type: "sources", sources: sources.map(({ title, url }) => ({ title, url })) });
      try {
        const answer = client.beta.messages.stream(
          {
            model: process.env.ASK_AI_MODEL || DEFAULT_ASK_AI_MODEL,
            max_tokens: 4096,
            // Short answers from given excerpts need little reasoning.
            output_config: { effort: "low" },
            // If the model declines, another one answers in the same call.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system: systemPrompt(siteConfig.name),
            messages: [
              ...messages.slice(0, -1),
              { role: "user", content: questionWithSources(question, sources) },
            ],
          },
          { signal: request.signal }
        );
        for await (const event of answer) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            send({ type: "text", text: event.delta.text });
          }
        }
        const final = await answer.finalMessage();
        if (final.stop_reason === "refusal") {
          send({ type: "error", message: "This question can't be answered here. Try asking it another way." });
        } else if (final.stop_reason === "max_tokens") {
          send({ type: "text", text: "\n\n_The answer was cut off._" });
        }
        send({ type: "done" });
      } catch (error) {
        if (!request.signal.aborted) {
          console.error("Ask AI:", error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : error);
          const message =
            error instanceof Anthropic.RateLimitError
              ? "Ask AI is busy right now. Try again in a minute."
              : "Ask AI could not answer. Try again later.";
          send({ type: "error", message });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
