/**
 * Type and pixel size of an uploaded logo from its bytes (never trust the
 * file name or the browser's content type). PNG, JPEG and WebP only: no SVG,
 * which can carry scripts.
 */
export interface ImageInfo {
  type: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
}

export function imageInfo(b: Uint8Array): ImageInfo | null {
  const u32be = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const ok = (info: ImageInfo) => (info.width > 0 && info.height > 0 && info.width <= 10000 && info.height <= 10000 ? info : null);

  // PNG: signature, then the IHDR chunk with width and height.
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && String.fromCharCode(...b.slice(12, 16)) === "IHDR") {
    return ok({ type: "image/png", width: u32be(16), height: u32be(20) });
  }
  // JPEG: walk the markers to the first start-of-frame.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      const len = u16be(i + 2);
      if ((marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return ok({ type: "image/jpeg", height: u16be(i + 5), width: u16be(i + 7) });
      }
      i += 2 + len;
    }
    return null;
  }
  // WebP: RIFF....WEBP, then VP8 / VP8L / VP8X.
  if (b.length >= 30 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") {
    const chunk = String.fromCharCode(...b.slice(12, 16));
    if (chunk === "VP8 ") return ok({ type: "image/webp", width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff });
    if (chunk === "VP8L") {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return ok({ type: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 });
    }
    if (chunk === "VP8X") return ok({ type: "image/webp", width: u24le(24) + 1, height: u24le(27) + 1 });
  }
  return null;
}
