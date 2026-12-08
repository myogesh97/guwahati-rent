// Some phone browsers add EXIF/XMP blocks to canvas output, which the server rejects
// (_shared/image-check.ts). Cut those blocks out of the encoded bytes before upload.
// Pixels are already upright, so the EXIF rotation tag is not needed.

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Drops APP1 (EXIF, XMP) and APP13 (IPTC) segments. */
function stripJpeg(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const parts = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (marker !== 0xe1 && marker !== 0xed) parts.push(b.subarray(i, end));
    i = end;
  }
  parts.push(b.subarray(i));
  return join(parts);
}

/** Drops EXIF and XMP chunks, clears their VP8X flags and fixes the RIFF size. */
function stripWebp(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts = [b.subarray(0, 12)];
  let i = 12;
  while (i + 8 <= b.length) {
    const fourcc = ascii(b, i, 4);
    const size = view.getUint32(i + 4, true);
    const end = i + 8 + size + (size % 2);
    if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
      const chunk = b.slice(i, end);
      if (fourcc === 'VP8X') chunk[8] &= ~0x0c;
      parts.push(chunk);
    }
    i = end;
  }
  const out = join(parts);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function stripMetadata(bytes: Uint8Array, ext: 'webp' | 'jpg'): Uint8Array<ArrayBuffer> {
  return ext === 'webp' ? stripWebp(bytes) : stripJpeg(bytes);
}
