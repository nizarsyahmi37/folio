#!/usr/bin/env node
/**
 * Prints the docs to a PDF from the /print page (every page in reading
 * order, with a cover and contents), using Chrome, Chromium or Edge already
 * on this machine. Needs Node.js 22 or later (for its built-in WebSocket).
 *
 *   npm run build && npm run export:pdf
 *   npm run export:pdf -- --url https://docs.example.com --out docs.pdf
 *
 * Without --url it starts `next start` on a free port for the build in
 * .next. Set CHROME_PATH to use a browser this script does not find.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

// Resolved like any import, so it is found when a workspace installs Next.js above the site.
const NEXT_BIN = createRequire(import.meta.url).resolve("next/dist/bin/next");

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i !== -1 ? args[i + 1] : undefined;
};
const out = path.resolve(option("--out") ?? "docs.pdf");

if (typeof WebSocket === "undefined") {
  console.error("✗ export:pdf needs Node.js 22 or later.");
  process.exit(1);
}

function findBrowser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = {
    darwin: [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ],
    win32: [
      `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env["PROGRAMFILES(X86)"]}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env["PROGRAMFILES(X86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`,
    ],
    linux: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"].flatMap(
      (name) => ["/usr/bin/", "/usr/local/bin/", "/snap/bin/"].map((dir) => dir + name)
    ),
  }[process.platform] ?? [];
  return candidates.find((file) => file && fs.existsSync(file));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitFor(url, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${url} did not respond within ${timeoutMs / 1000}s`);
}

/** Starts the browser and resolves with its DevTools WebSocket URL. */
function launch(browser, profile) {
  const child = spawn(
    browser,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  const ready = new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (chunk) => {
      log += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(log);
      if (match) resolve(match[1]);
    });
    child.once("exit", (code) => reject(new Error(`The browser exited (${code}):\n${log}`)));
  });
  return { child, ready };
}

/** A minimal Chrome DevTools Protocol client. */
function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else {
      for (const listener of listeners) listener(message);
    }
  });
  return new Promise((resolve, reject) => {
    socket.addEventListener("error", () => reject(new Error("Could not connect to the browser")));
    socket.addEventListener("open", () =>
      resolve({
        send(method, params = {}, sessionId) {
          const message = { id: ++id, method, params, ...(sessionId && { sessionId }) };
          return new Promise((res, rej) => {
            pending.set(message.id, { resolve: res, reject: rej });
            socket.send(JSON.stringify(message));
          });
        },
        once(method, sessionId) {
          return new Promise((res) => {
            const listener = (message) => {
              if (message.method === method && message.sessionId === sessionId) {
                listeners.delete(listener);
                res(message.params);
              }
            };
            listeners.add(listener);
          });
        },
        close: () => socket.close(),
      })
    );
  });
}

const browser = findBrowser();
if (!browser) {
  console.error("✗ No Chrome, Chromium or Edge found. Install one, or set CHROME_PATH.");
  process.exit(1);
}

let server;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "folio-pdf-"));
let chrome;

try {
  let site = option("--url");
  if (!site) {
    if (!fs.existsSync(".next/BUILD_ID")) throw new Error("No build found. Run `npm run build` first, or pass --url.");
    const port = await freePort();
    server = spawn(process.execPath, [NEXT_BIN, "start", "-p", String(port)], {
      stdio: "ignore",
    });
    site = `http://127.0.0.1:${port}`;
  }
  const pageUrl = `${site.replace(/\/+$/, "")}/print`;
  await waitFor(pageUrl);

  chrome = launch(browser, profile);
  const cdp = await connect(await chrome.ready);
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Emulation.setEmulatedMedia", { media: "print" }, sessionId);
  const loaded = cdp.once("Page.loadEventFired", sessionId);
  await cdp.send("Page.navigate", { url: pageUrl }, sessionId);
  await loaded;
  // Fonts, and diagrams drawn in the browser, before printing.
  await cdp.send(
    "Runtime.evaluate",
    {
      expression: `document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 1500)))`,
      awaitPromise: true,
    },
    sessionId
  );
  const { data } = await cdp.send(
    "Page.printToPDF",
    {
      printBackground: true,
      preferCSSPageSize: true,
      // Headings, lists, tables and alt text for screen readers, and bookmarks from the headings.
      generateTaggedPDF: true,
      generateDocumentOutline: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="width:100%;font-size:9px;color:#3b3029;text-align:center;font-family:serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    },
    sessionId
  );
  fs.writeFileSync(out, Buffer.from(data, "base64"));
  cdp.close();
  console.log(`✓ ${path.relative(process.cwd(), out) || out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome?.child.kill();
  server?.kill();
  // The browser may still hold files in its profile for a moment.
  setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500);
}
