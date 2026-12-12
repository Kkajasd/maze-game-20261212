// world.js — the run itself: one garden, the keeper walking it, the wisps
// hunting it, and everything the clock counts. Movement is smooth between
// cells but decided cell by cell, so the hedge always has the last word.

import { LEVELS, RULES, starsFor } from './config.js';
import { generateMaze, findPath, pickFarCells, openDirs, keyOf, distancesFrom } from './maze.js';
import { makeRng } from './random.js';
import { sounds } from './audio.js';

export function createWorld(seed) {
  return {
    seed,
    screen: 'title',           // title | play | pause | clear | win
    levelIndex: 0,
    unlocked: 1,
    totalStars: 0,
    campaignTime: 0,
    campaignMoves: 0,
    message: '',
    messageUntil: 0,
    buttons: [],               // clickable rects the renderer registers
    now: 0,
    garden: null,
  };
}

export function startLevel(world, levelIndex) {
  const level = LEVELS[levelIndex];
  const rng = makeRng(world.seed + levelIndex * 7919);
  const maze = generateMaze(level.cols, level.rows, rng, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const gate = { x: level.cols - 1, y: 0 };
  const banned = new Set([keyOf(start.x, start.y), keyOf(gate.x, gate.y)]);
  const keyCells = pickKeyCells(maze, start, gate, level.keys, rng);
  keyCells.forEach((cell) => banned.add(keyOf(cell.x, cell.y)));
  const jarCells = pickFarCells(maze, gate, level.jars, rng, banned);
  jarCells.forEach((cell) => banned.add(keyOf(cell.x, cell.y)));
  const thornCells = pickFarCells(maze, start, level.thorns, rng, banned)
    .filter((cell) => Math.abs(cell.x - start.x) + Math.abs(cell.y - start.y) > 3);
  const wispCells = pickFarCells(maze, start, level.wisps, rng, banned);

  world.levelIndex = levelIndex;
  world.screen = 'play';
  world.garden = {
    level, maze, start, gate, rng,
    keeper: {
      cell: { ...start }, from: { ...start }, to: null, progress: 0,
      facing: 'east', walkPhase: 0, stamina: RULES.staminaMax,
      checkpoint: { ...start }, invulnerableUntil: 0,
    },
    keys: keyCells.map((cell) => ({ ...cell, taken: false })),
    jars: jarCells.map((cell) => ({ ...cell, taken: false })),
    thorns: new Map(thornCells.map((cell) => [keyOf(cell.x, cell.y), { ...cell, snagged: false }])),
    wisps: wispCells.map((cell, i) => ({
      cell: { ...cell }, from: { ...cell }, to: null, progress: 0,
      timer: 0.5 + i * 0.37, phase: rng.range(0, Math.PI * 2),
    })),
    explored: new Set(),
    trail: [keyOf(start.x, start.y)],
    chalk: new Set(),
    chalkMode: false,
    queuedPath: [],
    heldDir: null,
    sprinting: false,
    time: 0, moves: 0, deadEnds: 0, caught: 0, hintsUsed: 0,
    keysHeld: 0, gateOpen: false, finished: false,
    hintPath: [], hintUntil: 0, revealUntil: 0,
    particles: [], fireflies: makeFireflies(rng),
    lastResult: null,
  };
  revealAround(world);
  say(world, `${level.name} — find ${level.keys} brass key${level.keys > 1 ? 's' : ''}, then the Moon Gate.`, 4.5);
  return world.garden;
}

// Keys hide in dead ends spread across the whole garden: each new key is the
// dead end farthest (along corridors) from the start, the gate and the keys
// already placed, so collecting them is a tour, not one long trek to a corner.
function pickKeyCells(maze, start, gate, count, rng) {
  const anchors = [start, gate];
  const chosen = [];
  for (let n = 0; n < count; n++) {
    const maps = anchors.map((anchor) => distancesFrom(maze, anchor.x, anchor.y));
    let best = null;
    let bestScore = -1;
    for (const cell of maze.cells) {
      if ((cell.x === start.x && cell.y === start.y)
          || (cell.x === gate.x && cell.y === gate.y)) continue;
      if (chosen.some((other) => other.x === cell.x && other.y === cell.y)) continue;
      const nearest = Math.min(...maps.map((map) => map.get(keyOf(cell.x, cell.y)) ?? 0));
      const deadEnd = openDirs(maze, cell.x, cell.y).length === 1 ? 10 : 0;
      const score = nearest + deadEnd + rng.range(0, 4);
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    chosen.push({ x: best.x, y: best.y });
    anchors.push(best);
  }
  return chosen;
}

function makeFireflies(rng) {
  return Array.from({ length: 46 }, () => ({
    x: rng.next(), y: rng.next(), phase: rng.range(0, Math.PI * 2),
    speed: rng.range(0.12, 0.4), drift: rng.range(0.004, 0.016),
  }));
}

export function say(world, text, seconds = 3) {
  world.message = text;
  world.messageUntil = world.now + seconds;
}

export function revealAround(world) {
  const g = world.garden;
  const radius = world.now < g.revealUntil ? RULES.jarReveal : RULES.lanternRadius;
  const { x: cx, y: cy } = g.keeper.cell;
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= g.maze.cols || y >= g.maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) g.explored.add(keyOf(x, y));
    }
  }
}

export function exploredPercent(world) {
  const g = world.garden;
  return Math.round((g.explored.size / (g.maze.cols * g.maze.rows)) * 100);
}

// The keeper's drawn position, in cell coordinates, mid-step included.
export function keeperPosition(garden) {
  const k = garden.keeper;
  if (!k.to) return { x: k.cell.x, y: k.cell.y };
  const t = smooth(k.progress);
  return {
    x: k.from.x + (k.to.x - k.from.x) * t,
    y: k.from.y + (k.to.y - k.from.y) * t,
  };
}

export function wispPosition(wisp) {
  if (!wisp.to) return { x: wisp.cell.x, y: wisp.cell.y };
  const t = smooth(wisp.progress);
  return {
    x: wisp.from.x + (wisp.to.x - wisp.from.x) * t,
    y: wisp.from.y + (wisp.to.y - wisp.from.y) * t,
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

export function queueWalkTo(world, tx, ty) {
  const g = world.garden;
  const from = g.keeper.to ?? g.keeper.cell;
  const path = findPath(g.maze, from.x, from.y, tx, ty);
  if (path) g.queuedPath = path;
  return Boolean(path);
}

export function toggleChalk(world, x, y) {
  const g = world.garden;
  const key = keyOf(x, y);
  if (g.chalk.has(key)) { g.chalk.delete(key); sounds.chalk(); return true; }
  if (g.chalk.size >= RULES.chalkMax) {
    say(world, `Your chalk is spent — ${RULES.chalkMax} marks at most. Click one to rub it out.`);
    return false;
  }
  g.chalk.add(key);
  sounds.chalk();
  return true;
}

export function useHint(world) {
  const g = world.garden;
  if (world.screen !== 'play' || g.finished) return;
  const target = nextObjective(g);
  const from = g.keeper.to ?? g.keeper.cell;
  const path = findPath(g.maze, from.x, from.y, target.x, target.y) ?? [];
  g.hintPath = path.slice(0, RULES.hintSteps);
  g.hintUntil = world.now + RULES.hintSeconds;
  g.time += RULES.hintPenalty;
  g.hintsUsed += 1;
  sounds.hint();
  say(world, `Lantern flare: +${RULES.hintPenalty}s. Follow the gold thread toward ${target.label}.`);
}

function nextObjective(garden) {
  const missing = garden.keys.find((key) => !key.taken);
  return missing
    ? { x: missing.x, y: missing.y, label: 'the nearest brass key' }
    : { x: garden.gate.x, y: garden.gate.y, label: 'the Moon Gate' };
}

export function updateWorld(world, dt) {
  world.now += dt;
  const g = world.garden;
  if (!g) return;
  for (const fly of g.fireflies) {
    fly.phase += dt * fly.speed * 4;
    fly.x += Math.sin(fly.phase) * fly.drift * dt;
    fly.y += Math.cos(fly.phase * 0.8) * fly.drift * dt;
  }
  g.particles = g.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of g.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 0.35 * dt; }
  if (world.screen !== 'play' || g.finished) return;
  g.time += dt;
  updateKeeper(world, dt);
  updateWisps(world, dt);
}

function updateKeeper(world, dt) {
  const g = world.garden;
  const k = g.keeper;
  const wantSprint = g.sprinting && k.stamina > 1;
  if (wantSprint && k.to) k.stamina = Math.max(0, k.stamina - RULES.staminaDrain * dt);
  else k.stamina = Math.min(RULES.staminaMax, k.stamina + RULES.staminaRegen * dt);

  if (!k.to) {
    const next = nextStep(world);
    if (next) {
      k.from = { ...k.cell };
      k.to = next;
      k.progress = 0;
      k.facing = next.x > k.cell.x ? 'east' : next.x < k.cell.x ? 'west'
        : next.y > k.cell.y ? 'south' : 'north';
    }
  }
  if (!k.to) return;
  const inThorns = g.thorns.has(keyOf(k.to.x, k.to.y));
  const speed = (wantSprint ? RULES.sprintSpeed : RULES.walkSpeed)
    * (inThorns ? RULES.thornSlow : 1);
  k.progress += speed * dt;
  k.walkPhase += dt * speed * 2.4;
  if (k.progress >= 1) {
    k.cell = { ...k.to };
    k.from = { ...k.cell };
    k.to = null;
    k.progress = 0;
    arriveAtCell(world);
  }
}

function nextStep(world) {
  const g = world.garden;
  const k = g.keeper;
  if (g.heldDir) {
    g.queuedPath = [];
    const dir = g.heldDir;
    const cell = g.maze.cells[k.cell.y * g.maze.cols + k.cell.x];
    if (!cell.walls[dir.wall]) {
      return { x: k.cell.x + dir.dx, y: k.cell.y + dir.dy };
    }
    if (!g.bumpAt || world.now - g.bumpAt > 0.35) {
      g.bumpAt = world.now;
      sounds.bump();
    }
    return null;
  }
  while (g.queuedPath.length) {
    const next = g.queuedPath.shift();
    if (Math.abs(next.x - k.cell.x) + Math.abs(next.y - k.cell.y) === 1) return next;
  }
  return null;
}

function arriveAtCell(world) {
  const g = world.garden;
  const { x, y } = g.keeper.cell;
  g.moves += 1;
  sounds.step();
  if (!g.trail.includes(keyOf(x, y))) g.trail.push(keyOf(x, y));
  if (openDirs(g.maze, x, y).length === 1
      && !(x === g.start.x && y === g.start.y) && !(x === g.gate.x && y === g.gate.y)
      && !g.keys.some((key) => key.x === x && key.y === y)) {
    g.deadEnds += 1;
    say(world, 'A dead end. Chalk it (right-click) so the hedge cannot fool you twice.', 2.6);
  }
  revealAround(world);

  const thorn = g.thorns.get(keyOf(x, y));
  if (thorn && !thorn.snagged) {
    thorn.snagged = true;
    g.time += RULES.thornPenalty;
    sounds.thorn();
    burst(g, x, y, '#d96a92', 10);
    say(world, `Thorns snag your cloak: +${RULES.thornPenalty}s, and slow going through.`, 2.6);
  }
  for (const key of g.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      g.keysHeld += 1;
      g.keeper.checkpoint = { x, y };
      sounds.key();
      burst(g, x, y, '#f2c14e', 26);
      if (g.keysHeld >= g.level.keys) {
        g.gateOpen = true;
        sounds.gateOpen();
        say(world, 'The last key turns somewhere far away — the Moon Gate is OPEN. Run for the gold arch!', 4.5);
      } else {
        say(world, `Brass key ${g.keysHeld} of ${g.level.keys}. The gate still sleeps.`, 3.2);
      }
    }
  }
  for (const jar of g.jars) {
    if (!jar.taken && jar.x === x && jar.y === y) {
      jar.taken = true;
      g.revealUntil = world.now + RULES.jarSeconds;
      g.keeper.stamina = RULES.staminaMax;
      sounds.jar();
      burst(g, x, y, '#ffe9a8', 30);
      revealAround(world);
      say(world, 'A firefly jar! Your lantern flares wide and your legs feel new.', 3.2);
    }
  }
  if (x === g.gate.x && y === g.gate.y) {
    if (g.gateOpen) finishLevel(world);
    else {
      sounds.gateLocked();
      say(world, `The Moon Gate is locked — ${g.level.keys - g.keysHeld} brass key(s) still hide in the hedge.`, 3.4);
    }
  }
}

function updateWisps(world, dt) {
  const g = world.garden;
  for (const wisp of g.wisps) {
    if (wisp.to) {
      wisp.progress += dt / g.level.wispStep;
      if (wisp.progress >= 1) {
        wisp.cell = { ...wisp.to };
        wisp.from = { ...wisp.cell };
        wisp.to = null;
        wisp.progress = 0;
      }
    } else {
      wisp.timer -= dt;
      if (wisp.timer <= 0) {
        wisp.timer = g.level.wispStep * 0.24;
        const step = wispStep(world, wisp);
        if (step) { wisp.from = { ...wisp.cell }; wisp.to = step; wisp.progress = 0; }
      }
    }
    const kp = keeperPosition(g);
    const wp = wispPosition(wisp);
    // A sprinting keeper slips straight through a wisp — stamina is the tool
    // that changes the route when a corridor is blocked head-on.
    const slippingPast = g.sprinting && g.keeper.stamina > 1 && g.keeper.to;
    if (Math.hypot(kp.x - wp.x, kp.y - wp.y) < 0.36
        && !slippingPast
        && world.now > g.keeper.invulnerableUntil && !g.finished) {
      catchKeeper(world, wisp);
    }
  }
}

// A wisp that can smell your lantern hunts along the corridors; one that
// cannot drifts, so breaking its line of scent is a real escape.
function wispStep(world, wisp) {
  const g = world.garden;
  const target = g.keeper.to ?? g.keeper.cell;
  const scent = Math.abs(target.x - wisp.cell.x) + Math.abs(target.y - wisp.cell.y);
  if (scent <= g.level.smell) {
    const path = findPath(g.maze, wisp.cell.x, wisp.cell.y, target.x, target.y);
    if (path && path.length) return path[0];
  }
  const options = openDirs(g.maze, wisp.cell.x, wisp.cell.y);
  if (!options.length) return null;
  const dir = options[Math.floor(g.rng.next() * options.length)];
  return { x: wisp.cell.x + dir.dx, y: wisp.cell.y + dir.dy };
}

function catchKeeper(world, wisp) {
  const g = world.garden;
  g.caught += 1;
  g.time += RULES.caughtPenalty;
  // The wisp snuffs the lantern and is spent; you stay where you stand,
  // relighting it, while the clock keeps the penalty.
  g.keeper.invulnerableUntil = world.now + RULES.invulnerableSeconds;
  wisp.cell = { ...g.gate };
  wisp.from = { ...g.gate };
  wisp.to = null;
  wisp.timer = RULES.wispBanishSeconds;
  sounds.caught();
  burst(g, g.keeper.cell.x, g.keeper.cell.y, '#b388ff', 30);
  revealAround(world);
  say(world, `A gloom wisp snuffs your lantern: +${RULES.caughtPenalty}s while you relight it. Sprint to slip past the next one.`, 3.6);
}

function finishLevel(world) {
  const g = world.garden;
  g.finished = true;
  const stars = starsFor(g.level, g.time, g.moves);
  g.lastResult = {
    level: g.level, time: g.time, moves: g.moves, stars,
    deadEnds: g.deadEnds, caught: g.caught, hintsUsed: g.hintsUsed,
    explored: exploredPercent(world),
  };
  world.totalStars += stars;
  world.campaignTime += g.time;
  world.campaignMoves += g.moves;
  world.unlocked = Math.min(LEVELS.length, Math.max(world.unlocked, world.levelIndex + 2));
  world.screen = world.levelIndex === LEVELS.length - 1 ? 'win' : 'clear';
  sounds.clear();
  burst(g, g.gate.x, g.gate.y, '#ffd76a', 60);
}

export function burst(garden, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = garden.rng.range(0, Math.PI * 2);
    const speed = garden.rng.range(0.4, 1.8);
    garden.particles.push({
      x: x + 0.5, y: y + 0.5, vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.5, life: garden.rng.range(0.5, 1.2),
      color, size: garden.rng.range(0.03, 0.09),
    });
  }
}
