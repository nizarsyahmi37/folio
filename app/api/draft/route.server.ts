import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { localPath, matchesSecret } from "@/lib/secret";

// Draft mode, for previewing drafts (pages with `draft: true`, and
// unpublished CMS documents) on the deployed site:
//
//   /api/draft?secret=<FOLIO_PREVIEW_SECRET>&path=/docs/new-page   turns it on
//   /api/draft?disable=1&path=/docs                                 turns it off
//
// Off unless FOLIO_PREVIEW_SECRET is set. CMS preview buttons can link to the first URL.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const path = localPath(url.searchParams.get("path"));
  const draft = await draftMode();
  if (url.searchParams.has("disable")) {
    draft.disable();
    redirect(path);
  }
  if (!matchesSecret(url.searchParams.get("secret"), process.env.FOLIO_PREVIEW_SECRET)) {
    return new Response("Not found", { status: 404 });
  }
  draft.enable();
  redirect(path);
}
