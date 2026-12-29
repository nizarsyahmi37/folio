// node --test scripts/personalize-test.mjs
// Runs the scaffold answers against the app's real lib/site-config.ts and
// lib/i18n.ts, so a change to either that breaks them fails here.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseLanguages, personalize, titleFromDir, validateOptions } from "../lib/personalize.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function site() {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "folio-personalize-"));
  mkdirSync(join(dir, "lib"));
  for (const file of ["lib/site-config.ts", "lib/i18n.ts"]) cpSync(join(repoRoot, file), join(dir, file));
  return dir;
}

test("sets the name, URL, theme and languages", () => {
  const dir = site();
  try {
    const warnings = personalize(dir, {
      name: 'Acme "Docs"',
      url: "https://docs.acme.dev/",
      theme: "ink",
      languages: ["fr", "en"],
      search: "builtin",
    });
    assert.deepEqual(warnings, []);
    const config = readFileSync(join(dir, "lib/site-config.ts"), "utf8");
    assert.match(config, /^\s*name: "Acme \\"Docs\\"",$/m);
    assert.match(config, /url: process\.env\.NEXT_PUBLIC_SITE_URL \?\? "https:\/\/docs\.acme\.dev",/);
    assert.match(config, /^\s*theme: "ink",$/m);
    const i18n = readFileSync(join(dir, "lib/i18n.ts"), "utf8");
    assert.match(i18n, /defaultLanguage: "fr",\n\s*languages: \["fr", "en"\],/);
    // The type and the docs comment above it are left alone.
    assert.match(i18n, /defaultLanguage: string;\n\s*languages: string\[\];/);
    assert.equal(existsSync(join(dir, ".env.local")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("writes Algolia and AdSense settings to .env.local, leaving blanks commented", () => {
  const dir = site();
  try {
    personalize(dir, { search: "algolia", algolia: { appId: "ABC123", searchKey: "", indexName: "docs" }, adsense: "ca-pub-1234567890123456" });
    const env = readFileSync(join(dir, ".env.local"), "utf8");
    assert.match(env, /^NEXT_PUBLIC_ALGOLIA_APP_ID=ABC123$/m);
    assert.match(env, /^# NEXT_PUBLIC_ALGOLIA_SEARCH_KEY=$/m);
    assert.match(env, /^NEXT_PUBLIC_ALGOLIA_INDEX=docs$/m);
    assert.match(env, /^# ALGOLIA_ADMIN_KEY=$/m);
    assert.match(env, /^NEXT_PUBLIC_ADSENSE_CLIENT_ID=ca-pub-1234567890123456$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("refuses answers that would break the site", () => {
  assert.throws(() => validateOptions({ url: "docs.acme.dev" }), /not a URL/);
  assert.throws(() => validateOptions({ url: "javascript:alert(1)" }), /https/);
  assert.throws(() => validateOptions({ theme: "neon" }), /theme must be/);
  assert.throws(() => validateOptions({ adsense: "pub-1" }), /AdSense/);
  assert.throws(() => validateOptions({ algolia: { appId: "a.b/c" } }), /Algolia/);
  assert.throws(() => parseLanguages("en, french!"), /language tag/);
  assert.deepEqual(parseLanguages("en, fr fr,pt-BR"), ["en", "fr", "pt-BR"]);
  assert.equal(titleFromDir("my-docs"), "My docs");
});

test("warns instead of failing when the template has moved on", () => {
  const dir = site();
  try {
    rmSync(join(dir, "lib/i18n.ts"));
    const warnings = personalize(dir, { name: "X", languages: ["en"] });
    assert.deepEqual(warnings, []);
    cpSync(join(repoRoot, "lib/i18n.ts"), join(dir, "lib/i18n.ts"));
    const empty = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "folio-personalize-"));
    assert.deepEqual(personalize(empty, { name: "X" }), ["lib/site-config.ts is missing; name, URL and theme were not set"]);
    rmSync(empty, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
