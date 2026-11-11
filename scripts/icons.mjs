import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
function icon(size) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      let color = [23, 45, 41];
      const dx = (u - 0.5) / 0.3;
      const dy = v - 0.3;
      if (Math.abs(dx) <= 1 && dy >= -0.15 + Math.abs(dx) * 0.15 && dy <= 0.15 - Math.abs(dx) * 0.15) color = [181, 215, 123];
      if (u >= 0.2 && u < 0.5 && v >= 0.3 + (u - 0.2) * 0.5 && v < 0.65 + (u - 0.2) * 0.5) color = v < 0.41 + (u - 0.2) * 0.5 ? [133, 184, 93] : [152, 103, 67];
      if (u >= 0.5 && u <= 0.8 && v >= 0.45 - (u - 0.5) * 0.5 && v <= 0.8 - (u - 0.5) * 0.5) color = [108, 136, 75];
      const i = y * (size * 4 + 1) + 1 + x * 4;
      pixels.set([...color, 255], i);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
await mkdir(new URL('../public/icons/', import.meta.url), { recursive: true });
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  await writeFile(new URL(`../public/icons/${name}.png`, import.meta.url), icon(size));
}
