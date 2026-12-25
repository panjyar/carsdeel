import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { env } from "../../config/env";

const storageRoot = resolve(process.cwd(), "local-storage", "vehicle-media");

export function localObjectKey(): string { return `${randomUUID()}.image`; }
export async function saveLocalImage(objectKey: string, bytes: Buffer): Promise<void> {
  if (objectKey !== `${objectKey.split(/[\\/]/).at(-1)}` || objectKey.includes("..")) throw new Error("Invalid media object key");
  await mkdir(storageRoot, { recursive: true });
  const destination = resolve(storageRoot, objectKey);
  if (!destination.startsWith(`${storageRoot}\\`) && !destination.startsWith(`${storageRoot}/`)) throw new Error("Invalid media object key");
  await writeFile(destination, bytes, { flag: "wx" });
}
export async function readLocalImage(objectKey: string): Promise<Buffer> {
  if (objectKey !== `${objectKey.split(/[\\/]/).at(-1)}` || objectKey.includes("..")) throw new Error("Invalid media object key");
  return readFile(resolve(storageRoot, objectKey));
}

export function sanitizedImage(bytes: Buffer, declaredMime: string): { bytes: Buffer; mime: string } | undefined {
  if (declaredMime === "image/png" && bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    const chunks: Buffer[] = [bytes.subarray(0, 8)]; let offset = 8; let hasImage = false;
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset); const end = offset + 12 + length;
      if (end > bytes.length) return undefined;
      const type = bytes.toString("ascii", offset + 4, offset + 8);
      if (type === "IDAT") hasImage = true;
      if (type !== "eXIf") chunks.push(bytes.subarray(offset, end));
      offset = end;
      if (type === "IEND") break;
    }
    if (!hasImage) return undefined;
    return { bytes: Buffer.concat(chunks), mime: "image/png" };
  }
  if (declaredMime === "image/webp" && bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunks: Buffer[] = []; let offset = 12; let hasImage = false;
    while (offset + 8 <= bytes.length) {
      const size = bytes.readUInt32LE(offset + 4); const end = offset + 8 + size + (size % 2);
      if (end > bytes.length) return undefined;
      const type = bytes.toString("ascii", offset, offset + 4);
      if (["VP8 ", "VP8L", "VP8X"].includes(type)) hasImage = true;
      if (type !== "EXIF") chunks.push(bytes.subarray(offset, end));
      offset = end;
    }
    if (!hasImage) return undefined;
    const body = Buffer.concat([Buffer.from("WEBP"), ...chunks]);
    const header = Buffer.alloc(8); header.write("RIFF", 0); header.writeUInt32LE(body.length, 4);
    return { bytes: Buffer.concat([header, body]), mime: "image/webp" };
  }
  if (declaredMime === "image/jpeg" && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const chunks: Buffer[] = [bytes.subarray(0, 2)]; let offset = 2; let hasScan = false;
    while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1];
      if (marker === 0xda) { chunks.push(bytes.subarray(offset)); hasScan = true; break; }
      if (marker === 0xd9) { chunks.push(bytes.subarray(offset, offset + 2)); break; }
      const length = bytes.readUInt16BE(offset + 2); const end = offset + 2 + length;
      if (length < 2 || end > bytes.length) return undefined;
      const isExif = marker === 0xe1 && bytes.toString("ascii", offset + 4, Math.min(end, offset + 10)) === "Exif\0\0";
      if (!isExif) chunks.push(bytes.subarray(offset, end));
      offset = end;
    }
    if (!hasScan) return undefined;
    return { bytes: Buffer.concat(chunks), mime: "image/jpeg" };
  }
  return undefined;
}

export function localStorageEnabled(): boolean { return env.NODE_ENV !== "production"; }
