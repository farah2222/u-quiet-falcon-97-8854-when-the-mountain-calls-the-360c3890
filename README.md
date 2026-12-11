# When the Mountain Calls — The ASCII Roguelike

![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)

**Bounty:** https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

An original desktop-browser ASCII roguelike, drawn in monospace on canvas, with no
network requests and no borrowed art. One adventurer (`@`) crosses a seeded mountain
pass of **nine connected regions**, one keyboard turn at a time. Each seed sets one
quest — recover the Storm Bell, burn the Cursed Idol, or drive out the Pale Wyrm —
with a true clue carved at the Old Shrine pointing the way. Gear found along the
way gets you past the danger, and when you turn back the mountain has woken: storm,
rockfalls and new foes on every region. Death ends the run.

## Why ordinary encounters are real decisions

Every fight is a choice, not a bump:

- **Positioning** — chokepoints make fights one-on-one; lure wolves, wardens and the
  Wyrm onto visible spike pits (`^`) and the mountain does your work.
- **Limited resources** — bandages, smoke bombs, torches and rations are scarce;
  hunger ticks every 100 turns, so waiting to heal is a gamble.
- **Gear trade-offs** — the Hunting Spear pierces two, the Ember Brand burns (and
  stops the Wyrm's regen), the Silvered Blade hits hardest but cannot burn; swapping
  weapons drops the old one, and fire is never swapped away while the quest needs it.
- **Enemy behaviour** — wolves pack-hunt but flee fire, crows peck from two tiles,
  Ice Wraiths slide and freeze, goats charge in straight lines, bats swarm the dark
  and flee the lantern.
- **Terrain** — ice slides you an extra tile (fight wraiths on stone, not ice), wind
  gusts shove you on the Ridge (the Rope lets you cross the chasm anywhere), and the
  Ward-Stone is the price of the Cursed Gate.

The sidebar's **TACTIC** line names the current encounter's choice, and the log
tells you what each decision cost.

## The pass

Trailhead Meadows · Pinewood · Old Shrine · Scree Slope · Icefall · Hollow Caves ·
Windy Ridge · Cursed Gate · The Summit. Each region is seeded and checked
connected (exits, clue stone and quest target all reachable, ice-slide aware).
Completing the quest wakes the mountain: sight drops, gusts strike everywhere,
rockfalls reshape the corridors, and new foes appear — the way home is a different
climb.

## Controls

Arrows / WASD move · Q E Z C diagonals · `.` wait · `1–4` use bandage / smoke /
torch / ration · `E` interact (read the clue stone, burn the Idol) · `?` help ·
Enter start · R restart after death or victory.

## Layout

- `main.ts` — the kit entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`.
- `game/index.html` — the game shell (canvas + status line, no network).
- `game/src/config.js` — regions, items, weapons, enemies, tuning.
- `game/src/rng.js` — seeded RNG.
- `game/src/dungeon.js` — seeded region generation + slide-aware connectivity.
- `game/src/entities.js` — enemy definitions and behaviour.
- `game/src/quest.js` — the three quests and their clues.
- `game/src/combat.js` — attacks, damage, armour, fire.
- `game/src/game.js` — turns, movement, ice slide, hunger, storm, autopilot.
- `game/src/render.js` — canvas drawing: map, panels, log, title / death / victory.
- `game/src/input.js` — keyboard input.
- `game/src/main.js` — boot + debug handle.
- `game/src/shots.js` — the four staged screenshot scenes (`?shot=`).
- `screenshots/` — the four dossier screenshots, seed 4 (cover: mid-climb with the
  clue found; encounter: wraith on the ice; return: storm on the way home; end:
  victory at the Trailhead).
- `shots.json` — the queries that stage each screenshot.
- `shoot.mjs` / `playtest.mjs` — local screenshot and play-test harnesses (not shipped).

## Play-test

Scripted keyboard play + careful/reckless autopilot sweeps over seeds 1–12 in
headless Chromium, no console errors, no failed or external requests: careful
autopilot wins **6/12** (seeds 2, 3, 4, 5, 8, 9 — all three quest types), reckless
autopilot dies **10/12**. Connectivity verified for 50 seeds × 9 regions (exits,
clue, quest target). The game is winnable and losable.

## Licence

MIT — see `LICENSE`. Original work by farah2222; ASCII only, no borrowed art.
