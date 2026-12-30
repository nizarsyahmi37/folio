"use client";

import {
  ArrowLeft,
  Bold,
  Code,
  ExternalLink,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  type LucideIcon,
  Quote,
  SquareCode,
  Table,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorMessage } from "@/components/editor/preview-bridge";
import { Button } from "@/components/ui/button";
import { focusRing } from "@/lib/a11y";
import { COLLECTIONS, type Collection } from "@/lib/editor/collections";
import {
  applyEdit,
  type Edit,
  format,
  type Format,
  imageMarkdown,
  insertBlock,
  lineAndColumn,
  offsetOfLine,
  readFields,
  setField,
  SNIPPETS,
} from "@/lib/editor/text";
import type { ContentProblem } from "@/lib/mdx/content-a11y";
import { cn } from "@/lib/utils";

type Props = {
  /** The file, inside content/: `docs/guides/setup.mdx`, `blog/hello.mdx`. */
  path: string;
  collection: Collection;
  href: string;
  initialSource: string;
  initialFingerprint: string;
};

/** Saving, or why the last save failed; otherwise the text is saved or not. */
type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "error"; message: string };

const TOOLS: { format: Format; label: string; icon: LucideIcon; keys?: string }[] = [
  { format: "heading2", label: "Heading", icon: Heading2 },
  { format: "heading3", label: "Subheading", icon: Heading3 },
  { format: "bold", label: "Bold", icon: Bold, keys: "b" },
  { format: "italic", label: "Italic", icon: Italic, keys: "i" },
  { format: "code", label: "Code", icon: Code, keys: "e" },
  { format: "link", label: "Link", icon: LinkIcon, keys: "k" },
  { format: "bulleted", label: "Bulleted list", icon: List },
  { format: "numbered", label: "Numbered list", icon: ListOrdered },
  { format: "quote", label: "Quote", icon: Quote },
  { format: "codeBlock", label: "Code block", icon: SquareCode },
  { format: "table", label: "Table", icon: Table },
];

/** A frontmatter date as the date field shows it: `2026-12-31`. */
function dateField(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" ? value.slice(0, 10) : "";
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

async function post<T>(body: Record<string, unknown>): Promise<{ status: number; data: T }> {
  const response = await fetch("/api/edit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json()) as T };
}

/**
 * The page editor (`npm run edit`): the source with a formatting toolbar
 * and a form for the frontmatter on one side, the page as the site renders
 * it on the other, and the accessibility checks the build runs, as you
 * type. Saving writes exactly the text in the editor.
 */
export function Editor({ path, collection, href, initialSource, initialFingerprint }: Props) {
  const [source, setSource] = useState(initialSource);
  const [saved, setSaved] = useState({ source: initialSource, fingerprint: initialFingerprint });
  const [status, setStatus] = useState<SaveState>({ kind: "idle" });
  const [problems, setProblems] = useState<ContentProblem[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [conflict, setConflict] = useState(false);
  const [activeTool, setActiveTool] = useState(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const imageDialog = useRef<HTMLDialogElement>(null);
  const conflictDialog = useRef<HTMLDialogElement>(null);
  const selection = useRef<[number, number]>([0, 0]);
  const [images, setImages] = useState<string[] | null>(null);
  const [imageSrc, setImageSrc] = useState("");
  const draftRequest = useRef(0);

  const dirty = source !== saved.source;
  const fields = readFields(source);
  const mod = isMac() ? "⌘" : "Ctrl+";
  const folder = COLLECTIONS.find((c) => c.name === collection)!.folder;

  // Send the text to the preview (and the checks) shortly after typing stops.
  useEffect(() => {
    const id = ++draftRequest.current;
    const timer = setTimeout(
      async () => {
        try {
          const { data } = await post<{ problems: ContentProblem[]; error?: string }>({ action: "draft", path, source });
          if (id !== draftRequest.current) return;
          setProblems(data.problems ?? []);
          setParseError(data.error ?? null);
          frame.current?.contentWindow?.postMessage({ type: "folio-edit:refresh" } satisfies EditorMessage, location.origin);
        } catch {
          // The dev server is restarting; the next change tries again.
        }
      },
      id === 1 ? 0 : 350
    );
    return () => clearTimeout(timer);
  }, [path, source]);

  // Keep unsaved work from being lost by closing the tab.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const goToLine = useCallback((line: number) => {
    const el = textarea.current;
    if (!el) return;
    const start = offsetOfLine(el.value, line);
    const next = el.value.indexOf("\n", start);
    el.focus();
    el.setSelectionRange(start, next === -1 ? el.value.length : next);
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 24;
    el.scrollTop = Math.max(0, (line - 1) * lineHeight - el.clientHeight / 3);
    setCursor({ line, column: 1 });
  }, []);

  // Messages from the preview frame.
  useEffect(() => {
    const onMessage = (event: MessageEvent<EditorMessage>) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "folio-edit:rendered") setRenderError(event.data.error);
      if (event.data?.type === "folio-edit:goto") goToLine(event.data.line);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [goToLine]);

  /** Applies an edit through the browser, so Undo still works. */
  const apply = useCallback((edit: Edit) => {
    const el = textarea.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(edit.start, edit.end);
    const done =
      edit.insert === ""
        ? edit.start === edit.end || document.execCommand("delete")
        : document.execCommand("insertText", false, edit.insert);
    if (!done) el.setRangeText(edit.insert, edit.start, edit.end, "end");
    el.setSelectionRange(...edit.select);
    setSource(el.value);
  }, []);

  const runFormat = useCallback(
    (kind: Format) => {
      const el = textarea.current;
      if (!el) return;
      apply(format(el.value, el.selectionStart, el.selectionEnd, kind));
    },
    [apply]
  );

  const save = useCallback(
    async (force = false) => {
      const text = textarea.current?.value ?? source;
      setStatus({ kind: "saving" });
      try {
        const { status: code, data } = await post<{ ok: boolean; fingerprint?: string; error?: string }>({
          action: "save",
          path,
          source: text,
          base: saved.fingerprint,
          force,
        });
        if (code === 409) {
          setStatus({ kind: "idle" });
          setConflict(true);
          conflictDialog.current?.showModal();
          return;
        }
        if (!data.ok || !data.fingerprint) throw new Error(data.error ?? "The server refused the file.");
        setSaved({ source: text, fingerprint: data.fingerprint });
        setStatus({ kind: "idle" });
      } catch (error) {
        setStatus({ kind: "error", message: (error as Error).message });
      }
    },
    [path, saved.fingerprint, source]
  );

  const reloadFromDisk = useCallback(async () => {
    const response = await fetch(`/api/edit?path=${encodeURIComponent(path)}`, { cache: "no-store" });
    const data = (await response.json()) as { source: string; fingerprint: string };
    setSaved({ source: data.source, fingerprint: data.fingerprint });
    setSource(data.source);
    setConflict(false);
  }, [path]);

  // Shortcuts anywhere on the page: save. In the source: formatting.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        void save();
        return;
      }
      if (document.activeElement !== textarea.current) return;
      const tool = TOOLS.find((t) => t.keys === key);
      if (tool && !event.shiftKey) {
        event.preventDefault();
        runFormat(tool.format);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [runFormat, save]);

  const setFrontmatter = (key: string, value: string | boolean) => {
    setSource((current) => applyEdit(current, setField(current, key, value)));
  };

  const onToolbarKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const count = TOOLS.length + 1;
    const step = moves[event.key];
    const next = step === -Infinity ? 0 : step === Infinity ? count - 1 : (activeTool + step + count) % count;
    setActiveTool(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };

  const openImageDialog = () => {
    const el = textarea.current;
    if (el) selection.current = [el.selectionStart, el.selectionEnd];
    imageDialog.current?.showModal();
    // The images already in the folder, newly added ones included.
    fetch(`/api/edit?path=${encodeURIComponent(path)}&images=1`, { cache: "no-store" })
      .then((response) => response.json() as Promise<{ images?: string[] }>)
      .then((data) => setImages(data.images ?? []))
      .catch(() => setImages([]));
  };

  const insertImage = (form: HTMLFormElement) => {
    const data = new FormData(form);
    // The source can only take focus once the dialog has closed.
    imageDialog.current?.close();
    const src = String(data.get("src") ?? "").trim();
    const decorative = data.get("decorative") === "on";
    const alt = decorative ? "" : String(data.get("alt") ?? "").trim();
    if (!src) return;
    const el = textarea.current;
    if (!el) return;
    const [start, end] = selection.current;
    apply(insertBlock(el.value, start, end, imageMarkdown(src, alt)));
    form.reset();
    setImageSrc("");
  };

  const insertSnippet = (name: string) => {
    const snippet = SNIPPETS.find((s) => s.name === name);
    const el = textarea.current;
    if (!snippet || !el) return;
    apply(insertBlock(el.value, el.selectionStart, el.selectionEnd, snippet.source));
  };

  const errors = problems.filter((p) => p.level === "error");
  const warnings = problems.filter((p) => p.level === "warning");
  const statusText =
    status.kind === "saving"
      ? "Saving…"
      : status.kind === "error"
        ? `Not saved: ${status.message}`
        : dirty
          ? "Unsaved changes"
          : "Saved";

  return (
    <div className="flex h-svh min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2">
        <Link href="/edit" className={cn(focusRing, "inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground")}>
          <ArrowLeft aria-hidden className="size-4" />
          All pages
        </Link>
        <h1 className="min-w-0 flex-1 break-all font-mono text-sm" title={`content/${path}`}>
          <span className="sr-only">Editing </span>
          {path}
        </h1>
        <p role="status" className={cn("text-sm", status.kind === "error" ? "text-destructive" : "text-muted-foreground")}>
          {statusText}
        </p>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(focusRing, "inline-flex min-h-11 items-center gap-2 text-sm underline decoration-border underline-offset-[3px] hover:decoration-foreground")}
        >
          View page
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <Button onClick={() => void save()} disabled={status.kind === "saving"} aria-keyshortcuts={isMac() ? "Meta+S" : "Control+S"}>
          Save <span className="text-xs opacity-80">{mod}S</span>
        </Button>
      </header>

      <main id="main-content" tabIndex={-1} className="grid min-h-0 flex-1 outline-none lg:grid-cols-2">
        <section aria-labelledby="source-heading" className="flex min-h-0 flex-col border-border lg:border-e">
          <h2 id="source-heading" className="sr-only">
            Source
          </h2>

          <details className="border-b border-border px-4 py-2" open>
            <summary className={cn(focusRing, "flex min-h-11 cursor-pointer items-center text-sm font-medium")}>Details</summary>
            {fields === null ? (
              <p className="pb-3 text-sm text-destructive">The frontmatter isn&apos;t valid YAML. Fix it in the source below.</p>
            ) : (
              <div className="grid gap-x-3 gap-y-2 pb-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
                <label className="grid gap-1 text-sm">
                  Title
                  <input
                    value={typeof fields.title === "string" ? fields.title : ""}
                    onChange={(e) => setFrontmatter("title", e.target.value)}
                    className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")}
                  />
                </label>
                {collection === "docs" ? (
                  <label className="grid gap-1 text-sm">
                    Icon
                    <input
                      value={typeof fields.icon === "string" ? fields.icon : ""}
                      onChange={(e) => setFrontmatter("icon", e.target.value)}
                      placeholder="book-open"
                      aria-describedby="icon-help"
                      className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")}
                    />
                    <span id="icon-help" className="sr-only">
                      A Lucide icon name
                    </span>
                  </label>
                ) : (
                  <label className="grid gap-1 text-sm">
                    Date
                    <input
                      type="date"
                      required
                      value={dateField(fields.date)}
                      onChange={(e) => setFrontmatter("date", e.target.value)}
                      className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")}
                    />
                  </label>
                )}
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={fields.draft === true}
                    onChange={(e) => setFrontmatter("draft", e.target.checked)}
                    className={cn(focusRing, "size-5")}
                  />
                  Draft <span className="text-muted-foreground">(not published)</span>
                </label>
                {collection === "changelog" ? (
                  <label className="grid gap-1 text-sm sm:col-span-3">
                    <span>
                      Version <span className="text-muted-foreground">(shown next to the title)</span>
                    </span>
                    <input
                      value={typeof fields.version === "string" || typeof fields.version === "number" ? String(fields.version) : ""}
                      onChange={(e) => setFrontmatter("version", e.target.value)}
                      placeholder="1.0.0"
                      className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")}
                    />
                  </label>
                ) : null}
                <label className="grid gap-1 text-sm sm:col-span-3">
                  <span>
                    Description <span className="text-muted-foreground">(for search results and link previews)</span>
                  </span>
                  <input
                    value={typeof fields.description === "string" ? fields.description : ""}
                    onChange={(e) => setFrontmatter("description", e.target.value)}
                    className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")}
                  />
                </label>
              </div>
            )}
          </details>

          <div className="flex flex-wrap items-center gap-2 border-b border-border px-2 py-1">
            <div role="toolbar" aria-label="Formatting" aria-controls="page-source" onKeyDown={onToolbarKey} className="flex flex-wrap">
              {TOOLS.map((tool, i) => (
                <button
                  key={tool.format}
                  type="button"
                  tabIndex={i === activeTool ? 0 : -1}
                  onFocus={() => setActiveTool(i)}
                  onClick={() => runFormat(tool.format)}
                  aria-label={tool.label}
                  aria-keyshortcuts={tool.keys ? `${isMac() ? "Meta" : "Control"}+${tool.keys.toUpperCase()}` : undefined}
                  title={tool.keys ? `${tool.label} (${mod}${tool.keys.toUpperCase()})` : tool.label}
                  className={cn(focusRing, "inline-flex size-11 items-center justify-center rounded-md hover:bg-muted")}
                >
                  <tool.icon aria-hidden className="size-4" />
                </button>
              ))}
              <button
                type="button"
                tabIndex={activeTool === TOOLS.length ? 0 : -1}
                onFocus={() => setActiveTool(TOOLS.length)}
                onClick={openImageDialog}
                aria-label="Image…"
                aria-haspopup="dialog"
                title="Image…"
                className={cn(focusRing, "inline-flex size-11 items-center justify-center rounded-md hover:bg-muted")}
              >
                <ImageIcon aria-hidden className="size-4" />
              </button>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">Insert a component</span>
              <select
                value=""
                onChange={(e) => {
                  insertSnippet(e.target.value);
                  e.target.value = "";
                }}
                className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-2")}
              >
                <option value="" disabled>
                  Insert component…
                </option>
                {SNIPPETS.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <textarea
            id="page-source"
            ref={textarea}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            onSelect={(e) => setCursor(lineAndColumn(e.currentTarget.value, e.currentTarget.selectionStart))}
            aria-label="Page source, Markdown and MDX"
            aria-describedby="source-help"
            spellCheck
            className="min-h-64 flex-1 resize-none bg-background p-4 font-mono text-sm leading-6 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring"
          />

          <div className="border-t border-border">
            <p id="source-help" className="flex flex-wrap justify-between gap-x-4 px-4 py-1 text-xs text-muted-foreground">
              <span>
                Line {cursor.line}, column {cursor.column}
              </span>
              <span>Double-click the preview to find that text here.</span>
            </p>
            <section aria-labelledby="checks-heading" className="max-h-48 overflow-y-auto border-t border-border px-4 py-2">
              <h2 id="checks-heading" className="text-sm font-medium">
                Accessibility checks{" "}
                <span className="font-normal text-muted-foreground">
                  {errors.length || warnings.length
                    ? `${errors.length} to fix, ${warnings.length} to review`
                    : "nothing found"}
                </span>
              </h2>
              {parseError ? <p className="mt-1 text-sm text-destructive">{parseError}</p> : null}
              {problems.length ? (
                <ul className="mt-1 space-y-1">
                  {problems.map((p, i) => (
                    <li key={`${p.rule}-${p.line}-${i}`}>
                      <button
                        type="button"
                        onClick={() => p.line && goToLine(p.line)}
                        className={cn(focusRing, "w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted")}
                      >
                        <span className={p.level === "error" ? "font-medium text-destructive" : "font-medium"}>
                          {p.level === "error" ? "Fix" : "Review"}
                          {p.line ? `, line ${p.line}` : ""}:
                        </span>{" "}
                        {p.message} <span className="text-muted-foreground">{p.fix}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          </div>
        </section>

        <section aria-labelledby="preview-heading" className="flex min-h-[60svh] flex-col lg:min-h-0">
          <h2 id="preview-heading" className="sr-only">
            Preview
          </h2>
          {renderError ? (
            <p role="alert" className="border-b border-border px-4 py-2 text-sm text-destructive">
              The preview shows an error until the source is fixed.
            </p>
          ) : null}
          <iframe ref={frame} src={`/edit-preview/${path}`} title={`Preview of ${path}`} className="min-h-0 w-full flex-1 bg-background" />
        </section>
      </main>

      <dialog
        ref={imageDialog}
        aria-labelledby="image-heading"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-border bg-background p-6 text-foreground backdrop:bg-black/40"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            insertImage(e.currentTarget);
          }}
          className="grid gap-4"
        >
          <h2 id="image-heading" className="font-serif text-xl">
            Add an image
          </h2>
          {images?.length ? (
            <label className="grid gap-1 text-sm">
              Images in {folder}
              <select
                value={images.includes(imageSrc) ? imageSrc : ""}
                onChange={(e) => setImageSrc(e.target.value)}
                className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-2 font-mono")}
              >
                <option value="">Choose one, or type a path below</option>
                {images.map((image) => (
                  <option key={image} value={image}>
                    {decodeURI(image)}
                  </option>
                ))}
              </select>
            </label>
          ) : images ? (
            <p className="text-sm text-muted-foreground">
              No images in {folder} yet. Put one there, next to the page, and it is listed here.
            </p>
          ) : null}
          <label className="grid gap-1 text-sm">
            Image path or URL
            <input
              name="src"
              required
              value={imageSrc}
              onChange={(e) => setImageSrc(e.target.value)}
              placeholder="./images/diagram.png"
              className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3 font-mono")}
            />
          </label>
          <ImageAltFields />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => imageDialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit">Add image</Button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={conflictDialog}
        aria-labelledby="conflict-heading"
        onClose={() => setConflict(false)}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-border bg-background p-6 text-foreground backdrop:bg-black/40"
      >
        <h2 id="conflict-heading" className="font-serif text-xl">
          The file changed on disk
        </h2>
        <p className="mt-2 text-sm">
          Something else changed <code>{path}</code> since you opened it. Saving now would replace those changes.
        </p>
        {conflict ? (
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => conflictDialog.current?.close()}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                conflictDialog.current?.close();
                void reloadFromDisk();
              }}
            >
              Use the file on disk
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                conflictDialog.current?.close();
                void save(true);
              }}
            >
              Replace it with mine
            </Button>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}

/** Alt text, required unless the image is marked decorative (WCAG 1.1.1). */
function ImageAltFields() {
  const [decorative, setDecorative] = useState(false);
  return (
    <>
      <label className="grid gap-1 text-sm">
        Alt text
        <textarea
          name="alt"
          rows={2}
          required={!decorative}
          disabled={decorative}
          aria-describedby="alt-help"
          className={cn(focusRing, "rounded-md border border-input bg-background px-3 py-2 disabled:opacity-50")}
        />
      </label>
      <p id="alt-help" className="text-sm text-muted-foreground">
        What the image shows or tells, for readers who can&apos;t see it. For a chart, give the finding, not just &ldquo;chart&rdquo;.
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="decorative" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} className={cn(focusRing, "size-5")} />
        It&apos;s decorative: it adds nothing the text doesn&apos;t say
      </label>
    </>
  );
}
