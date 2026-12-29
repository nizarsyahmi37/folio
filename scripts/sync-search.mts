/**
 * Uploads the docs to Algolia when it is the search provider
 * (lib/search/algolia.ts). Runs after `npm run build` and
 * `npm run build:static`; does nothing until these are set:
 *
 *   NEXT_PUBLIC_ALGOLIA_APP_ID, NEXT_PUBLIC_ALGOLIA_INDEX, ALGOLIA_ADMIN_KEY
 *
 * The records go to a temporary index that then replaces the live one, so
 * search keeps working while it runs and deleted pages disappear.
 *
 *   npm run sync:search
 */
import { getDocsFor } from "../lib/docs";
import { i18n } from "../lib/i18n";
import { ALGOLIA_SETTINGS, algoliaRecords, type AlgoliaRecord } from "../lib/search/algolia";
import { buildSearchIndex } from "../lib/search/build-index";

const appId = process.env.NEXT_PUBLIC_ALGOLIA_APP_ID?.trim() ?? "";
const indexName = process.env.NEXT_PUBLIC_ALGOLIA_INDEX?.trim() ?? "";
const adminKey = process.env.ALGOLIA_ADMIN_KEY?.trim() ?? "";

if (!appId || !indexName || !adminKey) {
  if (appId || indexName || adminKey) {
    console.warn("sync:search: set NEXT_PUBLIC_ALGOLIA_APP_ID, NEXT_PUBLIC_ALGOLIA_INDEX and ALGOLIA_ADMIN_KEY to upload the docs to Algolia.");
  }
  process.exit(0);
}
if (!/^[A-Z0-9]{6,20}$/i.test(appId) || !/^[\w.-]{1,200}$/.test(indexName)) {
  console.error("sync:search: NEXT_PUBLIC_ALGOLIA_APP_ID or NEXT_PUBLIC_ALGOLIA_INDEX is not valid.");
  process.exit(1);
}

const host = `https://${appId}.algolia.net`;

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(host + path, {
      method,
      headers: {
        "X-Algolia-Application-Id": appId,
        "X-Algolia-API-Key": adminKey,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return (await response.json()) as T;
    if (response.status >= 500 && attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      continue;
    }
    throw new Error(`Algolia ${method} ${path}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
}

async function waitFor(index: string, taskID: number) {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const { status } = await call<{ status: string }>("GET", `/1/indexes/${encodeURIComponent(index)}/task/${taskID}`);
    if (status === "published") return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Algolia task ${taskID} on ${index} did not finish in 5 minutes`);
}

// The public docs: no drafts, no pages with `access`.
const records: AlgoliaRecord[] = i18n.languages.flatMap((lang) => algoliaRecords(buildSearchIndex(getDocsFor(null, lang, false).pages), lang));
const temporary = `${indexName}_tmp_${Date.now()}`;
const tmp = encodeURIComponent(temporary);

// Keep synonyms and rules set up in the Algolia dashboard.
try {
  const copied = await call<{ taskID: number }>("POST", `/1/indexes/${encodeURIComponent(indexName)}/operation`, {
    operation: "copy",
    destination: temporary,
    scope: ["synonyms", "rules"],
  });
  await waitFor(indexName, copied.taskID);
} catch (error) {
  // The first upload: there is no index to copy from yet.
  if (!String(error).includes("HTTP 404")) throw error;
}
const settings = await call<{ taskID: number }>("PUT", `/1/indexes/${tmp}/settings`, ALGOLIA_SETTINGS);
await waitFor(temporary, settings.taskID);
for (let i = 0; i < records.length; i += 1000) {
  const batch = records.slice(i, i + 1000).map((body) => ({ action: "addObject", body }));
  const { taskID } = await call<{ taskID: number }>("POST", `/1/indexes/${tmp}/batch`, { requests: batch });
  await waitFor(temporary, taskID);
}
const moved = await call<{ taskID: number }>("POST", `/1/indexes/${tmp}/operation`, {
  operation: "move",
  destination: indexName,
});
await waitFor(temporary, moved.taskID);
console.log(`sync:search: uploaded ${records.length} records to Algolia index ${indexName}.`);
