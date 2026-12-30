import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/editor";
import { NewPage } from "@/components/editor/new-page";
import { COLLECTIONS, editablePages, editorEnabled, editTarget, fingerprint, readSource } from "@/lib/editor/files";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

// The page editor, under `npm run edit` only (see next.config.ts):
// /edit lists the pages, posts and changelog entries; /edit/docs/guides/setup.mdx
// edits one (the path starts with its collection, see lib/editor/files.ts).

export const metadata = { title: "Edit", robots: { index: false, follow: false } };

type Props = { params: Promise<{ path?: string[] }> };

// Read per request (the files change as you edit), so it renders in Suspense.
export default function EditPage(props: Props) {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Opening…</p>}>
      <EditPageContent {...props} />
    </Suspense>
  );
}

async function EditPageContent({ params }: Props) {
  if (!editorEnabled()) notFound();
  const segments = (await params).path ?? [];
  if (segments.length === 0) return <PageList />;

  const file = segments.map(decodeURIComponent).join("/");
  const source = readSource(file);
  const target = editTarget(file);
  if (source === null || !target) notFound();
  return (
    <Editor
      key={file}
      path={file}
      collection={target.collection}
      href={target.href}
      initialSource={source}
      initialFingerprint={fingerprint(source)}
    />
  );
}

function PageList() {
  const pages = editablePages();
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-6 py-12 outline-none">
      <h1 className="font-serif text-4xl">Edit pages</h1>
      <p className="mt-3 text-muted-foreground">
        Pick a docs page, blog post or changelog entry. Changes are written to the file when you save; the preview shows them as you
        type.
      </p>
      <div className="mt-8">
        <NewPage />
      </div>
      {COLLECTIONS.map(({ name, heading }) => {
        const listed = pages.filter((page) => page.collection === name);
        if (name !== "docs" && listed.length === 0) return null;
        return (
          <section key={name} aria-labelledby={`${name}-heading`}>
            <h2 id={`${name}-heading`} className="mt-10 font-serif text-xl">
              {heading}
            </h2>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {listed.map((page) => (
                <li key={page.path}>
                  <Link
                    href={`/edit/${page.path}`}
                    className={cn(focusRing, "flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 px-2 py-2 hover:bg-muted")}
                  >
                    <span>
                      {page.title}
                      {page.draft ? <span className="ms-2 text-sm text-muted-foreground">(draft)</span> : null}
                    </span>
                    <span className="break-all font-mono text-sm text-muted-foreground">content/{page.path}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
