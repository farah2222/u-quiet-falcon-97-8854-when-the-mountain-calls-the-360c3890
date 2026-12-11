// Full-loop playtest for When the Mountain Calls.
// 1. Keyboard play: start, move, fight, use items, wait — verify turns/HP move.
// 2. Autopilot sweep over seeds: the careful autopilot must WIN on several
//    seeds (winnable), and the reckless one must DIE (losable), across all
//    three quest types.
// 3. No console errors, no failed or external requests.
// Usage: node playtest.mjs [--port 8094]
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/node_modules/playwright');

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = resolve(here, 'game');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const args = process.argv.slice(2);
const port = Number(args.find((a, i, arr) => arr[i - 1] === '--port') ?? 8094);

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

const browser = await chromium.launch();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:')) errors.push('external: ' + u);
});

const snap = () => page.evaluate(() => window.__mountain.snapshot());

// --- 1. Keyboard play ---
await page.goto(`http://localhost:${port}/?seed=7`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__shotReady === true, { timeout: 15000 });
console.log('title:', JSON.stringify(await snap()));
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
console.log('started:', JSON.stringify(await snap()));
// Move around with the keyboard for a while.
const moves = ['d', 'd', 's', 's', 'a', 'w', 'd', 's', 'd', 'd', 'w', 'a', 's', 'd', 'w', 'w'];
for (const m of moves) {
  await page.keyboard.press(m);
  await page.waitForTimeout(60);
}
console.log('after 16 key moves:', JSON.stringify(await snap()));
// Wait, use an item key (may or may not have one), ask for help.
await page.keyboard.press('.');
await page.keyboard.press('1');
await page.keyboard.press('?');
await page.waitForTimeout(200);
console.log('after wait/item/help:', JSON.stringify(await snap()));

// --- 2. Autopilot sweep: careful must win, reckless must die ---
const results = [];
for (let seed = 1; seed <= 12; seed += 1) {
  const r = await page.evaluate(async (s) => {
    const { Game } = await import('./src/game.js');
    const careful = new Game(String(s));
    careful.start();
    careful.autopilot(6000, (g) => g.phase !== 'play');
    const reckless = new Game(String(s));
    reckless.start();
    reckless.autopilot(3000, null, { reckless: true });
    return {
      seed: s,
      quest: careful.quest.type,
      careful: { phase: careful.phase, turns: careful.turns, kills: careful.kills, hp: careful.player.hp, questDone: careful.questDone, region: careful.regionIndex + 1, weapon: careful.player.weapon, tools: [...careful.player.tools] },
      reckless: { phase: reckless.phase, turns: reckless.turns, kills: reckless.kills, cause: reckless.deathCause },
    };
  }, seed);
  results.push(r);
  console.log(`seed ${seed} [${r.quest}] careful=${r.careful.phase} t=${r.careful.turns} hp=${r.careful.hp} qd=${r.careful.questDone} r${r.careful.region} ${r.careful.weapon} | reckless=${r.reckless.phase} t=${r.reckless.turns} (${r.reckless.cause})`);
}
const wins = results.filter((r) => r.careful.phase === 'won').length;
const recklessDeaths = results.filter((r) => r.reckless.phase === 'dead').length;
const questTypes = [...new Set(results.map((r) => r.quest))];
console.log(`--- careful wins ${wins}/12, reckless deaths ${recklessDeaths}/12, quest types seen: ${questTypes.join(', ')}`);

await browser.close();
server.close();
console.log('---');
console.log('errors:', errors.length ? errors : 'NONE');
console.log(wins >= 6 && recklessDeaths >= 10 ? 'PLAYTEST: PASS' : 'PLAYTEST: WEAK — see sweep above');
