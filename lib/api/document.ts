import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";

/** A parsed spec file (OpenAPI, AsyncAPI or GraphQL introspection JSON). */
export type ApiDocument = Record<string, unknown> & { readonly __file: string };

/** The last version read of each file, with its contents hash. */
const cache = new Map<string, { hash: string; value: ApiDocument }>();

/** Paths in config and components start at the project root. */
export function resolveSpecPath(file: string): string {
  return path.isAbsolute(file) ? file : path.resolve(/*turbopackIgnore: true*/ process.cwd(), file);
}

/** Reads a YAML or JSON spec, cached by its contents. */
export function loadDocument(file: string): ApiDocument {
  const full = resolveSpecPath(file);
  const text = fs.readFileSync(/*turbopackIgnore: true*/ full, "utf8");
  const hash = createHash("sha1").update(text).digest("hex");
  const hit = cache.get(full);
  if (hit?.hash === hash) return hit.value;
  let data: unknown;
  try {
    data = /\.json$/i.test(full) ? JSON.parse(text) : parseYaml(text);
  } catch (error) {
    throw new Error(`${path.relative(process.cwd(), full)}: ${(error as Error).message}`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`${path.relative(process.cwd(), full)}: not an API description`);
  }
  const doc = Object.assign(data as Record<string, unknown>, { __file: full }) as ApiDocument;
  cache.set(full, { hash, value: doc });
  return doc;
}

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `#/components/schemas/Note` → `Note`. */
export function refName(ref: string): string {
  return decodeURIComponent(ref.split("/").pop() ?? ref).replace(/~1/g, "/").replace(/~0/g, "~");
}

/** The value a local `$ref` (`#/components/schemas/Note`) points to. */
export function lookup(doc: ApiDocument, ref: string): unknown {
  if (!ref.startsWith("#/")) {
    throw new Error(`${path.relative(process.cwd(), doc.__file)}: only local $refs (#/...) are supported, not ${ref}`);
  }
  let value: unknown = doc;
  for (const raw of ref.slice(2).split("/")) {
    const key = decodeURIComponent(raw).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!isObject(value) && !Array.isArray(value)) value = undefined;
    else value = (value as Json)[key];
    if (value === undefined) {
      throw new Error(`${path.relative(process.cwd(), doc.__file)}: $ref ${ref} points to nothing`);
    }
  }
  return value;
}

/** Follows `$ref`s until a value that is not one. */
export function deref<T = Json>(doc: ApiDocument, value: unknown): T {
  let current = value;
  for (let i = 0; i < 32 && isObject(current) && typeof current.$ref === "string"; i++) {
    current = lookup(doc, current.$ref);
  }
  return current as T;
}

/** The text of a Markdown description, or undefined when empty. */
export function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** `GET /notes/{id}` → `get-notes-id`; also used for page file names. */
export function slugify(value: string): string {
  return (
    value
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "index"
  );
}
