import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readGitDates } from "../fs";
import { checkSnapshotPath } from "../snapshot";
import type { PulledFile, PullContext } from "./types";

/**
 * MDX and Markdown kept somewhere else: listed in a JSON manifest at a URL,
 * or in a Git repository. The files are used as they are, so MDX in them
 * runs like your own pages do: only point this at content you trust.
 */
export type MdxRemoteOptions = {
  /**
   * A JSON manifest listing the files, relative to it:
   * `{ "files": ["index.mdx", "guides/setup.mdx", "meta.json", "guides/diagram.png"] }`.
   */
  url?: string;
  /** Or a Git repository to clone: `https://github.com/acme/handbook.git`. */
  git?: string;
  /** Branch or tag to clone. Default: the repository's default branch. */
  branch?: string;
  /** Folder of the docs inside the repository. Default: its root. */
  dir?: string;
  /** Clone the whole history, for real "last updated" dates. Slower. */
  history?: boolean;
  /**
   * Environment variable with a token: sent as a bearer token to `url`, or
   * to the Git host over HTTPS (as GitHub's `x-access-token`). Default
   * `FOLIO_REMOTE_TOKEN`.
   */
  tokenEnv?: string;
};

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 20_000;

function tokenFor(options: MdxRemoteOptions, ctx: PullContext) {
  return ctx.env[options.tokenEnv ?? "FOLIO_REMOTE_TOKEN"] || undefined;
}

/** Only HTTPS, and plain HTTP to this machine (for testing). */
export function checkUrl(value: string): URL {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error(`remote-mdx: ${value} must use https://`);
  }
  return url;
}

/** The file list of a manifest: `["a.mdx"]` or `{ "files": ["a.mdx"] }`. */
export function parseManifest(data: unknown): string[] {
  const files = Array.isArray(data) ? data : (data as { files?: unknown } | null)?.files;
  if (!Array.isArray(files) || !files.every((file) => typeof file === "string")) {
    throw new Error('remote-mdx: the manifest must be a list of paths or { "files": [...] }');
  }
  if (files.length > MAX_FILES) throw new Error(`remote-mdx: the manifest lists more than ${MAX_FILES} files`);
  return files.map((file) => checkSnapshotPath(file.replace(/^\.\//, "")));
}

async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await run(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function pullManifest(options: MdxRemoteOptions & { url: string }, ctx: PullContext): Promise<PulledFile[]> {
  const base = checkUrl(options.url);
  const token = tokenFor(options, ctx);
  const headers: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  const get = async (url: URL, attempt = 1): Promise<Response> => {
    let response: Response;
    try {
      response = await ctx.fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(30_000) });
    } catch (error) {
      // A dropped connection: try twice more before giving up.
      if (attempt < 3) return new Promise((resolve) => setTimeout(resolve, attempt * 500)).then(() => get(url, attempt + 1));
      throw new Error(`remote-mdx: could not fetch ${url}: ${(error as Error).message}`);
    }
    if (response.status >= 500 && attempt < 3) return get(url, attempt + 1);
    if (!response.ok) throw new Error(`remote-mdx: ${url} answered HTTP ${response.status}`);
    const size = Number(response.headers.get("content-length") ?? 0);
    if (size > MAX_FILE_BYTES) throw new Error(`remote-mdx: ${url} is larger than 10 MB`);
    return response;
  };

  const files = parseManifest(await (await get(base)).json());
  ctx.log(`remote-mdx: ${files.length} files from ${base.origin}`);
  return mapLimit(files, 8, async (file) => {
    const url = new URL(file.split("/").map(encodeURIComponent).join("/"), base);
    if (url.origin !== base.origin) throw new Error(`remote-mdx: ${file} is not on ${base.origin}`);
    const response = await get(url);
    const modified = response.headers.get("last-modified");
    const lastModified = modified && !Number.isNaN(Date.parse(modified)) ? new Date(modified).toISOString() : undefined;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > MAX_FILE_BYTES) throw new Error(`remote-mdx: ${url} is larger than 10 MB`);
    return IMAGE.test(file) || bytes.includes(0)
      ? { path: file, base64: bytes.toString("base64"), lastModified }
      : { path: file, text: bytes.toString("utf8"), lastModified };
  });
}

/** Refuses Git's command-running transports and option-like arguments. */
export function checkGitUrl(value: string): string {
  if (value.startsWith("-") || /^(ext|fd)::/i.test(value) || !/^(https:\/\/|ssh:\/\/|git@|file:\/\/)/.test(value)) {
    throw new Error(`remote-mdx: ${value} is not an https://, ssh:// or git@ repository URL`);
  }
  return value;
}

function walk(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(/*turbopackIgnore: true*/ dir, entry.name);
    if (entry.isDirectory()) walk(root, full, out);
    else if (entry.isFile()) out.push(path.relative(root, full).split(path.sep).join("/"));
    if (out.length > MAX_FILES) throw new Error(`remote-mdx: more than ${MAX_FILES} files in the repository`);
  }
  return out;
}

function pullGit(options: MdxRemoteOptions & { git: string }, ctx: PullContext): PulledFile[] {
  const url = checkGitUrl(options.git);
  const temp = fs.mkdtempSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ os.tmpdir(), "folio-git-"));
  try {
    const token = tokenFor(options, ctx);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_ALLOW_PROTOCOL: "https:ssh:file",
      // The token goes in an environment variable, not the command line.
      ...(token && url.startsWith("https://")
        ? {
            GIT_CONFIG_COUNT: "1",
            GIT_CONFIG_KEY_0: "http.extraHeader",
            GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
          }
        : {}),
    };
    const args = ["clone", "--quiet", "--single-branch", ...(options.history ? ["--filter=blob:none"] : ["--depth", "1"])];
    if (options.branch) args.push("--branch", options.branch);
    execFileSync("git", [...args, "--", url, temp], { env, stdio: ["ignore", "ignore", "pipe"], timeout: 300_000 });

    const root = path.resolve(/*turbopackIgnore: true*/ temp, options.dir ?? ".");
    if (root !== temp && !root.startsWith(temp + path.sep)) throw new Error(`remote-mdx: dir ${options.dir} is outside the repository`);
    if (!fs.existsSync(/*turbopackIgnore: true*/ root)) throw new Error(`remote-mdx: ${options.dir} is not in ${url}`);
    const dates = readGitDates(root);
    const files = walk(root);
    ctx.log(`remote-mdx: ${files.length} files from ${url.replace(/\/\/[^@/]+@/, "//")}`);
    return files.flatMap((file): PulledFile[] => {
      const full = path.join(/*turbopackIgnore: true*/ root, file);
      if (fs.statSync(/*turbopackIgnore: true*/ full).size > MAX_FILE_BYTES) {
        ctx.log(`remote-mdx: skipped ${file}, larger than 10 MB`);
        return [];
      }
      const lastModified = (dates.get(file) ?? fs.statSync(/*turbopackIgnore: true*/ full).mtime).toISOString();
      const bytes = fs.readFileSync(/*turbopackIgnore: true*/ full);
      const binary = IMAGE.test(file) || bytes.includes(0);
      return [binary ? { path: file, base64: bytes.toString("base64"), lastModified } : { path: file, text: bytes.toString("utf8"), lastModified }];
    });
  } finally {
    fs.rmSync(/*turbopackIgnore: true*/ temp, { recursive: true, force: true });
  }
}

export async function pullRemoteMdx(options: MdxRemoteOptions, ctx: PullContext): Promise<PulledFile[]> {
  if (options.url && options.git) throw new Error("remote-mdx: set url or git, not both");
  if (options.url) return pullManifest({ ...options, url: options.url }, ctx);
  if (options.git) return pullGit({ ...options, git: options.git }, ctx);
  throw new Error("remote-mdx: set url (a JSON manifest) or git (a repository)");
}
