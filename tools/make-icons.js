// Generates every Me&Me icon from one source of truth: the Rising mark.
//
//   node tools/make-icons.js
//
// The mark is an M whose left half is the past (quiet) and whose right half is
// today (lit and taller). It is drawn on a 64-unit grid and scaled to 94% so every
// point stays inside the 80% safe zone that circular icon masks keep.
// PNGs are rasterised by headless Chrome (needs Chrome or Edge; set CHROME if needed).
const fs = require('fs'), path = require('path');
const { launch } = require('../tests/lib/browser.js');

const OUT = path.join(__dirname, '..', 'icons');
const BRAND = path.join(OUT, 'brand');
fs.mkdirSync(BRAND, { recursive: true });

const LIME = '#c3ec3b', GRAPHITE = '#0b0c10', INK = '#0b0c0f', BONE = '#e6e9ee', PAST_DARK = '#566074';

/* the mark itself: past half, present half */
const mark = ({ past, present, pastOpacity = 1 }) =>
  `<g transform="translate(32 32) scale(.94) translate(-32 -32)"><g transform="translate(1.5,0)" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">` +
  `<polyline points="14,48 14,32 29,44" stroke="${past}" opacity="${pastOpacity}"/>` +
  `<polyline points="29,44 47,16 47,48" stroke="${present}"/></g></g>`;

const onLime = mark({ past: INK, present: INK, pastOpacity: 0.42 });
const onDark = mark({ past: PAST_DARK, present: LIME });
const bare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${mark({ past: 'currentColor', present: 'currentColor', pastOpacity: 0.4 })}</svg>\n`;

const tile = (inner, { rx = 14.4, fill = LIME } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${fill}"/>${inner}</svg>\n`;

/* vector brand files */
fs.writeFileSync(path.join(OUT, 'favicon.svg'), tile(onLime));
fs.writeFileSync(path.join(BRAND, 'logo-lime.svg'), tile(onLime));
fs.writeFileSync(path.join(BRAND, 'logo-dark.svg'), tile(onDark, { fill: GRAPHITE }));
fs.writeFileSync(path.join(BRAND, 'mark.svg'), bare);
console.log('wrote vector files');

/* raster icons */
const JOBS = [
  // name, size, svg
  ['icon-192.png', 192, tile(onLime)],                 // "any": rounded tile, transparent corners
  ['icon-512.png', 512, tile(onLime)],
  ['icon-maskable-512.png', 512, tile(onLime, { rx: 0 })], // full bleed: the OS applies its own mask
  ['apple-touch-icon.png', 180, tile(onLime, { rx: 0 })],   // iOS rounds it itself
];

(async () => {
  const b = await launch();
  try {
    await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    for (const [name, size, svg] of JOBS) {
      await b.size(size, size, false);
      const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`;
      await b.goto('data:text/html;base64,' + Buffer.from(html).toString('base64'));
      await b.wait(250);
      const r = await b.send('Page.captureScreenshot', { format: 'png', fromSurface: true, clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
      console.log('wrote icons/' + name, size + 'px');
    }
  } finally { b.close(); process.exit(0); }
})();
