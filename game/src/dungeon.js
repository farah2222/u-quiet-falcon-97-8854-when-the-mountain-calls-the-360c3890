// The seeded mountain pass: nine connected regions, each a hand-tuned
// generation — rooms and corridors, themed terrain, a chasm on the Ridge,
// a cursed gate before the Summit, and the quest's target at the top.
// Every region is checked connected (back exit to forward exit) before it
// is handed over, so the pass is always crossable.
import { MAP_W, MAP_H, REGIONS } from './config.js';

/** True when the tile blocks movement (walls, trees, water, gate stone). */
export function isSolidTile(ch) {
  return ch === '#' || ch === 'T' || ch === '~' || ch === 'G';
}

/** True when the tile blocks sight. */
export function blocksSight(ch) {
  return ch === '#' || ch === 'T' || ch === 'G';
}

function makeGrid(fill) {
  const grid = [];
  for (let y = 0; y < MAP_H; y += 1) grid.push(new Array(MAP_W).fill(fill));
  return grid;
}

/** Carve a rectangular room of floor into the grid. */
function carveRoom(grid, room, floor) {
  for (let y = room.y; y < room.y + room.h; y += 1) {
    for (let x = room.x; x < room.x + room.w; x += 1) {
      if (x > 0 && x < MAP_W - 1 && y > 0 && y < MAP_H - 1) grid[y][x] = floor;
    }
  }
}

/** Carve an L-shaped corridor between two points. */
function carveCorridor(grid, x0, y0, x1, y1, floor) {
  let x = x0;
  let y = y0;
  const stepX = x1 > x ? 1 : -1;
  while (x !== x1) {
    if (grid[y] && grid[y][x] === '#') grid[y][x] = floor;
    x += stepX;
  }
  const stepY = y1 > y ? 1 : -1;
  while (y !== y1) {
    if (grid[y] && grid[y][x] === '#') grid[y][x] = floor;
    y += stepY;
  }
  if (grid[y] && grid[y][x] === '#') grid[y][x] = floor;
}

function roomsOverlap(a, b) {
  return a.x < b.x + b.w + 1 && a.x + a.w + 1 > b.x && a.y < b.y + b.h + 1 && a.y + a.h + 1 > b.y;
}

/** Breadth-first reachability between two tiles over walkable ground, modelling
 * the ice slide: stepping onto ',' carries the player one tile further in the
 * same direction when that tile is open ground, so a turn is only possible
 * where the slide can stop. A region the plain check calls connected can be
 * impassable on ice — this is the check that matters. */
function reachable(grid, from, to) {
  const seen = new Set();
  const queue = [from];
  seen.add(`${from[0]},${from[1]}`);
  const blocked = (ch) => ch === '#' || ch === '~' || ch === 'G' || ch === 'T' || ch === 'O';
  const landing = (x, y, dx, dy) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx >= MAP_W || ny < 0 || ny >= MAP_H) return null;
    const ch = grid[ny][nx];
    if (blocked(ch)) return null;
    if (ch === ',') {
      const sx = nx + dx;
      const sy = ny + dy;
      if (sx >= 0 && sx < MAP_W && sy >= 0 && sy < MAP_H) {
        const sch = grid[sy][sx];
        if ((sch === ',' || sch === '.') && !blocked(sch)) return [sx, sy];
      }
    }
    return [nx, ny];
  };
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (x === to[0] && y === to[1]) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const dest = landing(x, y, dx, dy);
      if (!dest) continue;
      const key = `${dest[0]},${dest[1]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(dest);
    }
  }
  return false;
}

/**
 * Safety net: if the exits are not connected, carve a corridor between them.
 * Where a gate stands, the corridor is routed through its doorway so the gate
 * stays the only way through; where a chasm stands, it is routed over the
 * ledge. Special tiles ('?','*','O','H','>','<','D') are never overwritten.
 */
function ensureConnected(grid, from, to, floor, gateDoor, ledge) {
  if (reachable(grid, from, to)) return;
  const keep = new Set(['?', '*', 'O', 'H', '>', '<', 'D']);
  const carve = (x, y) => {
    if (x <= 0 || x >= MAP_W - 1 || y <= 0 || y >= MAP_H - 1) return;
    // Carved ground is stone '.', never ice: a corridor the pass cuts must
    // always be a place a turn can end.
    if (!keep.has(grid[y][x])) grid[y][x] = '.';
  };
  let [x, y] = from;
  const [tx, ty] = to;
  // Walk horizontally to the crossing column first (door, or ledge, or direct).
  const crossX = gateDoor ? gateDoor[0] : ledge ? ledge[0] : tx;
  while (x !== crossX) {
    carve(x, y);
    x += crossX > x ? 1 : -1;
  }
  while (y !== ty) {
    carve(x, y);
    y += ty > y ? 1 : -1;
  }
  while (x !== tx) {
    carve(x, y);
    x += tx > x ? 1 : -1;
  }
  carve(tx, ty);
}

/**
 * Generate one region. Returns { tiles, rooms, exits, items, enemies, features }
 * where tiles is a MAP_H x MAP_W array of chars, items/enemies are spawn lists
 * {kind,x,y}, and features marks special tiles (clue stone, quest target, gate).
 */
export function generateRegion(rng, regionIndex, quest) {
  const def = REGIONS[regionIndex];
  const floor = def.floor;
  const grid = makeGrid('#');
  const rooms = [];
  let guard = 0;
  while (rooms.length < 8 && guard < 200) {
    guard += 1;
    const w = rng.range(6, 12);
    const h = rng.range(4, 7);
    const x = rng.range(2, MAP_W - w - 2);
    const y = rng.range(2, MAP_H - h - 2);
    const room = { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
    if (rooms.some((r) => roomsOverlap(r, room))) continue;
    rooms.push(room);
    carveRoom(grid, room, floor);
  }
  // Connect the rooms in a chain, plus two extra links so the pass has loops.
  for (let i = 1; i < rooms.length; i += 1) {
    carveCorridor(grid, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy, floor);
  }
  for (let i = 0; i < 2; i += 1) {
    const a = rng.pick(rooms);
    const b = rng.pick(rooms);
    if (a !== b) carveCorridor(grid, a.cx, a.cy, b.cx, b.cy, floor);
  }

  const features = { clue: null, questTarget: null, gateDoor: null, home: null, ledge: null };
  const items = [];
  const enemies = [];

  // Exits: '<' in the first room (back), '>' in the last room (onward).
  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  const exits = {};
  if (regionIndex > 0) {
    exits.back = [first.cx, first.cy];
    grid[first.cy][first.cx] = '<';
  } else {
    features.home = [first.cx, first.cy];
    grid[first.cy][first.cx] = 'H';
  }
  if (regionIndex < 8) {
    exits.forward = [last.cx, last.cy];
    grid[last.cy][last.cx] = '>';
  }

  // The chasm on the Windy Ridge: a band of '~' across the map with a
  // one-tile ledge, and a full-height corridor at the ledge so the band is
  // always crossable. Rope lets the adventurer cross anywhere instead.
  if (def.chasm) {
    const bandY = Math.floor(MAP_H / 2);
    const ledgeX = rng.range(8, MAP_W - 9);
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (x !== ledgeX) grid[bandY][x] = '~';
    }
    grid[bandY][ledgeX] = floor;
    for (let y = 1; y < MAP_H - 1; y += 1) {
      if (grid[y][ledgeX] === '#') grid[y][ledgeX] = floor;
    }
    features.ledge = [ledgeX, bandY];
  }

  // The cursed gate: a wall of 'G' across the map with a single doorway 'D',
  // and a full-height corridor at the doorway so both sides always connect.
  if (def.gate) {
    const gateY = Math.floor(MAP_H / 2);
    const doorX = rng.range(8, MAP_W - 9);
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (x !== doorX) grid[gateY][x] = 'G';
    }
    grid[gateY][doorX] = 'D';
    for (let y = 1; y < MAP_H - 1; y += 1) {
      if (y !== gateY && grid[y][doorX] === '#') grid[y][doorX] = floor;
    }
    features.gateDoor = [doorX, gateY];
  }

  // Themed decor scattered on the floor (walkable except trees). This runs
  // BEFORE the connectivity check: a tree in a one-tile corridor would seal
  // the pass, and the check carves through it.
  const decorTiles = [];
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (grid[y][x] === floor) decorTiles.push([x, y]);
    }
  }
  for (const [x, y] of decorTiles) {
    if (rng.next() < def.decorChance) {
      grid[y][x] = def.decor;
    }
  }

  // Ice needs brakes: a whole region of unbroken ',' is a slide trap — a
  // tile ringed by ice can never be landed on, and the pass seals itself.
  // Scatter stone through the Icefall so a turn can always end somewhere.
  if (floor === ',') {
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        if (grid[y][x] === ',' && rng.next() < 0.35) grid[y][x] = '.';
      }
    }
  }

  // Guarantee the exits connect (through the door / over the ledge if needed).
  const startPoint = regionIndex === 0 ? features.home : exits.back;
  const endPoint = regionIndex === 8 ? [last.cx, last.cy] : exits.forward;
  ensureConnected(grid, startPoint, endPoint, floor, features.gateDoor, features.ledge);

  const floorTiles = [];
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (grid[y][x] === floor) floorTiles.push([x, y]);
    }
  }
  const shuffled = rng.shuffle(floorTiles);
  let cursor = 0;
  const takeSpot = () => {
    if (cursor >= shuffled.length) return null;
    const spot = shuffled[cursor];
    cursor += 1;
    return spot;
  };
  const farFrom = (spot, others, minDist) => {
    for (const o of others) {
      if (Math.abs(o[0] - spot[0]) + Math.abs(o[1] - spot[1]) < minDist) return false;
    }
    return true;
  };

  // The clue stone at the Old Shrine.
  if (def.clue) {
    const spot = takeSpot();
    if (spot) {
      features.clue = spot;
      grid[spot[1]][spot[0]] = '?';
    }
  }

  // The quest target on the Summit.
  if (regionIndex === 8) {
    const spot = takeSpot();
    if (spot) {
      features.questTarget = spot;
      if (quest.type === 'relic') grid[spot[1]][spot[0]] = '*';
      else if (quest.type === 'curse') grid[spot[1]][spot[0]] = 'O';
    }
  }

  // The Idol stands solid: placing it after the first check can seal a
  // corridor, so verify the pass once more (carving around it if needed).
  ensureConnected(grid, startPoint, endPoint, floor, features.gateDoor, features.ledge);

  // The clue and the quest target must be reachable too, not just the exits:
  // a clue stone in a sealed pocket is a dead quest.
  if (features.clue) ensureConnected(grid, startPoint, features.clue, floor, features.gateDoor, features.ledge);
  if (features.questTarget) {
    let targetPoint = features.questTarget;
    if (quest.type === 'curse') {
      // The Idol is solid; the player must be able to stand beside it.
      const [qx, qy] = features.questTarget;
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => [qx + dx, qy + dy])
        .find(([ax, ay]) => ax > 0 && ax < MAP_W - 1 && ay > 0 && ay < MAP_H - 1
          && (grid[ay][ax] === floor || grid[ay][ax] === '.'));
      if (adj) targetPoint = adj;
    }
    ensureConnected(grid, startPoint, targetPoint, floor, features.gateDoor, features.ledge);
  }

  // Spike traps on the Scree Slope (and a couple on the Ridge).
  const trapCount = def.traps ?? (regionIndex === 6 ? 2 : 0);
  for (let i = 0; i < trapCount; i += 1) {
    const spot = takeSpot();
    if (!spot) break;
    if (grid[spot[1]][spot[0]] !== floor) continue;
    grid[spot[1]][spot[0]] = '^';
  }

  // Items: the region's list, placed on open floor.
  for (const kind of def.items) {
    const spot = takeSpot();
    if (!spot) break;
    if (grid[spot[1]][spot[0]] !== floor) continue;
    items.push({ kind, x: spot[0], y: spot[1] });
  }
  // A little extra loot, so the pass rewards the thorough.
  const bonusKinds = ['bandage', 'ration', 'torch', 'smoke', 'cudgel', 'leather'];
  for (let i = 0; i < 3; i += 1) {
    if (!rng.chance(0.7)) continue;
    const spot = takeSpot();
    if (!spot || grid[spot[1]][spot[0]] !== floor) continue;
    items.push({ kind: rng.pick(bonusKinds), x: spot[0], y: spot[1] });
  }

  // Enemies, spread out so no room starts as a mob.
  const placed = [];
  for (const [kind, count] of def.enemies) {
    for (let i = 0; i < count; i += 1) {
      let spot = null;
      for (let tries = 0; tries < 12; tries += 1) {
        const s = takeSpot();
        if (!s) break;
        if (grid[s[1]][s[0]] !== floor) continue;
        if (!farFrom(s, placed, 4)) continue;
        spot = s;
        break;
      }
      if (!spot) continue;
      placed.push(spot);
      enemies.push({ kind, x: spot[0], y: spot[1] });
    }
  }

  // The quest's boss on the Summit, beside its target — on open ground,
  // searching outward until a floor tile is found, so the beast always exists.
  if (regionIndex === 8) {
    const target = features.questTarget;
    let bossSpot = null;
    if (target) {
      for (let r = 1; r <= 4 && !bossSpot; r += 1) {
        for (let dy = -r; dy <= r && !bossSpot; dy += 1) {
          for (let dx = -r; dx <= r && !bossSpot; dx += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const nx = target[0] + dx;
            const ny = target[1] + dy;
            if (nx > 0 && nx < MAP_W - 1 && ny > 0 && ny < MAP_H - 1
              && (grid[ny][nx] === floor || grid[ny][nx] === '.')) {
              bossSpot = [nx, ny];
            }
          }
        }
      }
    }
    if (!bossSpot) bossSpot = takeSpot();
    if (bossSpot) {
      if (quest.type === 'beast') {
        enemies.push({ kind: 'wyrm', x: bossSpot[0], y: bossSpot[1] });
      } else {
        enemies.push({ kind: 'wardenElite', x: bossSpot[0], y: bossSpot[1] });
      }
    }
  }

  return { tiles: grid, rooms, exits, items, enemies, features, def };
}
