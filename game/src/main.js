// Bootstrap for When the Mountain Calls: read the seed from the URL,
// stage a screenshot scene when ?shot= is given, wire the keyboard,
// and expose a debug handle for playtests (window.__mountain).
import { Game } from './game.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const shot = params.get('shot');

function randomSeed() {
  return String(10000 + Math.floor(Math.random() * 90000));
}

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;

let game = new Game(seedParam ?? randomSeed());
let unbind = null;

function draw() {
  render(canvas, game);
  window.__mountain = {
    game,
    snapshot: () => game.snapshot(),
    log: () => game.logLines.slice(-8),
  };
}

function bind() {
  if (unbind) unbind();
  unbind = bindInput(game, {
    onAction: draw,
    onRestart: () => {
      game = new Game(randomSeed());
      bind();
      draw();
    },
  });
}

if (shot) {
  stageShot(shot, game);
  draw();
  window.__shotReady = true;
} else {
  bind();
  draw();
  window.__shotReady = true;
}
