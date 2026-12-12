// main.js — boot and heartbeat of Lantern of the Hollow Hedge: fit the canvas
// to the window, wire keyboard and mouse to the run, and advance the garden
// on a fixed clock so the timer, wisps and lantern all keep honest time.

import { VIEW } from './config.js';
import { createWorld, startLevel, updateWorld, useHint, say } from './world.js';
import { drawWorld } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { seedFromQuery } from './random.js';
import { sounds, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const world = createWorld(seedFromQuery(window.location.search));
startLevel(world, 0);
world.screen = 'title';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(world, shot);
  window.__shotReady = false;
}

function announce(text) {
  if (status) status.textContent = text;
}

const actions = {
  hint() {
    if (world.screen === 'play') useHint(world);
  },
  chalk() {
    if (world.screen !== 'play') return;
    world.garden.chalkMode = !world.garden.chalkMode;
    say(world, world.garden.chalkMode
      ? 'Chalk mode: click a corridor to mark it. Press C again to walk.'
      : 'Chalk away. Click a corridor to walk there.');
    sounds.click();
  },
  pause() {
    if (world.screen === 'play') { world.screen = 'pause'; announce('Paused'); }
    else if (world.screen === 'pause') { world.screen = 'play'; announce('Resumed'); }
    sounds.click();
  },
  restart() {
    if (world.screen === 'title') return;
    startLevel(world, world.levelIndex);
    announce(`Restarted ${world.garden.level.name}`);
    sounds.click();
  },
  sound() {
    setMuted(!isMuted());
    say(world, isMuted() ? 'Sound off.' : 'Sound on.');
  },
  menu() {
    world.screen = 'title';
    sounds.click();
  },
  confirm() {
    if (world.screen === 'title') actions.button('start');
    else if (world.screen === 'clear') actions.button('next');
    else if (world.screen === 'win') actions.button('menu');
    else if (world.screen === 'pause') actions.pause();
  },
  button(id) {
    sounds.click();
    if (id === 'start') {
      startLevel(world, 0);
      announce('Garden 1: Rosewood Gate. Find the brass key, then the Moon Gate.');
    } else if (id.startsWith('level-')) {
      const index = Number(id.slice('level-'.length));
      if (index < world.unlocked || shot) {
        startLevel(world, index);
        announce(`Garden ${index + 1}: ${world.garden.level.name}`);
      } else {
        say(world, 'That garden is still locked — clear the one before it.');
        world.screen = 'title';
      }
    } else if (id === 'next') {
      startLevel(world, Math.min(world.levelIndex + 1, 4));
    } else if (id === 'replay' || id === 'restart') {
      actions.restart();
    } else if (actions[id]) {
      actions[id]();
    }
  },
};

attachInput(canvas, world, actions);

let last = performance.now();
let shotFrames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // In a staged screenshot the clock holds still, so the shot is the scene
  // the maker framed; in play it always runs.
  updateWorld(world, shot ? 0.016 : dt);
  drawWorld(ctx, world);
  if (shot && ++shotFrames === 12) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
