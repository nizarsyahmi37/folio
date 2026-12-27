import { inflateRawSync } from "node:zlib";

/** Reads the local entries of a ZIP, in order: enough to check what `zip()` writes. */
export function unzip(buffer: Buffer): { path: string; method: number; data: Buffer }[] {
  const entries: { path: string; method: number; data: Buffer }[] = [];
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8);
    const size = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const start = offset + 30 + nameLength + extraLength;
    const raw = buffer.subarray(start, start + size);
    entries.push({
      path: buffer.toString("utf8", offset + 30, offset + 30 + nameLength),
      method,
      data: method === 8 ? inflateRawSync(raw) : Buffer.from(raw),
    });
    offset = start + size;
  }
  return entries;
}
