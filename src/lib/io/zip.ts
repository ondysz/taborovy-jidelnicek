/** Minimální ZIP: xlsx a docx jsou archivy s XML, víc než tohle na ně není potřeba. */

export async function readZip(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Soubor není platný xlsx ani docx.');
  const files = new Map<string, string>();
  let pos = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(pos + 10, true);
    const size = view.getUint32(pos + 20, true);
    const nameLength = view.getUint16(pos + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, pos + 46, nameLength));
    const local = view.getUint32(pos + 42, true);
    if (/\.(xml|rels)$/.test(name)) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = new Blob([new Uint8Array(buffer, start, size)]);
      const stream = method === 0 ? data.stream() : data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      files.set(name, await new Response(stream).text());
    }
    pos += 46 + nameLength + view.getUint16(pos + 30, true) + view.getUint16(pos + 32, true);
  }
  return files;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (data: Uint8Array) => {
  let c = 0xffffffff;
  for (const byte of data) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** Zapíše soubory bez komprese. */
export function writeZip(files: Record<string, string>, type: string): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(text);
    const head = (signature: number, length: number, shift: number) => {
      const bytes = new Uint8Array(length + name.length);
      const v = new DataView(bytes.buffer);
      v.setUint32(0, signature, true);
      if (shift) v.setUint16(4, 20, true);
      v.setUint16(4 + shift, 20, true);
      v.setUint16(6 + shift, 0x0800, true); // názvy v UTF-8
      v.setUint16(12 + shift, 0x21, true); // 1. 1. 1980
      v.setUint32(14 + shift, crc32(data), true);
      v.setUint32(18 + shift, data.length, true);
      v.setUint32(22 + shift, data.length, true);
      v.setUint16(26 + shift, name.length, true);
      if (shift) v.setUint32(42, offset, true);
      bytes.set(name, length);
      return bytes;
    };
    const local = head(0x04034b50, 30, 0);
    central.push(head(0x02014b50, 46, 2));
    parts.push(local, data);
    offset += local.length + data.length;
  }
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, central.length, true);
  v.setUint16(10, central.length, true);
  v.setUint32(12, central.reduce((sum, c) => sum + c.length, 0), true);
  v.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type });
}

export const unescapeXml = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec)
      : ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[name.toLowerCase()],
  );

export const escapeXml = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
