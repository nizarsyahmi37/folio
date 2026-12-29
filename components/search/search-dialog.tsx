"use client";

import { Dialog } from "@base-ui/react/dialog";
import { FileText, Hash, History, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useI18n, useT } from "@/components/i18n-provider";
import { focusRing, touchTarget } from "@/lib/a11y";
import { loadViewer } from "@/components/docs/viewer";
import { createAlgoliaSearch, type AlgoliaConfig } from "@/lib/search/algolia";
import { createBuiltinSearch, createOramaSearch } from "@/lib/search/builtin";
import { highlight, queryTerms } from "@/lib/search/highlight";
import type { SearchIndex, SearchProvider, SearchResult } from "@/lib/search/types";
import { useLocalStorage } from "@/lib/use-local-storage";
import { cn } from "@/lib/utils";

const RECENT_KEY = "folio:search:recent";
const MAX_RECENT = 5;

type Recent = { url: string; page: string; heading: string };

type SearchContextValue = { open: () => void };
const SearchContext = createContext<SearchContextValue>({ open: () => {} });

/** Opens the search dialog, e.g. from a header button. */
export function useSearch() {
  return useContext(SearchContext);
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/**
 * Pages only this reader may open are not in a hosted index: search them
 * in the browser and list them after the hosted results.
 */
function withExtraPages(
  hosted: SearchProvider,
  lang: string,
  extra?: () => Promise<SearchIndex | null | undefined>
): SearchProvider {
  if (!extra) return hosted;
  const own = createOramaSearch(async () => (await extra().catch(() => null)) ?? { version: 1, pages: [] }, lang);
  return {
    async query(query, options) {
      const [main, more] = await Promise.all([hosted.query(query, options), own.query(query, options).catch(() => [])]);
      const seen = new Set(main.map((result) => result.id));
      return [...main, ...more.filter((result) => !seen.has(result.id))];
    },
  };
}

/**
 * Search dialog plus its shortcuts: ⌘K / Ctrl K anywhere, and `/` when
 * focus is not in a text field.
 */
export function SearchProviderRoot({
  children,
  provider,
  indexUrl,
  personalized = false,
  algolia,
}: {
  children: ReactNode;
  provider?: SearchProvider;
  /** Search Algolia instead of the built-in index (lib/search/algolia.ts). */
  algolia?: AlgoliaConfig | null;
  /** Where the built-in search loads its index; each language has its own. */
  indexUrl?: string;
  /** Some pages are not public: search them too when this reader may. */
  personalized?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { lang } = useI18n();
  const engine = useMemo(() => {
    if (provider) return provider;
    const extra = personalized ? () => loadViewer(lang).then((data) => data?.index) : undefined;
    if (algolia) return withExtraPages(createAlgoliaSearch(algolia, lang), lang, extra);
    return createBuiltinSearch(indexUrl, lang, extra);
  }, [provider, indexUrl, lang, personalized, algolia]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      } else if (event.key === "/" && !isTyping(event.target) && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(() => ({ open: () => setOpen(true) }), []);

  return (
    <SearchContext.Provider value={value}>
      {children}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          {open ? <SearchPopup engine={engine} onClose={() => setOpen(false)} /> : null}
        </Dialog.Portal>
      </Dialog.Root>
    </SearchContext.Provider>
  );
}

function Marked({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {highlight(text, terms).map((part, i) =>
        part.match ? (
          <mark key={i} className="bg-transparent font-semibold text-foreground underline decoration-2 underline-offset-2">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </>
  );
}

type Option =
  | { kind: "result"; result: SearchResult }
  | { kind: "recent"; recent: Recent };

function SearchPopup({ engine, onClose }: { engine: SearchProvider; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{
    term: string;
    results: SearchResult[];
    error: boolean;
  } | null>(null);
  const [active, setActive] = useState(0);
  const [storedRecent, setStoredRecent] = useLocalStorage(RECENT_KEY);
  const t = useT();

  const recent = useMemo<Recent[]>(() => {
    try {
      const parsed = storedRecent ? (JSON.parse(storedRecent) as Recent[]) : [];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
    } catch {
      return [];
    }
  }, [storedRecent]);

  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      engine
        .query(term, { signal: controller.signal })
        .then((results) => {
          if (controller.signal.aborted) return;
          setFound({ term, results, error: false });
          setActive(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFound({ term, results: [], error: true });
        });
    }, 80);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [engine, term]);

  // Results of an older query are not shown while a new one runs.
  const current = term && found?.term === term ? found : null;
  const results = useMemo(() => current?.results ?? [], [current]);
  const status = !term ? "idle" : !current ? "loading" : current.error ? "error" : "done";

  const terms = useMemo(() => queryTerms(query), [query]);

  // Results grouped by page, in the order the best match of each page came.
  const groups = useMemo(() => {
    // Each group starts with the page itself, so section results always
    // show which page they are on.
    const map = new Map<string, SearchResult[]>();
    for (const result of results) {
      const list = map.get(result.pageUrl) ?? [];
      list.push(result);
      map.set(result.pageUrl, list);
    }
    return [...map.values()].map((list) => {
      const page = list.find((r) => !r.heading);
      const sections = list.filter((r) => r.heading);
      const head: SearchResult = page ?? {
        id: list[0].pageUrl,
        url: list[0].pageUrl,
        pageUrl: list[0].pageUrl,
        page: list[0].page,
        heading: "",
        excerpt: "",
      };
      return [head, ...sections];
    });
  }, [results]);

  const options = useMemo<Option[]>(
    () =>
      query.trim()
        ? groups.flat().map((result) => ({ kind: "result", result }))
        : recent.map((r) => ({ kind: "recent", recent: r })),
    [groups, query, recent]
  );

  const optionId = (i: number) => `${baseId}-option-${i}`;

  useEffect(() => {
    document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // optionId only depends on baseId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const go = useCallback(
    (option: Option) => {
      const item: Recent =
        option.kind === "result"
          ? { url: option.result.url, page: option.result.page, heading: option.result.heading }
          : option.recent;
      const next = [item, ...recent.filter((r) => r.url !== item.url)].slice(0, MAX_RECENT);
      setStoredRecent(JSON.stringify(next));
      onClose();
      router.push(item.url);
    },
    [onClose, recent, router, setStoredRecent]
  );

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i - 1 + options.length) % options.length);
    } else if (event.key === "Home" && event.ctrlKey) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End" && event.ctrlKey) {
      event.preventDefault();
      setActive(options.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[active];
      if (option) go(option);
    }
  }

  const hasQuery = query.trim().length > 0;
  let announcement = "";
  if (hasQuery && status === "done") {
    announcement =
      results.length === 0
        ? t("noResults")
        : t("resultsOnPages", {
            results: t("resultCount", { count: results.length }),
            pages: t("pageCount", { count: groups.length }),
          });
  } else if (status === "error") {
    announcement = t("searchUnavailable");
  }

  const renderOption = (option: Option, i: number) => {
    const selected = i === active;
    const result = option.kind === "result" ? option.result : null;
    const recentItem = option.kind === "recent" ? option.recent : null;
    const heading = result ? result.heading : recentItem!.heading;
    const Icon = recentItem ? History : heading ? Hash : FileText;
    return (
      <li
        key={option.kind === "result" ? option.result.id : option.recent.url}
        id={optionId(i)}
        role="option"
        aria-selected={selected}
        onMouseMove={() => setActive(i)}
        onClick={() => go(option)}
        className={cn(
          "flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-3 py-2 text-sm text-foreground",
          selected && "bg-muted ring-1 ring-border",
          result?.heading && "ms-4"
        )}
      >
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {result ? (
              <Marked text={result.heading || result.page} terms={terms} />
            ) : (
              recentItem!.heading || recentItem!.page
            )}
          </span>
          {recentItem?.heading ? (
            <span className="block text-muted-foreground">{recentItem.page}</span>
          ) : null}
          {result?.excerpt ? (
            <span className="mt-0.5 block text-muted-foreground">
              <Marked text={result.excerpt} terms={terms} />
            </span>
          ) : null}
        </span>
      </li>
    );
  };

  return (
    <Dialog.Popup
      initialFocus={inputRef}
      className="fixed top-[10vh] left-1/2 z-50 flex max-h-[80vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
    >
      <Dialog.Title className="sr-only">{t("searchDocs")}</Dialog.Title>
      <div className="flex items-center gap-2 border-b border-border ps-4">
        <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-activedescendant={options.length > 0 ? optionId(active) : undefined}
          aria-autocomplete="list"
          aria-label={t("searchDocs")}
          placeholder={t("searchPlaceholder")}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-12 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        <Dialog.Close
          aria-label={t("closeSearch")}
          className={cn(touchTarget, focusRing, "me-1 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground")}
        >
          <X aria-hidden className="size-4" />
        </Dialog.Close>
      </div>

      {/* Scrolls with the arrow keys from the search box too; focusable for
          keyboards that Tab here (WCAG 2.1.1). */}
      <div
        tabIndex={0}
        role="region"
        aria-label={hasQuery ? t("searchResults") : t("recentSearches")}
        className={cn("min-h-0 flex-1 overflow-y-auto p-2", focusRing, "rounded-none focus-visible:ring-inset focus-visible:ring-offset-0")}
      >
        {!hasQuery && recent.length > 0 ? (
          <p id={`${baseId}-recent`} className="px-3 pt-2 pb-1 text-sm font-medium text-muted-foreground">
            {t("recent")}
          </p>
        ) : null}
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={hasQuery ? t("searchResults") : t("recentSearches")}
          className="flex flex-col gap-0.5"
        >
          {options.map(renderOption)}
        </ul>
        {hasQuery && status === "done" && results.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {t("noResultsFor", { query: query.trim() })}
          </p>
        ) : null}
        {status === "error" ? (
          <p className="px-3 py-6 text-center text-sm text-foreground">
            {t("searchOffline")}
          </p>
        ) : null}
        {!hasQuery && recent.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {t("searchHint")}
          </p>
        ) : null}
      </div>

      <div className="hidden items-center gap-4 border-t border-border px-4 py-2 text-sm text-muted-foreground sm:flex">
        <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> {t("keyMove")}</span>
        <span><Kbd>Enter</Kbd> {t("keyOpen")}</span>
        <span><Kbd>Esc</Kbd> {t("keyClose")}</span>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </Dialog.Popup>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-6 items-center justify-center rounded border border-border bg-background px-1.5 font-mono text-[0.8125rem] text-foreground",
        className
      )}
    >
      {children}
    </kbd>
  );
}
