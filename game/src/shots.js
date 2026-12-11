// The screenshot scenes behind ?shot=start|play|encounter|return|end.
// Each one plays the real rules forward from a fresh game with the autopilot,
// so every frame is what a real game looks like and the same seed always
// gives the same frame. The cover (play) shows the pass mid-climb with the
// clue found and gear in hand; encounter shows an ordinary fight with its
// choice; return shows the changed pass on the way home; end shows the run's
// outcome.
import { Game } from './game.js';

/** Stage `game` (already created with its seed) into the named scene. */
export function stageShot(name, game) {
  if (name === 'start') {
    // The title screen: the game has not started.
    return game;
  }
  game.start();
  if (name === 'play') {
    // Mid-climb: the clue found, gear in hand, foes near.
    game.autopilot(500, (g) => g.regionIndex >= 2 && g.clueFound
      && g.liveEnemies().some((e) => e.hp > 0
        && Math.abs(e.x - g.player.x) + Math.abs(e.y - g.player.y) <= 5));
    return game;
  }
  if (name === 'encounter') {
    // An ordinary encounter with a real choice: two or more foes close by.
    game.autopilot(900, (g) => {
      const near = g.liveEnemies().filter((e) => e.hp > 0
        && Math.max(Math.abs(e.x - g.player.x), Math.abs(e.y - g.player.y)) <= 2);
      return near.length >= 2 && g.turns > 20;
    });
    return game;
  }
  if (name === 'return') {
    // The quest done, the mountain woken, on the way home through the changed pass.
    game.autopilot(5000, (g) => g.questDone && g.regionIndex <= 2 && g.turns > 100);
    return game;
  }
  if (name === 'end') {
    // A hurried, reckless climb — the mountain keeps this one.
    game.autopilot(3000, null, { reckless: true });
    return game;
  }
  return game;
}

export { Game };
