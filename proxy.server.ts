import { NextResponse, type NextRequest } from "next/server";
import { markdownRewrite } from "@/lib/markdown/negotiate";

/**
 * Serves docs pages as Markdown to agents: `/docs/x.md`, or `/docs/x` with
 * `Accept: text/markdown`. Everyone else gets the HTML page. The Markdown
 * is sent with `Vary: Accept`, so a cache never serves it to a browser.
 */
export function proxy(request: NextRequest) {
  const target = markdownRewrite(request.nextUrl.pathname, request.headers.get("accept"));
  if (!target) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = target;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/docs", "/docs/:path*", "/docs.md"],
};
