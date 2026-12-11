// The game itself: state, the turn loop, the quest, the changed pass, and
// the autopilot that plays the real rules for screenshots and tests.
// One class, one job: run When the Mountain Calls.
import { MAP_W, MAP_H, REGIONS, TUNING, ITEMS, WEAPONS, ARMORS, ENEMIES } from './config.js';
import { makeRng, hashSeed } from './rng.js';
import { generateRegion, isSolidTile, blocksSight } from './dungeon.js';
import { makeQuest } from './quest.js';
import { makeEnemy, enemyAct } from './entities.js';
import { playerWeapon, damageToPlayer, playerAttack, enemyAttack, enemyRangedAttack } from './combat.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Bresenham line of sight: true when nothing between the two tiles blocks sight. */
function lineOfSight(tiles, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  while (!(x === x1 && y === y1)) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === x1 && y === y1) break;
    if (blocksSight(tiles[y][x])) return false;
  }
  return true;
}

export class Game {
  constructor(seed) {
    this.seed = String(seed);
    this.rng = makeRng(hashSeed(this.seed));
    this.quest = makeQuest(this.rng);
    this.regions = [];
    for (let i = 0; i < 9; i += 1) {
      const gen = generateRegion(this.rng, i, this.quest);
      gen.liveEnemies = null; // materialised on first entry
      gen.liveItems = null;
      gen.rockfalls = 0;
      this.regions.push(gen);
    }
    this.regionIndex = 0;
    this.phase = 'title'; // title | play | dead | won
    this.player = {
      name: 'The adventurer',
      x: 0, y: 0,
      hp: TUNING.playerHp, maxHp: TUNING.playerHp,
      weapon: 'fists', armor: 'none', armorDef: 0,
      inv: { bandage: 0, smoke: 0, torch: 0, ration: 0 },
      tools: new Set(),
      frozen: false,
    };
    this.turns = 0;
    this.kills = 0;
    this.hunger = 0;
    this.waitStreak = 0;
    this.clueFound = false;
    this.questDone = false;
    this.storm = false;
    this.deathCause = null;
    this.regionsVisited = new Set([0]);
    this.logLines = [];
    this.visible = new Set();
    this.seen = new Set();
    this.startedAt = null;
    this.endedAt = null;
    this.log(`Seed ${this.seed}. Quest: ${this.quest.short}.`);
    this.log(this.quest.intro);
    this.log('Press Enter to begin the climb. ? shows the help.');
  }

  // ---- region access -------------------------------------------------

  region() {
    return this.regions[this.regionIndex];
  }

  tiles() {
    return this.region().tiles;
  }

  tileAt(x, y) {
    if (x < 0 || x >= MAP_W || y < 0 || y >= MAP_H) return '#';
    return this.tiles()[y][x];
  }

  liveEnemies() {
    const region = this.region();
    if (!region.liveEnemies) {
      region.liveEnemies = region.enemies.map((s) => makeEnemy(s.kind, s.x, s.y));
    }
    return region.liveEnemies;
  }

  liveItems() {
    const region = this.region();
    if (!region.liveItems) {
      region.liveItems = region.items.map((s) => ({ ...s }));
    }
    return region.liveItems;
  }

  enemyAt(x, y) {
    return this.liveEnemies().find((e) => e.hp > 0 && e.x === x && e.y === y) ?? null;
  }

  itemAt(x, y) {
    return this.liveItems().find((it) => it.x === x && it.y === y) ?? null;
  }

  hasTool(tool) {
    return this.player.tools.has(tool);
  }

  // ---- movement rules ------------------------------------------------

  isWalkable(x, y, self = null) {
    const ch = this.tileAt(x, y);
    if (ch === '#' || ch === 'T' || ch === 'G') return false;
    if (ch === '~') {
      // The chasm: only the rope-bearer crosses, and only the player.
      if (self === this.player && this.hasTool('rope')) return true;
      return false;
    }
    if (ch === 'O') return false; // the Cursed Idol stands solid
    const enemy = this.enemyAt(x, y);
    if (enemy && enemy !== self) return false;
    if (self !== this.player && this.player.x === x && this.player.y === y) return false;
    if (self === this.player && this.enemyAt(x, y)) return false;
    return true;
  }

  sightRadius() {
    let r = this.hasTool('lantern') ? TUNING.sightLantern : TUNING.sightBase;
    if (this.region().def.dark && !this.hasTool('lantern')) r = TUNING.sightDark;
    if (this.storm) r += TUNING.sightStorm;
    return Math.max(2, r);
  }

  computeVisibility() {
    const p = this.player;
    const r = this.sightRadius();
    this.visible = new Set();
    for (let y = Math.max(0, p.y - r); y <= Math.min(MAP_H - 1, p.y + r); y += 1) {
      for (let x = Math.max(0, p.x - r); x <= Math.min(MAP_W - 1, p.x + r); x += 1) {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d > r) continue;
        if (lineOfSight(this.tiles(), p.x, p.y, x, y)) {
          const key = `${x},${y}`;
          this.visible.add(key);
          this.seen.add(key);
        }
      }
    }
  }

  // ---- logging -------------------------------------------------------

  log(line) {
    this.logLines.push(line);
    if (this.logLines.length > 60) this.logLines.shift();
  }

  recentLog(n = 4) {
    return this.logLines.slice(-n);
  }

  // ---- starting and ending -------------------------------------------

  start() {
    if (this.phase !== 'title') return;
    this.phase = 'play';
    this.startedAt = Date.now();
    const home = this.region().features.home;
    this.player.x = home[0];
    this.player.y = home[1];
    this.log('You shoulder your pack and step onto the trail.');
    this.log('The mountain calls. Nine regions stand between you and the Summit.');
    this.computeVisibility();
  }

  die(cause) {
    if (this.phase !== 'play') return;
    this.phase = 'dead';
    this.deathCause = cause;
    this.endedAt = Date.now();
    this.log(`You die — ${cause}. The mountain keeps its silence.`);
  }

  winGame() {
    if (this.phase !== 'play') return;
    this.phase = 'won';
    this.endedAt = Date.now();
    this.log('You step back onto the trailhead — quest complete. The mountain lets you go.');
  }

  // ---- the changed pass ----------------------------------------------

  /** The mountain wakes: rockfalls, new foes, and a storm on the way back. */
  changePass() {
    this.storm = true;
    for (let i = 0; i < 9; i += 1) {
      const region = this.regions[i];
      // Rockfalls: boulders fall onto open floor (never on exits, features or the player).
      const keep = new Set();
      const addKeep = (spot) => {
        if (spot) keep.add(`${spot[0]},${spot[1]}`);
      };
      addKeep(region.exits.back);
      addKeep(region.exits.forward);
      addKeep(region.features.home);
      addKeep(region.features.clue);
      addKeep(region.features.questTarget);
      addKeep(region.features.gateDoor);
      addKeep(region.features.ledge);
      if (i === this.regionIndex) keep.add(`${this.player.x},${this.player.y}`);
      const floorSpots = [];
      for (let y = 1; y < MAP_H - 1; y += 1) {
        for (let x = 1; x < MAP_W - 1; x += 1) {
          if (region.tiles[y][x] === region.def.floor && !keep.has(`${x},${y}`)) {
            floorSpots.push([x, y]);
          }
        }
      }
      const shuffled = this.rng.shuffle(floorSpots);
      const falls = [];
      for (let k = 0; k < Math.min(4, shuffled.length); k += 1) {
        const [x, y] = shuffled[k];
        region.tiles[y][x] = '#';
        falls.push([x, y]);
      }
      region.rockfalls += falls.length;
      // A rockfall must never seal the way home: if the exits no longer
      // connect, lift boulders until they do.
      const connected = () => {
        const from = i === 0 ? region.features.home : region.exits.back;
        const to = i === 8 ? [region.rooms[region.rooms.length - 1].cx, region.rooms[region.rooms.length - 1].cy] : region.exits.forward;
        const seen = new Set([`${from[0]},${from[1]}`]);
        const queue = [from];
        const solid = (ch) => ch === '#' || ch === 'T' || ch === '~' || ch === 'G' || ch === 'O';
        while (queue.length > 0) {
          const [x, y] = queue.shift();
          if (x === to[0] && y === to[1]) return true;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= MAP_W || ny < 0 || ny >= MAP_H) continue;
            if (seen.has(`${nx},${ny}`) || solid(region.tiles[ny][nx])) continue;
            seen.add(`${nx},${ny}`);
            queue.push([nx, ny]);
          }
        }
        return false;
      };
      while (falls.length > 0 && !connected()) {
        const [x, y] = falls.pop();
        region.tiles[y][x] = region.def.floor;
        region.rockfalls -= 1;
      }
      // The mountain's anger: fresh foes in every region.
      const spawnKinds = ['wolf', 'wraith', 'bat', 'crow'];
      const count = 1 + this.rng.int(2);
      const live = region.liveEnemies ?? region.enemies.map((s) => makeEnemy(s.kind, s.x, s.y));
      region.liveEnemies = live;
      for (let k = 0; k < count && shuffled.length > falls.length + k; k += 1) {
        const [x, y] = shuffled[falls.length + k];
        if (i === this.regionIndex && x === this.player.x && y === this.player.y) continue;
        if (region.tiles[y][x] === '#') continue;
        const kind = this.rng.pick(spawnKinds);
        live.push(makeEnemy(kind, x, y));
      }
      // Items on a rockfalled tile are buried.
      const liveItems = region.liveItems ?? region.items.map((s) => ({ ...s }));
      region.liveItems = liveItems.filter((it) => region.tiles[it.y][it.x] !== '#');
    }
    this.log('THE MOUNTAIN WAKES! Rockfalls block the old way. A storm rolls in.');
    this.log('The pass has changed behind you. Find your way home.');
    this.computeVisibility();
  }

  // ---- quest ---------------------------------------------------------

  completeQuest(how) {
    if (this.questDone) return;
    this.questDone = true;
    this.log(how);
    this.log('Quest complete — now get home. The trailhead waits in Region 1.');
    this.changePass();
  }

  // ---- items ---------------------------------------------------------

  /** Would the player take this item up? Mirrors pickUpAt: a weaker edge or
   * armour is left on the ground, and fire is never swapped away while the
   * quest needs it. The autopilot only ever seeks what would be taken. */
  wouldTake(item) {
    const def = ITEMS[item.kind];
    if (!def) return false;
    if (def.weapon) {
      const current = WEAPONS[this.player.weapon];
      const next = WEAPONS[def.weapon];
      const fireMatters = this.quest.type !== 'relic' && !this.questDone;
      const keepFire = current.fire && fireMatters;
      return (next.dmg > current.dmg && !keepFire) || (next.fire && fireMatters);
    }
    if (def.armor) return ARMORS[def.armor].def > this.player.armorDef;
    return true; // consumables and tools are always taken
  }

  pickUpAt(x, y) {
    const item = this.itemAt(x, y);
    if (!item) return;
    const def = ITEMS[item.kind];
    const live = this.liveItems();
    const idx = live.indexOf(item);
    if (idx >= 0) live.splice(idx, 1);
    if (def.weapon) {
      const current = WEAPONS[this.player.weapon];
      const next = WEAPONS[def.weapon];
      // Fire is the quest's need, not just an edge: while the quest stands and
      // needs fire, a burning brand is never swapped away for a sharper blade,
      // and fire is always worth taking up. Once the quest is done, fire is
      // just another edge.
      const fireMatters = this.quest.type !== 'relic' && !this.questDone;
      const keepFire = current.fire && fireMatters;
      if ((next.dmg > current.dmg && !keepFire) || (next.fire && fireMatters)) {
        // The old edge is laid down here, so a swap is never a trap.
        if (this.player.weapon !== 'fists') {
          live.push({ kind: this.player.weapon, x: item.x, y: item.y });
        }
        this.player.weapon = def.weapon;
        this.log(`You take up the ${def.name} (${next.dmg} damage). ${def.desc}`);
      } else {
        this.log(`The ${def.name} lies here — your ${current.name} serves you better. (Press E to take it anyway.)`);
        live.push(item); // leave it on the ground
      }
      return;
    }
    if (def.armor) {
      const next = ARMORS[def.armor];
      if (next.def > this.player.armorDef) {
        if (this.player.armor !== 'none') {
          live.push({ kind: this.player.armor, x: item.x, y: item.y });
        }
        this.player.armor = def.armor;
        this.player.armorDef = next.def;
        this.log(`You wear the ${def.name} (blocks ${next.def}).`);
      } else {
        this.log(`The ${def.name} lies here — your armour is better.`);
        live.push(item);
      }
      return;
    }
    if (def.passive) {
      this.player.tools.add(item.kind);
      this.log(`You take the ${def.name}. ${def.desc}`);
      return;
    }
    this.player.inv[item.kind] = (this.player.inv[item.kind] ?? 0) + 1;
    this.log(`You pick up: ${def.name}. ${def.desc}`);
  }

  useItem(key) {
    if (this.phase !== 'play') return;
    const kind = { 1: 'bandage', 2: 'smoke', 3: 'torch', 4: 'ration' }[key];
    if (!kind) return;
    const count = this.player.inv[kind] ?? 0;
    if (count <= 0) {
      this.log(`You have no ${ITEMS[kind].name}.`);
      return;
    }
    this.player.inv[kind] -= 1;
    if (kind === 'bandage') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 8);
      this.log('You bind your wounds (+8 HP).');
    } else if (kind === 'ration') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6);
      this.hunger = 0;
      this.log('You eat a ration (+6 HP, hunger sated).');
    } else if (kind === 'smoke') {
      for (const e of this.liveEnemies()) {
        if (e.hp > 0 && Math.abs(e.x - this.player.x) + Math.abs(e.y - this.player.y) <= 4) {
          e.blind = 4;
        }
      }
      this.log('Smoke billows out — nearby foes lose you for 4 turns.');
    } else if (kind === 'torch') {
      let routed = 0;
      for (const e of this.liveEnemies()) {
        if (e.hp > 0 && (e.kind === 'wolf' || e.kind === 'bat')
          && Math.abs(e.x - this.player.x) + Math.abs(e.y - this.player.y) <= 3) {
          e.flee = 3;
          routed += 1;
        }
      }
      this.log(routed > 0
        ? `You raise the torch — ${routed} creature${routed > 1 ? 's flee' : ' flees'} from the flame!`
        : 'You raise the torch, but nothing near fears it.');
    }
    this.endTurn();
  }

  interact() {
    if (this.phase !== 'play') return;
    const p = this.player;
    // A weapon or armour underfoot: take it up on purpose, even if it is not
    // the strongest — the Spear's pierce and the Brand's fire are choices.
    const underfoot = this.itemAt(p.x, p.y);
    if (underfoot) {
      const def = ITEMS[underfoot.kind];
      if (def.weapon || def.armor) {
        const live = this.liveItems();
        const idx = live.indexOf(underfoot);
        if (idx >= 0) live.splice(idx, 1);
        if (def.weapon) {
          if (this.player.weapon !== 'fists') {
            live.push({ kind: this.player.weapon, x: p.x, y: p.y });
          }
          this.player.weapon = def.weapon;
          this.log(`You take up the ${def.name}. ${def.desc}`);
        } else {
          if (this.player.armor !== 'none') {
            live.push({ kind: this.player.armor, x: p.x, y: p.y });
          }
          this.player.armor = def.armor;
          this.player.armorDef = ARMORS[def.armor].def;
          this.log(`You wear the ${def.name}.`);
        }
        this.endTurn();
        return;
      }
    }
    // The Cursed Idol: burn it with the Ember Brand (only while the quest stands).
    const target = this.region().features.questTarget;
    if (!this.questDone && this.quest.type === 'curse' && target) {
      const d = Math.abs(target[0] - p.x) + Math.abs(target[1] - p.y);
      if (d <= 1 || Math.max(Math.abs(target[0] - p.x), Math.abs(target[1] - p.y)) <= 1) {
        if (this.player.weapon === 'ember') {
          this.tiles()[target[1]][target[0]] = '.';
          this.completeQuest('You set the Ember Brand to the Cursed Idol — it burns white, and the curse lifts like smoke.');
        } else {
          this.log('The Idol resists your touch — only fire can burn it. (You need the Ember Brand.)');
        }
        this.endTurn();
        return;
      }
    }
    this.log('Nothing here answers your hand.');
  }

  // ---- turns ---------------------------------------------------------

  /** One player action: move (or bump-attack) by (dx,dy). */
  act(dx, dy) {
    if (this.phase !== 'play') return;
    // A turn is ever one tile: clamp any caller that hands in more.
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    const p = this.player;
    if (p.frozen) {
      p.frozen = false;
      this.log('You thaw, shaking off the wraith’s cold — the turn is lost.');
      this.endTurn();
      return;
    }
    const nx = p.x + dx;
    const ny = p.y + dy;
    const enemy = this.enemyAt(nx, ny);
    if (enemy) {
      const line = playerAttack(this.rng, p, enemy);
      if (line) this.log(line);
      if (enemy.hp <= 0) {
        this.kills += 1;
        if (enemy.kind === 'wyrm') {
          this.completeQuest('You strike the Pale Wyrm down — the Summit is yours!');
        }
      } else if (enemy.kind === 'wyrm' && enemy.hp <= 12) {
        // Wounded, the beast breaks and runs.
        enemy.hp = 0;
        this.kills += 1;
        this.completeQuest('The Pale Wyrm shrieks and flees down the far slope — the Summit is yours!');
      }
      this.waitStreak = 0;
      this.endTurn();
      return;
    }
    if (!this.isWalkable(nx, ny, p)) {
      // A bump against the mountain: no turn spent.
      return;
    }
    const ch = this.tileAt(nx, ny);
    // The cursed gate sears the unwarded as they pass its doorway.
    if (ch === 'D' && !this.hasTool('wardstone')) {
      this.hurt(TUNING.gateDamage, 'the Cursed Gate');
      this.log('The Cursed Gate sears you as you pass! (A Ward-Stone would have spared you.)');
      if (this.phase !== 'play') return;
    }
    p.x = nx;
    p.y = ny;
    this.waitStreak = 0;
    // Ice: slide one extra tile in the same direction.
    if (this.tileAt(p.x, p.y) === ',') {
      const sx = p.x + dx;
      const sy = p.y + dy;
      if (this.isWalkable(sx, sy, p) && (this.tileAt(sx, sy) === ',' || this.tileAt(sx, sy) === '.')) {
        p.x = sx;
        p.y = sy;
        this.log('You slide on the ice!');
      }
    }
    this.afterStep();
    this.endTurn();
  }

  /** What happens on the tile the player just stepped onto. */
  afterStep() {
    const p = this.player;
    const ch = this.tileAt(p.x, p.y);
    if (ch === '^') {
      if (this.hasTool('pitons')) {
        this.log('Your pitons find purchase over the spike pit.');
      } else {
        this.hurt(TUNING.trapDamage, 'a spike pit');
        this.log('Spike pit! The ground bites you.');
        if (this.phase !== 'play') return;
      }
    }
    if (ch === '?') {
      this.clueFound = true;
      this.tiles()[p.y][p.x] = '.';
      this.log(`Carved stone, old as the mountain: “${this.quest.clue}”`);
    }
    if (ch === '*' && this.quest.type === 'relic') {
      this.tiles()[p.y][p.x] = '.';
      this.completeQuest('You lift the Storm Bell from its shrine — it rings once, low and glad.');
      if (this.phase !== 'play') return;
    }
    if (ch === '>') {
      this.moveRegion(1);
      return;
    }
    if (ch === '<') {
      this.moveRegion(-1);
      return;
    }
    if (ch === 'H') {
      if (this.questDone) {
        this.winGame();
        return;
      }
      this.log('The trailhead waits — but the mountain still calls. Finish the quest first.');
    }
    this.pickUpAt(p.x, p.y);
  }

  moveRegion(dir) {
    const next = this.regionIndex + dir;
    if (next < 0 || next > 8) return;
    this.regionIndex = next;
    this.regionsVisited.add(next);
    const region = this.region();
    const dest = dir > 0 ? region.exits.back : region.exits.forward;
    const exit = dest ?? [region.rooms[0].cx, region.rooms[0].cy];
    // Step in beside the pass, not onto it: standing on the exit tile would
    // leave the adventurer with nowhere to go (the way on is the tile itself).
    let spot = exit;
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = exit[0] + dx;
      const ny = exit[1] + dy;
      const ch = this.tileAt(nx, ny);
      if (!isSolidTile(ch) && ch !== '~' && ch !== 'O' && !this.enemyAt(nx, ny)) {
        spot = [nx, ny];
        break;
      }
    }
    this.player.x = spot[0];
    this.player.y = spot[1];
    this.log(`— Region ${next + 1} of 9: ${region.def.name} —`);
    this.log(region.def.blurb);
    this.computeVisibility();
  }

  wait() {
    if (this.phase !== 'play') return;
    const p = this.player;
    if (p.frozen) {
      p.frozen = false;
      this.log('You thaw, shaking off the wraith’s cold — the turn is lost.');
      this.endTurn();
      return;
    }
    this.waitStreak += 1;
    if (this.waitStreak >= TUNING.restHealEvery && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 1);
      this.waitStreak = 0;
      this.log('You catch your breath and recover 1 HP.');
    } else {
      this.log('You wait, listening to the mountain.');
    }
    this.endTurn();
  }

  hurt(amount, source) {
    this.player.hp -= amount;
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.die(`slain by ${source}`);
    }
  }

  /** End of the player's turn: hunger, wind, regeneration, then the foes. */
  endTurn() {
    if (this.phase !== 'play') return;
    this.turns += 1;
    // Hunger.
    this.hunger += 1;
    if (this.hunger >= TUNING.hungerEvery) {
      this.hunger = 0;
      this.hurt(TUNING.hungerDamage, 'hunger');
      if (this.phase !== 'play') return;
      this.log('Hunger gnaws at you (-2 HP). Eat a ration [4].');
    }
    // Wind on the Ridge — and everywhere once the storm wakes.
    const windy = this.region().def.windy || this.storm;
    const every = this.storm ? TUNING.stormWindEvery : TUNING.windEvery;
    if (windy && this.turns % every === 0) this.gust();
    if (this.phase !== 'play') return;
    // The Wyrm heals unless fire marked it.
    for (const e of this.liveEnemies()) {
      if (e.fireMark > 0) e.fireMark -= 1;
      if (e.kind === 'wyrm' && e.hp > 0 && e.fireMark === 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.regen);
      }
    }
    this.enemyTurn();
    if (this.phase !== 'play') return;
    this.computeVisibility();
  }

  gust() {
    const p = this.player;
    const [dx, dy] = DIRS[this.rng.int(4)];
    const nx = p.x + dx;
    const ny = p.y + dy;
    const dirName = dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north';
    const ch = this.tileAt(nx, ny);
    if (ch === '~') {
      this.hurt(TUNING.chasmDamage, 'the chasm wind');
      this.log(`A gust shoves you toward the chasm — you catch yourself, battered (-${TUNING.chasmDamage} HP).`);
      return;
    }
    if (ch === '^' && !this.hasTool('pitons')) {
      this.hurt(TUNING.trapDamage, 'a spike pit');
      this.log(`A gust shoves you ${dirName} — onto a spike pit!`);
      return;
    }
    if (this.isWalkable(nx, ny, p) && !this.enemyAt(nx, ny)) {
      p.x = nx;
      p.y = ny;
      this.log(`A gust shoves you ${dirName}.`);
      this.pickUpAt(p.x, p.y);
    }
  }

  enemyTurn() {
    const p = this.player;
    const ctx = {
      tiles: this.tiles(),
      player: p,
      rng: this.rng,
      lanternLit: this.hasTool('lantern'),
      tileAt: (x, y) => this.tileAt(x, y),
      isWalkable: (x, y, self) => this.isWalkable(x, y, self),
    };
    for (const e of this.liveEnemies()) {
      if (e.hp <= 0 || this.phase !== 'play') continue;
      const decision = enemyAct(ctx, e);
      if (!decision) continue;
      if (decision.attack) {
        const cheb = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
        const line = cheb <= 1 ? enemyAttack(this.rng, e, p) : enemyRangedAttack(this.rng, e, p);
        if (line) this.log(line);
        if (p.hp <= 0) {
          p.hp = 0;
          this.die(`slain by the ${e.name}`);
          return;
        }
        if (e.kind === 'wyrm' && e.hp <= 12 && e.hp > 0) {
          // Wounded, the beast breaks and runs.
          e.hp = 0;
          this.kills += 1;
          this.completeQuest('The Pale Wyrm shrieks and flees down the far slope — the Summit is yours!');
          return;
        }
        if (this.phase !== 'play') return;
        continue;
      }
      if (decision.move) {
        const [nx, ny] = decision.move;
        e.x = nx;
        e.y = ny;
        // Lure a foe onto a spike pit and the mountain does your work.
        if (this.tileAt(nx, ny) === '^') {
          e.hp -= TUNING.trapDamage;
          this.tiles()[ny][nx] = '.';
          this.log(`The ${e.name} stumbles onto a spike pit (-${TUNING.trapDamage})!`);
          if (e.hp <= 0) {
            this.kills += 1;
            this.log(`The ${e.name} falls to the pit.`);
            if (e.kind === 'wyrm') {
              this.completeQuest('The Pale Wyrm stumbles into a spike pit and does not rise — the Summit is yours!');
            }
          }
        }
      }
    }
    // Sweep the fallen.
    const region = this.region();
    region.liveEnemies = region.liveEnemies.filter((e) => e.hp > 0);
  }

  // ---- the tactical hint ---------------------------------------------

  /** The sidebar's TACTIC line: what the nearest danger invites you to do. */
  tacticHint() {
    const p = this.player;
    const near = this.liveEnemies().filter((e) => e.hp > 0
      && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 4);
    if (p.hp <= 8) {
      return 'You are hurt — [1] bandage, or [2] smoke bomb to slip away.';
    }
    const wolves = near.filter((e) => e.kind === 'wolf');
    if (wolves.length > 0 && (p.inv.torch ?? 0) > 0) {
      return 'Wolves close in — [3] torch routs them, or fight in a doorway, one at a time.';
    }
    if (wolves.length >= 2) {
      return 'A pack circles you — a doorway makes it one-on-one; open ground is death.';
    }
    const warden = near.find((e) => e.kind === 'warden' || e.kind === 'wardenElite');
    if (warden) {
      return p.weapon === 'spear'
        ? 'The Warden’s hide is thick — your Spear pierces it. Strike, step back, strike again.'
        : 'The Warden’s hide turns blades — lure it onto a spike pit (^), or find the Spear.';
    }
    const wraith = near.find((e) => e.kind === 'wraith');
    if (wraith) {
      return 'The Wraith slides on ice and freezes — fight it on solid ground, not the ice.';
    }
    const goat = near.find((e) => e.kind === 'goat');
    if (goat) {
      return 'The Goat charges straight — step aside and it overshoots.';
    }
    const crow = near.find((e) => e.kind === 'crow');
    if (crow) {
      return 'The Crow pecks from two tiles — corner it against a wall, or walk on and save your strength.';
    }
    const bat = near.find((e) => e.kind === 'bat');
    if (bat) {
      return this.hasTool('lantern')
        ? 'Bats keep clear of your lantern — press on.'
        : 'Bats swarm the dark — find the Lantern in the Icefall (Region 5), or keep moving.';
    }
    const wyrm = near.find((e) => e.kind === 'wyrm');
    if (wyrm) {
      return p.weapon === 'ember'
        ? 'The Wyrm heals every wound — your Ember Brand stops it. Strike, and do not let up.'
        : 'The Wyrm heals every wound — only fire holds it. Find the Ember Brand first.';
    }
    if (this.region().def.dark && !this.hasTool('lantern')) {
      return 'Dark as a held breath — your sight is short. The Lantern lies in the Icefall (Region 5).';
    }
    if (this.region().def.windy) {
      return 'The wind shoves the unwary — mind the chasm edge, and the ledge is the safe way over.';
    }
    return 'The pass is quiet. Watch the ground — traps, wind and hunger all bite.';
  }

  // ---- autopilot (screenshots + playtests play the real rules) --------

  /** Breadth-first path to the nearest tile matching `goal`. Costs traps dearly when hurt. */
  findPath(goal, options = {}) {
    const p = this.player;
    const start = `${p.x},${p.y}`;
    const prev = new Map([[start, null]]);
    const cost = new Map([[start, 0]]);
    const queue = [[p.x, p.y]];
    const hurt = p.hp < 12;
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (goal(x, y) && !(x === p.x && y === p.y)) {
        const path = [];
        let key = `${x},${y}`;
        while (prev.get(key)) {
          const [px, py] = key.split(',').map(Number);
          path.unshift([px, py]);
          key = prev.get(key);
        }
        return path;
      }
      for (const [dx, dy] of DIRS) {
        const ix = x + dx;
        const iy = y + dy;
        if (!this.isWalkable(ix, iy, p)) continue;
        if (this.enemyAt(ix, iy)) continue;
        // The ice slide: stepping onto ice carries the player one tile
        // further in the same direction, when that tile is open ground.
        // The path's node is where the turn actually ends — the landing.
        let lx = ix;
        let ly = iy;
        if (this.tileAt(ix, iy) === ',') {
          const sx = ix + dx;
          const sy = iy + dy;
          const sch = this.tileAt(sx, sy);
          if ((sch === ',' || sch === '.') && this.isWalkable(sx, sy, p) && !this.enemyAt(sx, sy)) {
            lx = sx;
            ly = sy;
          }
        }
        const key = `${lx},${ly}`;
        if (prev.has(key)) continue;
        const ch = this.tileAt(lx, ly);
        // Never route through a pass exit (or the trailhead) unless it is the
        // goal itself: stepping on one changes regions, and a path to the
        // spear must not drag the climb back through the pass.
        if ((ch === '>' || ch === '<' || ch === 'H') && !goal(lx, ly)) continue;
        let stepCost = 1;
        if (ch === '^') stepCost = hurt ? 50 : 3;
        if (ch === '~' && !this.hasTool('rope')) continue;
        const nc = cost.get(`${x},${y}`) + stepCost;
        if (cost.has(key) && cost.get(key) <= nc) continue;
        cost.set(key, nc);
        prev.set(key, `${x},${y}`);
        queue.push([lx, ly]);
      }
    }
    return null;
  }

  /** Take one step along a path: by direction, since a step can land two
   * tiles away where the ice slides. */
  stepAlong(path) {
    const p = this.player;
    this.act(Math.sign(path[0][0] - p.x), Math.sign(path[0][1] - p.y));
  }

  /** One autopilot turn. options.reckless never heals and always charges. */
  autopilotStep(options = {}) {
    if (this.phase !== 'play') return false;
    const p = this.player;
    const reckless = !!options.reckless;
    // 1. Heal when hurt (unless reckless).
    if (!reckless && p.hp <= 12 && (p.inv.bandage ?? 0) > 0) {
      this.useItem(1);
      return true;
    }
    if (!reckless && p.hp <= 8 && (p.inv.ration ?? 0) > 0) {
      this.useItem(4);
      return true;
    }
    // 1b. Slip away when hurt: smoke if a foe is on you, torch if wolves close.
    if (!reckless && p.hp <= 12 && (p.inv.smoke ?? 0) > 0
      && this.liveEnemies().some((e) => e.hp > 0
        && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 1)) {
      this.useItem(2);
      return true;
    }
    if (!reckless && p.hp <= 15 && (p.inv.torch ?? 0) > 0
      && this.liveEnemies().some((e) => e.hp > 0 && e.kind === 'wolf'
        && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 3)) {
      this.useItem(3);
      return true;
    }
    // 1c. Rest and recover when the ground is clear — a breather is cheaper
    // than a bandage, and hunger is slower than healing.
    if (!reckless && p.hp <= 22
      && !this.liveEnemies().some((e) => e.hp > 0
        && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 5)) {
      this.wait();
      return true;
    }
    // 2. Adjacent foe: fight — or slip away when outmatched.
    const adjacent = this.liveEnemies().find((e) => e.hp > 0
      && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 1);
    if (adjacent) {
      // A warden with bare hands is a losing grind: step away, find an edge.
      const warden = adjacent.kind === 'warden' || adjacent.kind === 'wardenElite';
      if (!reckless && warden && p.weapon !== 'spear' && WEAPONS[p.weapon].dmg < 5) {
        const away = this.findPath((x, y) => Math.abs(x - adjacent.x) + Math.abs(y - adjacent.y) >= 4);
        if (away && away.length > 0) {
          this.stepAlong(away);
          return true;
        }
      }
      if (!reckless && adjacent.kind === 'wyrm' && p.weapon !== 'ember' && p.hp < 16) {
        const away = this.findPath((x, y) => Math.abs(x - adjacent.x) + Math.abs(y - adjacent.y) >= 4);
        if (away && away.length > 0) {
          this.stepAlong(away);
          return true;
        }
      }
      if (!reckless && (p.inv.smoke ?? 0) > 0
        && this.liveEnemies().filter((e) => e.hp > 0 && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 1).length >= 2) {
        this.useItem(2);
        return true;
      }
      this.act(Math.sign(adjacent.x - p.x), Math.sign(adjacent.y - p.y));
      return true;
    }
    // 2b. (No crow chase: a crow's peck is a scratch, and chasing a fleeing
    // crow drags the climb backwards through the pass.)
    // 3. Wolves closing in and a torch in hand: rout them.
    const wolvesNear = this.liveEnemies().filter((e) => e.hp > 0 && e.kind === 'wolf'
      && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) <= 3);
    if (!reckless && wolvesNear.length >= 2 && (p.inv.torch ?? 0) > 0) {
      this.useItem(3);
      return true;
    }
    // 4. The curse: stand by the Idol with fire and burn it.
    const target = this.region().features.questTarget;
    if (!this.questDone && this.quest.type === 'curse' && this.regionIndex === 8 && target && p.weapon === 'ember') {
      if (Math.max(Math.abs(target[0] - p.x), Math.abs(target[1] - p.y)) <= 1) {
        this.interact();
        return true;
      }
      const path = this.findPath((x, y) => Math.max(Math.abs(target[0] - x), Math.abs(target[1] - y)) <= 1);
      if (path && path.length > 0) {
        this.stepAlong(path);
        return true;
      }
    }
    // 5. The beast: close with the Wyrm (with fire in hand).
    if (this.quest.type === 'beast' && this.regionIndex === 8 && p.weapon === 'ember') {
      const wyrm = this.liveEnemies().find((e) => e.kind === 'wyrm' && e.hp > 0);
      if (wyrm) {
        const path = this.findPath((x, y) => Math.max(Math.abs(wyrm.x - x), Math.abs(wyrm.y - y)) <= 1);
        if (path && path.length > 0) {
          this.stepAlong(path);
          return true;
        }
      }
    }
    // 6. Pick up gear before moving on: the essential tools anywhere in this
    // region (the quest's gear, the lantern, the rope, the ward-stone) — the
    // rest only if it lies close by, so the climb does not wander.
    // The ember matters only where the quest needs fire, and only while it stands.
    const KEY_ITEMS = ['spear', 'wardstone', 'rope', 'lantern'];
    if (this.quest.type !== 'relic' && !this.questDone) KEY_ITEMS.push('ember');
    const ownsKey = (kind) => {
      if (kind === 'lantern' || kind === 'rope' || kind === 'pitons' || kind === 'wardstone') {
        return this.hasTool(kind);
      }
      if (kind === 'ember') {
        // Fire is the point, not the edge: only wielding it counts.
        return this.player.weapon === 'ember';
      }
      if (kind === 'spear' || kind === 'silverblade' || kind === 'cudgel') {
        // While the quest needs fire, the Brand outranks every sharper edge.
        if (this.quest.type !== 'relic' && !this.questDone && this.player.weapon === 'ember') {
          return true;
        }
        // A better edge already in hand counts as owning it.
        return WEAPONS[this.player.weapon].dmg >= WEAPONS[kind].dmg;
      }
      if (kind === 'leather' || kind === 'chainmail') {
        return this.player.armorDef >= ARMORS[kind].def;
      }
      return false;
    };
    const keyPath = this.findPath((x, y) => {
      const it = this.itemAt(x, y);
      return !!it && KEY_ITEMS.includes(it.kind) && !ownsKey(it.kind) && this.wouldTake(it);
    });
    if (keyPath && keyPath.length > 0) {
      this.stepAlong(keyPath);
      return true;
    }
    const itemPath = this.findPath((x, y) => {
      const it = this.itemAt(x, y);
      return !!it && this.wouldTake(it) && Math.abs(x - p.x) + Math.abs(y - p.y) <= 6;
    });
    if (itemPath && itemPath.length > 0 && itemPath.length <= 6) {
      this.stepAlong(itemPath);
      return true;
    }
    // 7. The clue stone, if this region holds it and it is unread.
    if (this.region().features.clue && !this.clueFound) {
      const clue = this.region().features.clue;
      const path = this.findPath((x, y) => x === clue[0] && y === clue[1]);
      if (path && path.length > 0) {
        this.stepAlong(path);
        return true;
      }
    }
    // 8. Head for the objective: onward while the quest stands, home once it is done.
    if (!this.questDone) {
      if (this.regionIndex === 8) {
        // On the Summit: walk to the quest target.
        const tgt = target ?? [this.region().rooms[0].cx, this.region().rooms[0].cy];
        const path = this.findPath((x, y) => (this.quest.type === 'relic' && x === tgt[0] && y === tgt[1])
          || Math.max(Math.abs(tgt[0] - x), Math.abs(tgt[1] - y)) <= 1);
        if (path && path.length > 0) {
          this.stepAlong(path);
          return true;
        }
      }
      const exit = this.region().exits.forward;
      if (exit) {
        const path = this.findPath((x, y) => x === exit[0] && y === exit[1]);
        if (path && path.length > 0) {
          this.stepAlong(path);
          return true;
        }
      }
    } else {
      if (this.regionIndex === 0) {
        const home = this.region().features.home;
        const path = this.findPath((x, y) => x === home[0] && y === home[1]);
        if (path && path.length > 0) {
          this.stepAlong(path);
          return true;
        }
      }
      const exit = this.region().exits.back;
      if (exit) {
        const path = this.findPath((x, y) => x === exit[0] && y === exit[1]);
        if (path && path.length > 0) {
          this.stepAlong(path);
          return true;
        }
      }
    }
    // 9. Nothing to do: if a foe (not a fleeing crow) blocks the way, go to
    // it and clear it — a foe sitting on the only route will never move
    // on its own. Otherwise wait and let the mountain come to you.
    let nearFoe = null;
    let nearDist = Infinity;
    for (const e of this.liveEnemies()) {
      if (e.hp <= 0 || e.kind === 'crow') continue;
      const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      if (d < nearDist) { nearDist = d; nearFoe = e; }
    }
    if (nearFoe) {
      const path = this.findPath((x, y) => Math.max(Math.abs(nearFoe.x - x), Math.abs(nearFoe.y - y)) <= 1);
      if (path && path.length > 0) {
        this.stepAlong(path);
        return true;
      }
    }
    this.wait();
    return true;
  }

  /** Run the autopilot for up to `maxTurns` turns, stopping early on `stop(game)`. */
  autopilot(maxTurns, stop, options = {}) {
    let steps = 0;
    while (steps < maxTurns && this.phase === 'play') {
      if (stop && stop(this)) break;
      this.autopilotStep(options);
      steps += 1;
    }
    return steps;
  }

  /** A snapshot for tests and the debug handle. */
  snapshot() {
    return {
      phase: this.phase,
      seed: this.seed,
      quest: this.quest.type,
      clueFound: this.clueFound,
      questDone: this.questDone,
      storm: this.storm,
      region: this.regionIndex + 1,
      regionName: this.region().def.name,
      turns: this.turns,
      kills: this.kills,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      weapon: this.player.weapon,
      armor: this.player.armor,
      inv: { ...this.player.inv },
      tools: [...this.player.tools],
      x: this.player.x,
      y: this.player.y,
      enemiesAlive: this.liveEnemies().filter((e) => e.hp > 0).length,
      deathCause: this.deathCause,
      regionsVisited: [...this.regionsVisited].sort(),
    };
  }
}

export { REGIONS, ENEMIES, ITEMS };
