"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { focusRing } from "@/lib/a11y";
import { COLLECTIONS, type Collection } from "@/lib/editor/collections";
import { cn } from "@/lib/utils";

/** Creates a docs page, blog post or changelog entry and opens it in the editor. */
export function NewPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [collection, setCollection] = useState<Collection>("docs");
  const kind = COLLECTIONS.find((c) => c.name === collection)!;

  async function create(form: HTMLFormElement) {
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    let file = String(data.get("path") ?? "").trim().replace(/^\/+/, "");
    if (file && !/\.mdx?$/.test(file)) file += ".mdx";
    const path = `${collection}/${file}`;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/edit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "create", path, title }),
    });
    const result = (await response.json()) as { ok: boolean; error?: string };
    setBusy(false);
    if (!result.ok) return setError(result.error ?? "The file could not be created.");
    router.push(`/edit/${path}`);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void create(e.currentTarget);
      }}
      aria-labelledby="new-page-heading"
      className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"
    >
      <h2 id="new-page-heading" className="font-serif text-xl sm:col-span-4">
        New page
      </h2>
      <label className="grid gap-1 text-sm">
        Kind
        <select
          name="collection"
          value={collection}
          onChange={(e) => setCollection(e.target.value as Collection)}
          className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-2")}
        >
          {COLLECTIONS.map((c) => (
            <option key={c.name} value={c.name}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Title
        <input name="title" required className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3")} />
      </label>
      <label className="grid gap-1 text-sm">
        File, inside {kind.folder}
        <input
          name="path"
          required
          placeholder={kind.placeholder}
          aria-describedby={error ? "new-page-error" : undefined}
          aria-invalid={error ? true : undefined}
          className={cn(focusRing, "min-h-11 rounded-md border border-input bg-background px-3 font-mono")}
        />
      </label>
      <Button type="submit" disabled={busy}>
        Create
      </Button>
      {error ? (
        <p id="new-page-error" role="alert" className="text-sm text-destructive sm:col-span-4">
          {error}
        </p>
      ) : null}
    </form>
  );
}
