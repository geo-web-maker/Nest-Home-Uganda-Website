import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const root = process.argv[2] ?? 'dist';
// Raised by the owner (2026-11-05) from 200 KB total / 80 KB per route chunk to fit the lazy-loaded TipTap mail
// editor (measured: 320 KB total, 151 KB editor chunk, gzipped). Raised again by the owner (2026-12-26) to
// 420 KB total (measured: 396 KB). Do not raise further without the owner's say-so.
const initialLimit = Number(process.env.MAX_GZIP_BYTES ?? 420 * 1024);
const chunkLimit = Number(process.env.MAX_ROUTE_CHUNK_GZIP_BYTES ?? 160 * 1024);
const isNurse = /(?:^|[\\/])nurse(?:[\\/])dist$/.test(path.resolve(root)) || path.resolve(root).endsWith(`${path.sep}nurse${path.sep}dist`);

if (!fs.existsSync(root)) {
  console.error(`Directory not found: ${root}`);
  process.exit(2);
}

const assets = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(js|css)$/.test(file)) assets.push(file);
  }
}
walk(root);

const sizes = assets.map((file) => ({ file, gzip: gzipSync(fs.readFileSync(file)).byteLength }));
// The practice frame is a second copy of the nurse app, fetched only for practice, so it is outside these budgets.
// The Leaflet check below still reads it.
const appSizes = sizes.filter((item) => !/^practice\.(js|css)$/.test(path.relative(root, item.file)));
const total = appSizes.reduce((sum, item) => sum + item.gzip, 0);
const largest = [...appSizes].sort((a, b) => b.gzip - a.gzip).slice(0, 10);

console.log(`Compressed JS/CSS bytes: ${total}; initial budget: ${initialLimit}`);
for (const item of largest) console.log(`  ${item.gzip} ${path.relative(root, item.file)}`);

let failed = false;
if (total > initialLimit) {
  console.error(`Initial bundle budget exceeded: ${total} > ${initialLimit}`);
  failed = true;
}
if (isNurse) {
  const routeChunks = appSizes.filter((item) => /\.js$/.test(item.file) && !/(?:^|[\\/])index-[^/]+\.js$/.test(item.file));
  const oversized = routeChunks.filter((item) => item.gzip > chunkLimit);
  if (oversized.length) {
    console.error(`Nurse route chunk budget exceeded (${chunkLimit} bytes gzipped):`);
    oversized.forEach((item) => console.error(`  ${item.gzip} ${path.relative(root, item.file)}`));
    failed = true;
  }
  // `assets` holds path strings; the objects with a `file` field are in `sizes`.
  if (sizes.some((item) => /\.js$/.test(item.file) && /leaflet/i.test(fs.readFileSync(item.file, 'utf8')))) {
    console.error('Leaflet detected in the nurse bundle; admin-only map code must not enter nurse/dist.');
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
