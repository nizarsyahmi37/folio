#!/usr/bin/env node
// `npm run edit`: the development server with the page editor at /edit.
// It listens on this computer only (127.0.0.1), because the editor writes
// to content/docs. Pass a port with `npm run edit -- --port 4000`.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const NEXT_BIN = createRequire(import.meta.url).resolve("next/dist/bin/next");
const args = process.argv.slice(2).filter((arg) => !/^(-H|--hostname)(=|$)/.test(arg));
const port = (() => {
  const i = args.findIndex((arg) => arg === "-p" || arg === "--port");
  return i === -1 ? "3000" : args[i + 1];
})();

console.log(`\n  Edit pages at http://localhost:${port}/edit\n`);
const child = spawn(process.execPath, [NEXT_BIN, "dev", "--hostname", "127.0.0.1", ...args], {
  stdio: "inherit",
  env: { ...process.env, FOLIO_EDITOR: "1" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
