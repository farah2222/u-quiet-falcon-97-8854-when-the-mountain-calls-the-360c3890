// Combat resolution for When the Mountain Calls: one honest function for a
// blow in either direction — hit chance, weapon damage, armour, fire, freeze
// — plus traps and the cursed gate. No hidden numbers: every roll is logged.
import { TUNING, WEAPONS } from './config.js';

/** The player's current weapon definition. */
export function playerWeapon(player) {
  return WEAPONS[player.weapon] ?? WEAPONS.fists;
}

/** Damage the player takes after armour, never below 1. */
export function damageToPlayer(player, raw) {
  return Math.max(1, raw - (player.armorDef ?? 0));
}

/** Damage an enemy takes after its armour, never below 1; pierce ignores armour. */
export function damageToEnemy(enemy, raw, pierce = 0) {
  const armor = Math.max(0, (enemy.armor ?? 0) - pierce);
  return Math.max(1, raw - armor);
}

/**
 * The player attacks an enemy. Returns a log line (or null when the blow misses).
 * Fire from an Ember Brand marks the target: regeneration stops for 3 turns.
 */
export function playerAttack(rng, player, enemy) {
  const weapon = playerWeapon(player);
  if (rng.next() > TUNING.hitChance) {
    return `${player.name} swings the ${weapon.name} at the ${enemy.name} — and misses!`;
  }
  const dmg = damageToEnemy(enemy, weapon.dmg, weapon.pierce ?? 0);
  enemy.hp -= dmg;
  let line = `${player.name} hits the ${enemy.name} with the ${weapon.name} for ${dmg}.`;
  if (weapon.fire) {
    enemy.fireMark = 3;
    line += ' The fire catches — it will not heal.';
  }
  if (enemy.hp <= 0) line += ` The ${enemy.name} falls.`;
  return line;
}

/**
 * An enemy attacks the player. Returns a log line (or null on a miss).
 * A wraith's touch can freeze: the adventurer loses the next turn.
 */
export function enemyAttack(rng, enemy, player) {
  if (rng.next() > TUNING.enemyHitChance) {
    return `The ${enemy.name} lunges at ${player.name} — and misses!`;
  }
  const dmg = damageToPlayer(player, enemy.dmg);
  player.hp -= dmg;
  let line = `The ${enemy.name} hits ${player.name} for ${dmg}.`;
  if (enemy.freeze > 0 && rng.next() < enemy.freeze) {
    player.frozen = true;
    line += ' The cold bites deep — you are frozen still!';
  }
  return line;
}

/** A ranged peck from a crow two tiles away. */
export function enemyRangedAttack(rng, enemy, player) {
  if (rng.next() > 0.5) return `The ${enemy.name} swoops — and misses!`;
  const dmg = damageToPlayer(player, enemy.dmg);
  player.hp -= dmg;
  return `The ${enemy.name} pecks ${player.name} from afar for ${dmg}.`;
}
