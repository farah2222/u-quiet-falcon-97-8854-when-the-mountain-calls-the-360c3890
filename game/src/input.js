// Keyboard controls for When the Mountain Calls.
// Arrows / WASD move, Q E Z C move diagonally, '.' waits, 1-4 use items,
// Shift+E interacts, '?' shows help, Enter starts, R restarts after the run ends.
// (Lowercase 'e' is the up-right diagonal; uppercase E is interact.)
const KEY_MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  Q: [-1, -1], Z: [-1, 1], C: [1, 1],
};

/**
 * Wire the keyboard to a game. `hooks` is { onAction(), onRestart() } — called
 * after every action that changed the game, so the caller can re-render.
 * Returns a function that removes the listener.
 */
export function bindInput(game, hooks) {
  const handler = (event) => {
    const key = event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) {
      event.preventDefault();
    }
    if (game.phase === 'title') {
      if (key === 'Enter') {
        game.start();
        hooks.onAction();
      }
      return;
    }
    if (game.phase === 'dead' || game.phase === 'won') {
      if (key === 'r' || key === 'R') {
        hooks.onRestart();
      }
      return;
    }
    if (key === 'E') {
      game.interact();
      hooks.onAction();
      return;
    }
    if (KEY_MOVES[key]) {
      const [dx, dy] = KEY_MOVES[key];
      game.act(dx, dy);
      hooks.onAction();
      return;
    }
    if (key === '.' || key === ' ') {
      game.wait();
      hooks.onAction();
      return;
    }
    if (key >= '1' && key <= '4') {
      game.useItem(Number(key));
      hooks.onAction();
      return;
    }
    if (key === '?') {
      game.log('Move arrows/WASD · diagonals QEZC · wait . · items 1-4 · Shift+E interact · R restart when the run ends.');
      hooks.onAction();
    }
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
