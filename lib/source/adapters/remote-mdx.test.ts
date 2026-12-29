import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { pullSource } from ".";
import { checkGitUrl, checkUrl, parseManifest } from "./remote-mdx";

const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function fakeFetch(files: Record<string, string | Uint8Array>, seen: { url: string; headers: Record<string, string> }[] = []) {
  return (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const body = files[url];
    if (body === undefined) return new Response("missing", { status: 404 });
    return new Response(body as BodyInit, { headers: { "last-modified": "Wed, 01 May 2024 10:00:00 GMT" } });
  }) as typeof fetch;
}

describe("manifests", () => {
  it("accepts a list or { files }", () => {
    expect(parseManifest(["index.mdx", "./guides/a.mdx"])).toEqual(["index.mdx", "guides/a.mdx"]);
    expect(parseManifest({ files: ["meta.json"] })).toEqual(["meta.json"]);
    expect(() => parseManifest({ files: [1] })).toThrow(/list of paths/);
    expect(() => parseManifest(["../secret.mdx"])).toThrow(/Content source file/);
  });

  it("needs https, except on this machine", () => {
    expect(checkUrl("https://example.com/folio.json").host).toBe("example.com");
    expect(checkUrl("http://localhost:4000/folio.json").port).toBe("4000");
    expect(() => checkUrl("http://example.com/folio.json")).toThrow(/https/);
    expect(() => checkUrl("file:///etc/passwd")).toThrow(/https/);
  });

  it("fetches every file next to the manifest, with the token", async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const files = await pullSource(
      { type: "remote-mdx", url: "https://docs.example.com/v1/folio.json" },
      {
        env: { FOLIO_REMOTE_TOKEN: "t0ken" },
        fetch: fakeFetch(
          {
            "https://docs.example.com/v1/folio.json": JSON.stringify({ files: ["index.mdx", "guides/my page.mdx", "guides/pic.png"] }),
            "https://docs.example.com/v1/index.mdx": "# Home",
            "https://docs.example.com/v1/guides/my%20page.mdx": "# Page",
            "https://docs.example.com/v1/guides/pic.png": new Uint8Array([137, 80]),
          },
          seen
        ),
      }
    );
    expect(files).toEqual([
      { path: "index.mdx", text: "# Home", lastModified: "2024-05-01T10:00:00.000Z" },
      { path: "guides/my page.mdx", text: "# Page", lastModified: "2024-05-01T10:00:00.000Z" },
      { path: "guides/pic.png", base64: Buffer.from([137, 80]).toString("base64"), lastModified: "2024-05-01T10:00:00.000Z" },
    ]);
    expect(seen.every((request) => request.headers.authorization === "Bearer t0ken")).toBe(true);
  });

  it("fails when a file is missing", async () => {
    await expect(
      pullSource(
        { type: "remote-mdx", url: "https://docs.example.com/folio.json" },
        { env: {}, fetch: fakeFetch({ "https://docs.example.com/folio.json": '["gone.mdx"]' }) }
      )
    ).rejects.toThrow(/HTTP 404/);
  });
});

describe("git", () => {
  it("refuses transports that run commands", () => {
    expect(checkGitUrl("https://github.com/acme/docs.git")).toBe("https://github.com/acme/docs.git");
    expect(checkGitUrl("git@github.com:acme/docs.git")).toBe("git@github.com:acme/docs.git");
    expect(() => checkGitUrl("ext::sh -c touch% /tmp/pwned")).toThrow();
    expect(() => checkGitUrl("--upload-pack=touch /tmp/x")).toThrow();
    expect(() => checkGitUrl("/local/path")).toThrow();
  });

  it("clones a folder of a repository", async () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), "folio-repo-"));
    temp.push(repo);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "ignore", env: { ...process.env, GIT_AUTHOR_DATE: "2024-03-01T12:00:00Z", GIT_COMMITTER_DATE: "2024-03-01T12:00:00Z" } });
    git("init", "-q", "-b", "main");
    fs.mkdirSync(path.join(repo, "docs/guides"), { recursive: true });
    fs.writeFileSync(path.join(repo, "docs/index.mdx"), "# Home\n");
    fs.writeFileSync(path.join(repo, "docs/guides/a.mdx"), "# A\n");
    fs.writeFileSync(path.join(repo, "README.md"), "Not docs\n");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "docs");

    const files = await pullSource({ type: "remote-mdx", git: `file://${repo}`, dir: "docs" }, { env: {} });
    expect(files.map((f) => f.path).sort()).toEqual(["guides/a.mdx", "index.mdx"]);
    expect(files.find((f) => f.path === "index.mdx")).toMatchObject({ text: "# Home\n", lastModified: "2024-03-01T12:00:00.000Z" });
    await expect(pullSource({ type: "remote-mdx", git: `file://${repo}`, dir: "../.." }, { env: {} })).rejects.toThrow(/outside/);
  }, 30_000);
});
