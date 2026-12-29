import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkSnapshotPath, readSnapshotVersion, snapshotVersion, writeSnapshot } from "./snapshot";

const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("checkSnapshotPath", () => {
  it("accepts plain relative paths", () => {
    expect(checkSnapshotPath("guides/setup.mdx")).toBe("guides/setup.mdx");
  });

  it.each(["", "/etc/passwd", "../x.mdx", "a/../../x", "a//b.mdx", ".env", "a/.git/config", "a\\b.mdx", "C:/x.mdx", "a\0b"])(
    "refuses %j",
    (file) => {
      expect(() => checkSnapshotPath(file)).toThrow(/Content source file/);
    }
  );
});

describe("writeSnapshot", () => {
  it("writes the files, their dates and the version, replacing the last snapshot", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-snapshot-"));
    temp.push(root);
    const dir = path.join(root, "content");
    const files = [
      { path: "index.mdx", text: "# Home\n", lastModified: "2024-05-01T10:00:00.000Z" },
      { path: "guides/pic.png", base64: Buffer.from([137, 80, 78, 71]).toString("base64") },
    ];
    writeSnapshot(dir, files);
    expect(fs.readFileSync(path.join(dir, "index.mdx"), "utf8")).toBe("# Home\n");
    expect([...fs.readFileSync(path.join(dir, "guides/pic.png"))]).toEqual([137, 80, 78, 71]);
    expect(fs.statSync(path.join(dir, "index.mdx")).mtime.toISOString()).toBe("2024-05-01T10:00:00.000Z");
    expect(readSnapshotVersion(dir)).toBe(snapshotVersion(files));

    writeSnapshot(dir, [{ path: "other.mdx", text: "# Other\n" }]);
    expect(fs.existsSync(path.join(dir, "index.mdx"))).toBe(false);
    expect(fs.readdirSync(root)).toEqual(["content"]);
  });

  it("keeps the last snapshot when a path is unsafe or doubled", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-snapshot-"));
    temp.push(root);
    const dir = path.join(root, "content");
    writeSnapshot(dir, [{ path: "index.mdx", text: "# Home\n" }]);
    expect(() => writeSnapshot(dir, [{ path: "../escape.mdx", text: "x" }])).toThrow();
    expect(() => writeSnapshot(dir, [{ path: "A.mdx", text: "x" }, { path: "a.mdx", text: "y" }])).toThrow(/two files/);
    expect(fs.readFileSync(path.join(dir, "index.mdx"), "utf8")).toBe("# Home\n");
  });

  it("versions change with any file", () => {
    const a = snapshotVersion([{ path: "a.mdx", text: "1" }]);
    expect(snapshotVersion([{ path: "a.mdx", text: "2" }])).not.toBe(a);
    expect(snapshotVersion([{ path: "a.mdx", text: "1" }])).toBe(a);
  });
});
