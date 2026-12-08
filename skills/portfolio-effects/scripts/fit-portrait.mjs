#!/usr/bin/env node
// Frames a transparent cut-out for the portfolio elements: trims empty space, keeps head and
// shoulders when the photo is full-body or small in frame, and pads to a 4:5 frame with the
// person at the bottom edge. Warns when the result is too small to look sharp.
//
//   npm install --no-save sharp
//   node fit-portrait.mjs photo-cutout.png photo-portrait.png
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error('usage: node fit-portrait.mjs <cutout.png> <out.png>'); process.exit(1); }

const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
let x0 = W, y0 = H, x1 = -1, y1 = -1;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (data[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
}
if (x1 < 0) { console.error('No person found: the image is fully transparent. Make a cut-out first.'); process.exit(2); }
const opaque = data.filter((_, i) => i % 4 === 3 && data[i] > 24).length;
if (opaque / (W * H) > 0.97) console.warn('Warning: almost nothing is transparent. This looks like a photo with its background, not a cut-out.');

// Head-and-shoulders: find the head's width from the top tenth of the silhouette and keep about
// 3.2 head-widths of height below the top of the head.
let bw = x1 - x0 + 1, bh = y1 - y0 + 1;
let headW = 0;
for (let y = y0; y < y0 + Math.max(4, Math.round(bh * 0.12)); y++) {
  let a = -1, b = -1;
  for (let x = x0; x <= x1; x++) if (data[(y * W + x) * 4 + 3] > 24) { if (a < 0) a = x; b = x; }
  if (b - a > headW) headW = b - a;
}
const keepH = Math.min(bh, Math.round(Math.max(headW * 3.2, bh * 0.35)));
const cropH = keepH;
// centre the crop on the head horizontally, at most 2.6 head-widths wide
let cx = x0, cw = bw;
const maxW = Math.round(Math.max(headW * 2.6, cropH * 0.8));
if (cw > maxW) {
  let a = -1, b = -1; for (let x = x0; x <= x1; x++) if (data[(y0 + 2) * W * 4 + x * 4 + 3] > 24 || data[(y0 + Math.round(bh * 0.06)) * W * 4 + x * 4 + 3] > 24) { if (a < 0) a = x; b = x; }
  const mid = a >= 0 ? (a + b) / 2 : x0 + bw / 2;
  cx = Math.max(x0, Math.min(x1 - maxW + 1, Math.round(mid - maxW / 2))); cw = maxW;
}
const cut = await sharp(input).ensureAlpha().extract({ left: cx, top: y0, width: cw, height: cropH }).png().toBuffer();
// pad to 4:5, person at the bottom, a little air above the head
const outH = Math.max(Math.round(cropH * 1.06), Math.round(cw * 1.25));
const outW = Math.round(outH * 0.8);
const finalW = Math.max(outW, cw);
await sharp({ create: { width: finalW, height: outH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: cut, left: Math.round((finalW - cw) / 2), top: outH - cropH }])
  .png().toFile(output);
console.log(`wrote ${output} (${finalW}x${outH})`);
if (outH < 400) console.warn(`Warning: only ${outH}px tall. It will look soft; ask for a bigger photo.`);
