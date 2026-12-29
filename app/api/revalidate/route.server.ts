import { revalidateTag } from "next/cache";
import { matchesSecret } from "@/lib/secret";
import { CONTENT_TAG } from "@/lib/source/refresh";

// Refreshes pulled content now: point a CMS webhook here.
//
//   POST /api/revalidate
//   Authorization: Bearer <FOLIO_REVALIDATE_SECRET>
//
// The next request for each docs page pulls the source again and renders
// the new content. Off unless FOLIO_REVALIDATE_SECRET is set.
export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : null;
  if (!matchesSecret(token, process.env.FOLIO_REVALIDATE_SECRET)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  revalidateTag(CONTENT_TAG, { expire: 0 });
  return Response.json({ revalidated: true, now: Date.now() });
}
