import { graphHref } from "@/app/_docs/graph-page";
import { DocsShell } from "@/components/docs/docs-shell";
import type { SwitcherLanguage } from "@/components/docs/language-switcher";
import { SiteLinks } from "@/components/site-links";
import { isAskAiEnabled } from "@/lib/ai/ask";
import { getAllDocs, getDocs, getDocsNavTree } from "@/lib/docs";
import { isPersonalized } from "@/lib/docs-gated";
import { i18n, isMultilingual, languageName } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { resolveIcons } from "@/lib/icons";
import { siteOrigin } from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";
import { freshContent } from "@/lib/source/refresh";

/** For the language switcher: each language, and the docs paths it has no page for. */
function switcherLanguages(): SwitcherLanguage[] {
  if (!isMultilingual()) return [];
  const paths = new Map(
    i18n.languages.map((lang) => [lang, new Set(getDocs(lang).pages.map((p) => `/docs${p.slug.length ? `/${p.slug.join("/")}` : ""}`))])
  );
  const all = new Set([...paths.values()].flatMap((set) => [...set]));
  return i18n.languages.map((code) => ({
    code,
    name: languageName(code),
    missing: [...all].filter((path) => !paths.get(code)!.has(path)),
  }));
}

/** The docs frame (header, sidebar) in one language. */
export async function DocsLayout({ lang, children }: { lang: string; children: React.ReactNode }) {
  await freshContent();
  const tree = getDocsNavTree(lang);
  const personalized = isPersonalized(lang);
  // Icons for every page, so a reader's own sidebar has them too.
  const icons = resolveIcons(
    personalized ? getAllDocs(lang).tree : tree,
    siteConfig.links.map((link) => link.icon)
  );
  const newTab = getMessages(lang).newTab;

  return (
    <DocsShell
      tree={tree}
      icons={icons}
      layout={siteConfig.layout}
      languages={switcherLanguages()}
      personalized={personalized}
      graphHref={siteConfig.graph ? graphHref(lang) : undefined}
      // Needs ANTHROPIC_API_KEY where the site is built and where it runs.
      askAi={isAskAiEnabled() ? { baseUrl: siteOrigin(siteConfig.url) } : undefined}
      links={<SiteLinks links={siteConfig.links} github={siteConfig.github} icons={icons} newTab={newTab} />}
      mobileLinks={
        <SiteLinks
          links={siteConfig.links}
          github={siteConfig.github}
          icons={icons}
          layout="column"
          newTab={newTab}
        />
      }
    >
      {children}
    </DocsShell>
  );
}
