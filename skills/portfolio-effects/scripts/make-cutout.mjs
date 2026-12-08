#!/usr/bin/env node
// Removes the background from a portrait photo and writes a transparent PNG.
// Runs fully offline after install (the model ships inside the npm package, about 130 MB).
//
//   npm install --no-save @imgly/background-removal-node@1.4.5
//   node make-cutout.mjs photo.jpg photo-cutout.png
//
// Check the result on a bright background before using it: hair edges and glasses are
// where background removal most often fails.
import { removeBackground } from '@imgly/background-removal-node';
import fs from 'node:fs';
import path from 'node:path';

const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error('usage: node make-cutout.mjs <photo> <out.png>'); process.exit(1); }
const blob = await removeBackground(path.resolve(input), { model: 'medium', output: { format: 'image/png' } });
fs.writeFileSync(output, Buffer.from(await blob.arrayBuffer()));
console.log('wrote', output);
