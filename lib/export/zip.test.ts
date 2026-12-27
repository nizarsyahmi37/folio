import { describe, expect, it } from "vitest";
import { unzip } from "./test-unzip";
import { crc32, zip } from "./zip";

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("zip", () => {
  it("writes files in order, stored or deflated, with an end record", () => {
    const text = "hello ".repeat(200);
    const out = zip([
      { path: "mimetype", data: "application/epub+zip", store: true },
      { path: "a/b.txt", data: text },
      { path: "bin", data: new Uint8Array([0, 1, 2, 255]) },
    ]);
    const entries = unzip(out);
    expect(entries.map((e) => e.path)).toEqual(["mimetype", "a/b.txt", "bin"]);
    expect(entries[0]).toMatchObject({ method: 0 });
    expect(entries[0].data.toString()).toBe("application/epub+zip");
    expect(entries[1].method).toBe(8);
    expect(entries[1].data.toString()).toBe(text);
    expect([...entries[2].data]).toEqual([0, 1, 2, 255]);
    // End of central directory: signature, then 3 entries.
    const end = out.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    expect(end).toBeGreaterThan(0);
    expect(out.readUInt16LE(end + 10)).toBe(3);
  });

  it("stores the CRC of each file in its header", () => {
    const out = zip([{ path: "x", data: "123456789" }]);
    expect(out.readUInt32LE(14)).toBe(0xcbf43926);
  });
});
