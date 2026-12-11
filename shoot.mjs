// Screenshots for When the Mountain Calls: serves game/, loads each ?shot=
// scene in headless Chromium, verifies the staged state, and writes the
// 4 screenshots (1280x720 JPEG, each under 256 KiB).
// Usage: node shoot.mjs [--port 8093] [--seed 7]
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/node_modules/playwright');

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = resolve(here, 'game');
const outDir = resolve(here, 'screenshots');
mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
const args = process.argv.slice(2);
const port = Number(args.find((a, i, arr) => arr[i - 1] === '--port') ?? 8093);
const seed = args.find((a, i, arr) => arr[i - 1] === '--seed') ?? '7';

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameDir, normalize(pathname)));
  if (file !== gameDir && !file.startsWith(gameDir + sep)) { res.writeHead(403).end(); return; }
  try {
    const size = statSync(file).size;
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(port, '127.0.0.1', r));
console.log('serving game/ on', port);

const browser = await chromium.launch();
const errors = [];
const failedRequests = [];
const externalRequests = [];

const shots = [
  { file: '1-cover.jpg', query: `?shot=play&seed=${seed}` },
  { file: '2-encounter.jpg', query: `?shot=encounter&seed=${seed}` },
  { file: '3-return.jpg', query: `?shot=return&seed=${seed}` },
  { file: '4-end.jpg', query: `?shot=end&seed=${seed}` },
];

for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot.file}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${shot.file}: pageerror ${e.message}`));
  page.on('requestfailed', (r) => failedRequests.push(`${shot.file}: ${r.url()}`));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) externalRequests.push(`${shot.file}: ${u}`);
  });
  await page.goto(`http://localhost:${port}/${shot.query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
  await page.waitForTimeout(300);
  const snap = await page.evaluate(() => window.__mountain.snapshot());
  console.log(shot.file, JSON.stringify(snap));
  await page.screenshot({ path: join(outDir, shot.file), type: 'jpeg', quality: 82 });
  const size = statSync(join(outDir, shot.file)).size;
  console.log(`  ${size} bytes`, size <= 262144 ? 'OK' : 'OVER 256KiB!');
  await page.close();
}

await browser.close();
server.close();
console.log('---');
console.log('console/page errors:', errors.length ? errors : 'NONE');
console.log('failed requests:', failedRequests.length ? failedRequests : 'NONE');
console.log('external (non-localhost) requests:', externalRequests.length ? externalRequests : 'NONE');
