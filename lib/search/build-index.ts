import { extractStructure } from "@/lib/mdx/pipeline";
import type { DocPage } from "@/lib/source/loader";
import type { SearchIndex } from "./types";

/** Sections longer than this are cut, to keep the index small. */
const MAX_SECTION_CHARS = 1200;

function clip(text: string): string {
  if (text.length <= MAX_SECTION_CHARS) return text;
  const cut = text.slice(0, MAX_SECTION_CHARS);
  return cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : cut.length);
}

/**
 * One document per page (title and description) and one per heading
 * (the text under it). Text before the first heading joins the page
 * document.
 */
export function buildSearchIndex(pages: DocPage[]): SearchIndex {
  const result: SearchIndex["pages"] = [];

  for (const page of pages) {
    if (page.frontmatter.draft) continue;
    const { headings, sections } = extractStructure(page.content, page.filePath);
    const headingText = new Map(headings.map((h) => [h.id, h.text]));

    // Text under the page title (#) or a #### heading stays with the
    // nearest ## / ### above it, which is what the results link to.
    const byHeading = new Map<string | null, string[]>();
    let current: string | null = null;
    for (const section of sections) {
      if (section.heading !== null && headingText.has(section.heading)) {
        current = section.heading;
      }
      const list = byHeading.get(current) ?? [];
      list.push(section.text);
      byHeading.set(current, list);
    }

    const intro = [page.frontmatter.description, ...(byHeading.get(null) ?? [])]
      .filter(Boolean)
      .join(" ");

    result.push({
      href: page.href,
      title: page.frontmatter.title,
      intro: clip(intro),
      // Every ## and ### heading, even without text below, so it can be found.
      sections: headings.map((h) => [h.id, h.text, clip((byHeading.get(h.id) ?? []).join(" "))]),
    });
  }

  return { version: 1, pages: result };
}
