import { describe, expect, it } from "vitest";
import { sanitizedImage } from "../src/modules/vehicles/local-media";

describe("local image validation", () => {
  it("accepts matching PNG bytes and rejects declared-type mismatch", () => {
    const signature = Buffer.from([137,80,78,71,13,10,26,10]);
    const chunk = (type: string, data = Buffer.alloc(0)) => { const header = Buffer.alloc(8); header.writeUInt32BE(data.length, 0); header.write(type, 4); return Buffer.concat([header, data, Buffer.alloc(4)]); };
    const bytes = Buffer.concat([signature, chunk("IHDR", Buffer.alloc(13)), chunk("IDAT", Buffer.from([1])), chunk("IEND")]);
    expect(sanitizedImage(bytes, "image/png")?.mime).toBe("image/png");
    expect(sanitizedImage(bytes, "image/jpeg")).toBeUndefined();
    expect(sanitizedImage(Buffer.from("<svg/>"), "image/svg+xml")).toBeUndefined();
  });

  it("removes JPEG EXIF application segment", () => {
    const exifPayload = Buffer.from("Exif\0\0private-metadata");
    const exif = Buffer.alloc(4 + exifPayload.length); exif[0] = 0xff; exif[1] = 0xe1; exif.writeUInt16BE(exifPayload.length + 2, 2); exifPayload.copy(exif, 4);
    const bytes = Buffer.concat([Buffer.from([0xff,0xd8]), exif, Buffer.from([0xff,0xda,0x00,0x02,0x01,0x02,0xff,0xd9])]);
    const result = sanitizedImage(bytes, "image/jpeg");
    expect(result?.mime).toBe("image/jpeg");
    expect(result?.bytes.includes(Buffer.from("private-metadata"))).toBe(false);
  });
});
