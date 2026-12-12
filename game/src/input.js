// input.js — hands on the lantern: WASD and arrows walk, Shift sprints,
// clicking a corridor walks you there along the shortest route, right-click
// (or chalk mode) marks a dead end, and every panel button answers the mouse.

import { DIRS } from './maze.js';
import { cellAtPixel } from './render.js';
import { queueWalkTo, toggleChalk } from './world.js';

const KEY_DIRS = {
  KeyW: 'north', ArrowUp: 'north',
  KeyD: 'east', ArrowRight: 'east',
  KeyS: 'south', ArrowDown: 'south',
  KeyA: 'west', ArrowLeft: 'west',
};

export function attachInput(canvas, world, actions) {
  const held = new Set();

  const refreshHeld = () => {
    const garden = world.garden;
    if (!garden) return;
    const last = [...held].pop();
    garden.heldDir = last ? DIRS.find((dir) => dir.name === last) : null;
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat && !KEY_DIRS[event.code]) return;
    const dirName = KEY_DIRS[event.code];
    if (dirName) {
      event.preventDefault();
      held.add(dirName);
      refreshHeld();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (world.garden) world.garden.sprinting = true;
      return;
    }
    const action = {
      KeyH: 'hint', KeyP: 'pause', KeyR: 'restart', KeyM: 'sound',
      KeyC: 'chalk', Escape: 'menu', Enter: 'confirm', Space: 'confirm',
    }[event.code];
    if (action) {
      event.preventDefault();
      actions[action]?.();
    }
  });

  window.addEventListener('keyup', (event) => {
    const dirName = KEY_DIRS[event.code];
    if (dirName) {
      held.delete(dirName);
      refreshHeld();
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (world.garden) world.garden.sprinting = false;
    }
  });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    const point = toCanvas(event);
    const button = [...world.buttons].reverse().find((b) =>
      point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (button) {
      actions.button?.(button.id);
      return;
    }
    if (world.screen !== 'play' || !world.garden) return;
    const cell = cellAtPixel(world.garden, point.x, point.y);
    if (!cell) return;
    if (event.button === 2 || world.garden.chalkMode) {
      toggleChalk(world, cell.x, cell.y);
    } else {
      queueWalkTo(world, cell.x, cell.y);
    }
  });
}
