// The creatures of the pass: what each one is, and how it decides its move.
// Every enemy type is a different tactical problem — that is the point of the
// game. Behaviours are small pure functions over a context the game hands in:
// { tiles, player, enemies, rng, isWalkable(x,y), dist }.
import { ENEMIES } from './config.js';

/** Build a live enemy from its roster definition. */
export function makeEnemy(kind, x, y) {
  const def = ENEMIES[kind];
  return {
    kind,
    glyph: def.glyph,
    name: def.name,
    color: def.color,
    x, y,
    hp: def.hp,
    maxHp: def.hp,
    dmg: def.dmg,
    speed: def.speed,
    armor: def.armor,
    ranged: !!def.ranged,
    freeze: def.freeze ?? 0,
    charge: !!def.charge,
    regen: def.regen ?? 0,
    blind: 0, // turns remaining blinded by smoke
    flee: 0, // turns remaining fleeing from fire
    frozen: false,
    turnParity: 0, // for speed 0.5 enemies
    fireMark: 0, // turns remaining during which fire stops regeneration
  };
}

function stepToward(ctx, e, tx, ty) {
  // One step closer to (tx,ty), preferring the axis with the bigger gap,
  // and never stepping onto the player, another enemy, or solid ground.
  const dx = tx - e.x;
  const dy = ty - e.y;
  const axes = Math.abs(dx) >= Math.abs(dy)
    ? [[Math.sign(dx), 0], [0, Math.sign(dy)]]
    : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
  for (const [sx, sy] of axes) {
    if (sx === 0 && sy === 0) continue;
    const nx = e.x + sx;
    const ny = e.y + sy;
    if (ctx.isWalkable(nx, ny, e)) return [nx, ny];
  }
  return null;
}

function stepAway(ctx, e, tx, ty) {
  // One step further from (tx,ty).
  const dx = e.x - tx;
  const dy = e.y - ty;
  const axes = Math.abs(dx) >= Math.abs(dy)
    ? [[Math.sign(dx) || 1, 0], [0, Math.sign(dy)]]
    : [[0, Math.sign(dy) || 1], [Math.sign(dx), 0]];
  for (const [sx, sy] of axes) {
    if (sx === 0 && sy === 0) continue;
    const nx = e.x + sx;
    const ny = e.y + sy;
    if (ctx.isWalkable(nx, ny, e)) return [nx, ny];
  }
  return null;
}

function randomStep(ctx, e) {
  const dirs = ctx.rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  for (const [dx, dy] of dirs) {
    if (ctx.isWalkable(e.x + dx, e.y + dy, e)) return [e.x + dx, e.y + dy];
  }
  return null;
}

/**
 * Decide one enemy's move for this turn. Returns {move:[x,y]} or {attack:true}
 * (adjacent bump) or null (stays). The game applies the decision.
 */
export function enemyAct(ctx, e) {
  if (e.hp <= 0) return null;
  if (e.frozen) {
    e.frozen = false;
    return null; // thaws this turn, acts next turn
  }
  if (e.speed < 1) {
    e.turnParity += 1;
    if (e.turnParity % 2 === 0) return null; // slow creatures act every other turn
  }
  const p = ctx.player;
  const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
  const cheb = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));

  // Smoke-blind or torch-routed enemies wander or flee instead of hunting.
  if (e.blind > 0) {
    e.blind -= 1;
    const step = randomStep(ctx, e);
    return step ? { move: step } : null;
  }
  if (e.flee > 0) {
    e.flee -= 1;
    const step = stepAway(ctx, e, p.x, p.y);
    return step ? { move: step } : null;
  }

  switch (e.kind) {
    case 'wolf': {
      // Hunts in a pack: chases, and attacks when adjacent.
      if (cheb <= 1) return { attack: true };
      const step = stepToward(ctx, e, p.x, p.y);
      return step ? { move: step } : null;
    }
    case 'crow': {
      // Keeps its distance and pecks from two tiles; flees when cornered.
      if (cheb <= 1) {
        const step = stepAway(ctx, e, p.x, p.y);
        return step ? { move: step } : { attack: true };
      }
      if (d === 2) return { attack: true }; // ranged peck
      const step = d < 2 ? stepAway(ctx, e, p.x, p.y) : stepToward(ctx, e, p.x, p.y);
      return step ? { move: step } : null;
    }
    case 'warden':
    case 'wardenElite': {
      // Guards its post: waits until the adventurer comes close, then lumbers in.
      if (cheb <= 1) return { attack: true };
      if (d <= 6) {
        const step = stepToward(ctx, e, p.x, p.y);
        return step ? { move: step } : null;
      }
      return null;
    }
    case 'bat': {
      // Swarms only in the dark; a lantern sends them fleeing.
      if (ctx.lanternLit) {
        const step = stepAway(ctx, e, p.x, p.y);
        return step ? { move: step } : null;
      }
      if (cheb <= 1) return { attack: true };
      const step = stepToward(ctx, e, p.x, p.y);
      return step ? { move: step } : null;
    }
    case 'wraith': {
      // Slides two tiles on ice, one elsewhere; its touch can freeze.
      if (cheb <= 1) return { attack: true };
      const onIce = ctx.tileAt(e.x, e.y) === ',';
      const first = stepToward(ctx, e, p.x, p.y);
      if (!first) return null;
      if (onIce) {
        // Slide: keep going the same way if the next tile is ice too.
        const [sx, sy] = [first[0] - e.x, first[1] - e.y];
        const nx = first[0] + sx;
        const ny = first[1] + sy;
        if (ctx.tileAt(nx, ny) === ',' && ctx.isWalkable(nx, ny, e)) return { move: [nx, ny] };
      }
      return { move: first };
    }
    case 'goat': {
      // Charges in a straight line when lined up; otherwise wanders closer.
      if (cheb <= 1) return { attack: true };
      if (e.x === p.x || e.y === p.y) {
        const sx = Math.sign(p.x - e.x);
        const sy = Math.sign(p.y - e.y);
        const nx = e.x + sx * 2;
        const ny = e.y + sy * 2;
        if (ctx.isWalkable(nx, ny, e) && ctx.isWalkable(e.x + sx, e.y + sy, e)) {
          return { move: [nx, ny] };
        }
      }
      const step = stepToward(ctx, e, p.x, p.y);
      return step ? { move: step } : null;
    }
    case 'wyrm': {
      // The beast: chases, hits hard, heals unless fire marked it.
      if (cheb <= 1) return { attack: true };
      const step = stepToward(ctx, e, p.x, p.y);
      return step ? { move: step } : null;
    }
    default:
      return null;
  }
}
