/** Detects image type from magic bytes (never trust the client-supplied MIME type or extension). */
export type ImageKind = { mime: string; ext: string };

export function detectImage(buf: Uint8Array): ImageKind | null {
  const b = buf;
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return { mime: "image/gif", ext: "gif" };
  const riff = String.fromCharCode(b[0], b[1], b[2], b[3]);
  const webp = String.fromCharCode(b[8], b[9], b[10], b[11]);
  if (riff === "RIFF" && webp === "WEBP") return { mime: "image/webp", ext: "webp" };
  const ftyp = String.fromCharCode(b[4], b[5], b[6], b[7]);
  const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
  if (ftyp === "ftyp" && (brand === "avif" || brand === "avis")) return { mime: "image/avif", ext: "avif" };
  // SVG is intentionally not supported (scriptable).
  return null;
}

/** Reads pixel dimensions for PNG/JPEG/GIF/WebP when cheaply available. */
export function imageSize(buf: Uint8Array, kind: ImageKind): { width?: number; height?: number } {
  try {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (kind.ext === "png") return { width: dv.getUint32(16), height: dv.getUint32(20) };
    if (kind.ext === "gif") return { width: dv.getUint16(6, true), height: dv.getUint16(8, true) };
    if (kind.ext === "jpg") {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) return {};
        const marker = buf[i + 1];
        const len = dv.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: dv.getUint16(i + 5), width: dv.getUint16(i + 7) };
        }
        i += 2 + len;
      }
    }
    if (kind.ext === "webp") {
      const chunk = String.fromCharCode(buf[12], buf[13], buf[14], buf[15]);
      if (chunk === "VP8X") return { width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)) };
      if (chunk === "VP8 ") return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = dv.getUint32(21, true);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    /* ignore */
  }
  return {};
}
