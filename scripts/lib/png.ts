/** Tiny dependency-free PNG encoder used to generate labelled demo artwork offline. */
import zlib from "node:zlib";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Soft diagonal gradient with a subtle centred shape — clearly abstract placeholder art. */
export function gradientPng(width: number, height: number, from: string, to: string, shape: "circle" | "arch" | "none" = "circle"): Buffer {
  const a = hex(from);
  const b = hex(to);
  const raw = Buffer.alloc((width * 3 + 1) * height);
  const cx = width / 2;
  const cy = height * 0.55;
  const r = Math.min(width, height) * 0.28;
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const t = (x / width) * 0.4 + (y / height) * 0.6;
      let px = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
      const dx = x - cx;
      const dy = y - cy;
      const inside = shape === "circle" ? dx * dx + dy * dy < r * r : shape === "arch" ? Math.abs(dx) < r && (dy > 0 ? dy < r * 1.2 : dx * dx + dy * dy < r * r) : false;
      if (inside) px = px.map((v) => v + (255 - v) * 0.18);
      const o = row + 1 + x * 3;
      raw[o] = Math.round(px[0]);
      raw[o + 1] = Math.round(px[1]);
      raw[o + 2] = Math.round(px[2]);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
