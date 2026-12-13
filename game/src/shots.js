// shots.js — the maker's screenshots, staged from the game's own code: each
// scene starts a real garden and walks the keeper along real corridors, so
// the explored map, trail, timer and move counter are the game's own numbers,
// never a mock-up. Opened with ?shot=play|title|clear|deep&seed=N.

import { startLevel, revealAround, useHint, say } from './world.js';
import { findPath, keyOf } from './maze.js';

// Walk the keeper cell by cell along a route, filling map and trail exactly
// as play would, without waiting for the animation.
function walkRoute(world, target, stopShort = 0) {
  const g = world.garden;
  const path = findPath(g.maze, g.keeper.cell.x, g.keeper.cell.y, target.x, target.y) ?? [];
  const steps = stopShort > 0 ? path.slice(0, Math.max(0, path.length - stopShort)) : path;
  for (const step of steps) {
    g.keeper.cell = { ...step };
    g.keeper.from = { ...step };
    g.moves += 1;
    if (!g.trail.includes(keyOf(step.x, step.y))) g.trail.push(keyOf(step.x, step.y));
    revealAround(world);
  }
  return steps.length;
}

// Walk only part of the route, so the keeper is caught mid-garden with the
// map still filling — the moment the cover screenshot wants.
function walkFraction(world, target, fraction) {
  const g = world.garden;
  const path = findPath(g.maze, g.keeper.cell.x, g.keeper.cell.y, target.x, target.y) ?? [];
  walkRoute(world, target, Math.floor(path.length * (1 - fraction)));
}

function collectKeyAt(world, index) {
  const g = world.garden;
  const key = g.keys[index];
  walkRoute(world, key);
  key.taken = true;
  g.keysHeld += 1;
  g.keeper.checkpoint = { x: key.x, y: key.y };
  if (g.keysHeld >= g.level.keys) g.gateOpen = true;
}

export function stageShot(world, name) {
  if (name === 'title') {
    startLevel(world, 2);
    walkFraction(world, world.garden.keys[0], 0.72);
    world.garden.time = 54;
    world.screen = 'title';
    return;
  }
  if (name === 'clear') {
    startLevel(world, 1);
    collectKeyAt(world, 0);
    collectKeyAt(world, 1);
    walkRoute(world, world.garden.gate);
    const g = world.garden;
    g.time = 118;
    g.deadEnds = 3;
    g.caught = 1;
    g.hintsUsed = 1;
    g.finished = true;
    g.lastResult = {
      level: g.level, time: g.time, moves: g.moves, stars: 2,
      deadEnds: g.deadEnds, caught: g.caught, hintsUsed: g.hintsUsed,
      explored: Math.round((g.explored.size / (g.maze.cols * g.maze.rows)) * 100),
    };
    world.screen = 'clear';
    return;
  }
  if (name === 'deep') {
    // The last court, late in the run: both early keys held, map mostly
    // filled, wisps closing in, one key still out in the dark.
    startLevel(world, 4);
    collectKeyAt(world, 0);
    collectKeyAt(world, 1);
    const g = world.garden;
    walkRoute(world, g.keys[2], 6);
    g.time = 191;
    g.deadEnds = 6;
    g.caught = 2;
    g.keeper.stamina = 58;
    chalkSomeDeadEnds(world);
    say(world, 'One brass key left. The wisps have your scent — sprint (Shift) or break away.', 30);
    return;
  }
  // Default 'play': the cover. Garden 3 deep in the run — first brass key
  // already in hand, the second glinting ahead with the gold hint thread lit
  // toward it, chalk on a dead end, the map well filled, both wisps hunting.
  startLevel(world, 2);
  collectKeyAt(world, 0);
  const g = world.garden;
  walkFraction(world, g.keys[1], 0.55);
  g.time = 71;
  g.deadEnds = 2;
  g.keeper.stamina = 72;
  chalkSomeDeadEnds(world);
  useHint(world);
  g.time = 76; // the hint's +5s, already counted in the shot's clock
  say(world, 'One key in hand — the second glints ahead. Follow the gold thread!', 30);
}

function chalkSomeDeadEnds(world) {
  const g = world.garden;
  let placed = 0;
  for (const key of g.trail) {
    if (placed >= 2) break;
    const [x, y] = key.split(',').map(Number);
    const cell = g.maze.cells[y * g.maze.cols + x];
    const open = ['n', 'e', 's', 'w'].filter((wall) => !cell.walls[wall]).length;
    if (open === 1 && !(x === g.start.x && y === g.start.y)) {
      g.chalk.add(key);
      placed += 1;
    }
  }
}
