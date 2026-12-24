import { DocsShell } from "@/components/docs/docs-shell";
import { SiteLinks } from "@/components/site-links";
import { getDocsNavTree } from "@/lib/docs";
import { resolveIcons } from "@/lib/icons";
import { siteConfig } from "@/lib/site-config";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const tree = getDocsNavTree();
  const icons = resolveIcons(
    tree,
    siteConfig.links.map((link) => link.icon)
  );

  return (
    <DocsShell
      tree={tree}
      icons={icons}
      layout={siteConfig.layout}
      links={<SiteLinks links={siteConfig.links} github={siteConfig.github} icons={icons} />}
      mobileLinks={
        <SiteLinks
          links={siteConfig.links}
          github={siteConfig.github}
          icons={icons}
          layout="column"
        />
      }
    >
      {children}
    </DocsShell>
  );
}
