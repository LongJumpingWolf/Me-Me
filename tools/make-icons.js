#!/usr/bin/env node
/* Generates the app icons with no dependencies: node tools/make-icons.js
 * Draws the "M" mark with distance-to-segment rasterising, 3x3 supersampled,
 * then encodes PNGs by hand (zlib + CRC32). Re-run after changing the mark. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const BG = [195, 236, 59];     // #c3ec3b (Cockpit lime)
const FG = [11, 12, 15];

// The M, in unit coordinates. `safe` shrinks it into the maskable safe zone.
const MARK = [[0.27, 0.70], [0.27, 0.30], [0.50, 0.57], [0.73, 0.30], [0.73, 0.70]];
const STROKE = 0.088;

function distSeg(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function inRoundedSquare(x, y, r) {
  if (r <= 0) return true;
  const cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

function render(size, { radius, safe }) {
  const SS = 3, buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let a = 0, bgA = 0, fg = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size;
          if (!inRoundedSquare(u, v, radius)) continue;
          bgA++;
          const mu = 0.5 + (u - 0.5) / safe, mv = 0.5 + (v - 0.5) / safe;
          let hit = false;
          for (let i = 0; i < MARK.length - 1 && !hit; i++) {
            if (distSeg(mu, mv, MARK[i], MARK[i + 1]) <= STROKE / 2) hit = true;
          }
          if (hit) fg++;
        }
      }
      const n = SS * SS, o = (y * size + x) * 4;
      a = bgA / n;
      const f = bgA ? fg / bgA : 0;
      buf[o] = Math.round(BG[0] * (1 - f) + FG[0] * f);
      buf[o + 1] = Math.round(BG[1] * (1 - f) + FG[1] * f);
      buf[o + 2] = Math.round(BG[2] * (1 - f) + FG[2] * f);
      buf[o + 3] = Math.round(a * 255);
    }
  }
  return buf;
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return (b) => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
})();

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const jobs = [
  ['icon-192.png', 192, { radius: 0.22, safe: 1 }],
  ['icon-512.png', 512, { radius: 0.22, safe: 1 }],
  // Maskable: full-bleed square, mark held inside the 80% safe zone so OS masks never clip it.
  ['icon-maskable-512.png', 512, { radius: 0, safe: 0.8 }],
  ['apple-touch-icon.png', 180, { radius: 0, safe: 0.9 }],
];
for (const [name, size, opt] of jobs) {
  const file = path.join(OUT, name);
  fs.writeFileSync(file, png(size, render(size, opt)));
  console.log('wrote', path.relative(process.cwd(), file), fs.statSync(file).size, 'bytes');
}

const pts = MARK.map(([x, y]) => `${(x * 64).toFixed(1)},${(y * 64).toFixed(1)}`).join(' ');
fs.writeFileSync(path.join(OUT, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#c3ec3b"/>` +
  `<polyline points="${pts}" fill="none" stroke="#0b0c0f" stroke-width="${(STROKE * 64).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`);
console.log('wrote icons/favicon.svg');
