import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { packageDir } from "./package-dir";

let root: string;
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function install(dir: string, name: string) {
  const pkg = path.join(dir, "node_modules", name);
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(path.join(pkg, "package.json"), "{}");
  return pkg;
}

describe("packageDir", () => {
  it("finds a package next to the site, or hoisted to a workspace above it", () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-pkg-"));
    const site = path.join(root, "apps", "docs");
    fs.mkdirSync(site, { recursive: true });
    const hoisted = install(root, "@scope/hoisted");
    const local = install(site, "local");
    install(root, "local");
    expect(packageDir("@scope/hoisted", site)).toBe(hoisted);
    expect(packageDir("local", site)).toBe(local);
    expect(() => packageDir("missing", site)).toThrow(/Cannot find the package "missing"/);
  });
});
