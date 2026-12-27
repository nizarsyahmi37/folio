import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { packageDir } from "@/lib/package-dir";
import { hrefFromOgSegments, ogSegments, origin } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { sitePages } from "@/lib/site-pages";

// Social images (1200 × 630) for every page, drawn at build time:
// `/og/docs/getting-started.png` for `/docs/getting-started`.
// Frontmatter `image` replaces a page's image in its metadata.

const FONTS = path.join(packageDir("@fontsource/source-serif-4"), "files");

function font(weight: 400 | 500 | 600, subset: "latin" | "latin-ext" = "latin") {
  // WOFF, not WOFF2: the image renderer reads TTF, OTF and WOFF.
  return fs.readFileSync(path.join(FONTS, `source-serif-4-${subset}-${weight}-normal.woff`));
}

// Theme colors from app/globals.css (`:root`), as hex.
const COLORS = {
  background: "#fdfcf9",
  foreground: "#0f0703",
  muted: "#3b3029",
  border: "#90837b",
};

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function generateStaticParams() {
  return sitePages()
    .filter((page) => page.image !== false)
    .map((page) => ({ slug: ogSegments(page.href) }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = hrefFromOgSegments(slug);
  const page = href ? sitePages().find((p) => p.href === href && p.image !== false) : undefined;
  if (!page) return new Response("Not found", { status: 404 });

  const title = clip(page.title, 90);
  const host = origin().replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: COLORS.background,
          color: COLORS.foreground,
          fontFamily: "Source Serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontSize: 34 }}>
          <span style={{ fontWeight: 600 }}>{siteConfig.name}</span>
          {page.section ? <span style={{ color: COLORS.muted }}>{page.section}</span> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              fontSize: title.length > 48 ? 64 : 80,
              fontWeight: 500,
              lineHeight: 1.1,
              letterSpacing: "-0.02em",
            }}
          >
            {title}
          </div>
          {page.description ? (
            <div style={{ fontSize: 32, lineHeight: 1.4, color: COLORS.muted, fontWeight: 400 }}>
              {clip(page.description, 140)}
            </div>
          ) : null}
        </div>
        <div
          style={{
            display: "flex",
            borderTop: `2px solid ${COLORS.border}`,
            paddingTop: 24,
            fontSize: 26,
            color: COLORS.muted,
          }}
        >
          {host}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Source Serif", data: font(400), weight: 400, style: "normal" },
        { name: "Source Serif", data: font(500), weight: 500, style: "normal" },
        { name: "Source Serif", data: font(600), weight: 600, style: "normal" },
        // Accented letters beyond Latin-1, for translated pages (ő, ș, ł…).
        { name: "Source Serif", data: font(400, "latin-ext"), weight: 400, style: "normal" },
        { name: "Source Serif", data: font(500, "latin-ext"), weight: 500, style: "normal" },
        { name: "Source Serif", data: font(600, "latin-ext"), weight: 600, style: "normal" },
      ],
    }
  );
}
