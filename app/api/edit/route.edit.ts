import { clearDraft, setDraft } from "@/lib/editor/drafts";
import { createPage, editorEnabled, editTarget, fingerprint, listImages, readSource, saveSource } from "@/lib/editor/files";
import { splitFrontmatter } from "@/lib/frontmatter";
import { checkContent, type ContentProblem } from "@/lib/mdx/content-a11y";
import { contentLineOffset } from "@/lib/editor/text";

// The page editor's API (components/editor), under `npm run edit` only.
//
// Paths start with the collection: docs/guides/setup.mdx, blog/hello.mdx.
//
//   GET  /api/edit?path=docs/guides/setup.mdx  → { source, fingerprint }
//   GET  /api/edit?path=…&images=1             → { images }, as the page would link them
//   POST /api/edit { action: "draft", path, source }  → { problems }
//   POST /api/edit { action: "save", path, source, base, force? }
//   POST /api/edit { action: "create", path, title }

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
const headers = { "cache-control": "no-store" };

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers });
}

/** Only this computer, only the editor's own page: no other site can call it. */
function refused(request: Request, write: boolean): Response | null {
  if (!editorEnabled()) return new Response("Not found", { status: 404 });
  const host = request.headers.get("host") ?? "";
  const hostname = host.replace(/:\d+$/, "");
  if (!LOCAL.has(hostname) && !hostname.endsWith(".localhost")) return reply({ error: "The editor only answers on localhost." }, 403);
  if (write) {
    const origin = request.headers.get("origin");
    if (origin !== `http://${host}`) return reply({ error: "Cross-site request refused." }, 403);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Send JSON." }, 415);
  }
  return null;
}

/** Accessibility problems in the draft, on the lines of the whole file. */
function problemsIn(path: string, source: string): { problems: ContentProblem[]; error?: string } {
  try {
    const { data, content } = splitFrontmatter(source, path);
    const ignore = Array.isArray(data.a11yIgnore) ? data.a11yIgnore.map(String) : undefined;
    const offset = contentLineOffset(source);
    return {
      problems: checkContent(content, editTarget(path)?.file, { ignore }).map((p) => (p.line ? { ...p, line: p.line + offset } : p)),
    };
  } catch (error) {
    return { problems: [], error: (error as Error).message };
  }
}

export async function GET(request: Request) {
  const blocked = refused(request, false);
  if (blocked) return blocked;
  const params = new URL(request.url).searchParams;
  const path = params.get("path") ?? "";
  if (params.has("images")) return reply({ images: listImages(path) });
  const source = readSource(path);
  if (source === null) return reply({ error: "No such page." }, 404);
  return reply({ source, fingerprint: fingerprint(source) });
}

export async function POST(request: Request) {
  const blocked = refused(request, true);
  if (blocked) return blocked;
  let body: { action?: string; path?: string; source?: string; base?: string | null; force?: boolean; title?: string };
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Send JSON." }, 400);
  }
  const path = typeof body.path === "string" ? body.path : "";

  switch (body.action) {
    case "draft": {
      if (typeof body.source !== "string" || readSource(path) === null) return reply({ error: "No such page." }, 404);
      setDraft(path, body.source);
      return reply(problemsIn(path, body.source));
    }
    case "save": {
      if (typeof body.source !== "string") return reply({ error: "Nothing to save." }, 400);
      const result = saveSource(path, body.source, body.base ?? null, body.force === true);
      if (result.ok) clearDraft(path);
      return reply(result, result.ok ? 200 : "conflict" in result ? 409 : 400);
    }
    case "create": {
      const result = createPage(path, body.title ?? "");
      return reply(result, result.ok ? 201 : 400);
    }
    default:
      return reply({ error: "Unknown action." }, 400);
  }
}
