import { sendFeedback } from "@/lib/feedback/send";

// `.server.ts`: needs a server, so `npm run build:static` leaves it out.

/** Page feedback from `DocFeedback`, forwarded to `FEEDBACK_WEBHOOK_URL`. */
export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const raw = await request.text();
  let body: unknown;
  try {
    body = raw.length <= 8_000 ? JSON.parse(raw) : undefined;
  } catch {
    body = undefined;
  }
  const result = await sendFeedback(body, ip);
  const status = result.ok
    ? 200
    : result.error.startsWith("Too much")
      ? 429
      : result.error.includes("not set up")
        ? 404
        : 400;
  return Response.json(result, { status, headers: { "Cache-Control": "no-store" } });
}
