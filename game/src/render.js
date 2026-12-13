// render.js — painting the night garden: hedge walls with leaf speckle, stone
// paths that warm where your lantern has been, a chalk-and-trail memory of
// where you walked, the gold Moon Gate, and the right-hand panel whose map
// fills in cell by cell as you explore.

import { VIEW, MAZE_BOX, PANEL, PALETTE as P, FONT, RULES, LEVELS, formatTime } from './config.js';
import { keyOf, cellAt } from './maze.js';
import { keeperPosition, wispPosition, exploredPercent } from './world.js';
import { cellHash } from './random.js';
import { isMuted } from './audio.js';

export function mazeGeometry(garden) {
  const cell = Math.min(MAZE_BOX.w / garden.maze.cols, MAZE_BOX.h / garden.maze.rows);
  const w = cell * garden.maze.cols;
  const h = cell * garden.maze.rows;
  return { cell, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

export function cellAtPixel(garden, px, py) {
  const geo = mazeGeometry(garden);
  const x = Math.floor((px - geo.x) / geo.cell);
  const y = Math.floor((py - geo.y) / geo.cell);
  if (x < 0 || y < 0 || x >= garden.maze.cols || y >= garden.maze.rows) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawWorld(ctx, world) {
  world.buttons = [];
  drawBackdrop(ctx, world);
  if (!world.garden) return;
  drawTopBar(ctx, world);
  drawMaze(ctx, world);
  drawPanel(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  if (world.screen === 'pause') drawPause(ctx, world);
  if (world.screen === 'clear' || world.screen === 'win') drawClear(ctx, world);
  if (world.message && world.now < world.messageUntil && world.screen === 'play') {
    drawToast(ctx, world);
  }
}

function drawBackdrop(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0a1424');
  grad.addColorStop(0.55, '#070d16');
  grad.addColorStop(1, '#05090f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let i = 0; i < 90; i++) {
    const x = cellHash(i, 7) * VIEW.width;
    const y = cellHash(i, 13) * 120;
    ctx.globalAlpha = 0.25 + cellHash(i, 21) * 0.6;
    ctx.fillStyle = '#dbe7ff';
    ctx.beginPath();
    ctx.arc(x, y, cellHash(i, 3) * 1.4 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The moon, top-right, watching the clock.
  const mx = 1218, my = 44;
  const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 64);
  glow.addColorStop(0, 'rgba(255,233,168,0.5)');
  glow.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(mx - 64, my - 64, 128, 128);
  ctx.fillStyle = P.moon;
  ctx.beginPath(); ctx.arc(mx, my, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0a1424';
  ctx.beginPath(); ctx.arc(mx + 9, my - 5, 17, 0, Math.PI * 2); ctx.fill();
  if (world.garden) {
    for (const fly of world.garden.fireflies) {
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(fly.phase));
      ctx.globalAlpha = twinkle * 0.8;
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(fly.x * VIEW.width, 90 + fly.y * (VIEW.height - 110), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawTopBar(ctx, world) {
  const g = world.garden;
  text(ctx, 'LANTERN OF THE HOLLOW HEDGE', 24, 30, FONT.heading, P.moon);
  text(ctx, `Garden ${world.levelIndex + 1} of ${LEVELS.length} · ${g.level.name} · ${g.level.blurb}`,
    24, 60, FONT.body, P.dim);
  // The run, timed and counted, where no one can miss it.
  const stats = [
    ['TIME', formatTime(g.time)],
    ['MOVES', String(g.moves)],
    ['KEYS', `${g.keysHeld} / ${g.level.keys}`],
    ['MAP', `${exploredPercent(world)}%`],
  ];
  let x = 700;
  for (const [label, value] of stats) {
    text(ctx, label, x, 22, FONT.tiny, P.faint, 'center');
    text(ctx, value, x, 52, FONT.stat, label === 'TIME' ? P.moon : P.ink, 'center');
    x += 104;
  }
}

function drawMaze(ctx, world) {
  const g = world.garden;
  const geo = mazeGeometry(g);
  const { cell } = geo;
  ctx.save();
  roundRect(ctx, geo.x - 14, geo.y - 14, geo.w + 28, geo.h + 28, 16);
  ctx.fillStyle = '#0b1524';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(geo.x, geo.y, geo.w, geo.h);
  ctx.clip();

  // Stone paths: warm where explored, cold blue where the lantern has not been.
  for (let y = 0; y < g.maze.rows; y++) {
    for (let x = 0; x < g.maze.cols; x++) {
      const seen = g.explored.has(keyOf(x, y));
      const checker = (x + y) % 2 === 0;
      // Unexplored ground stays readable moonlit blue (never a flat black
      // void): the maze silhouette, fireflies and pale stones show through,
      // while explored paths glow warm parchment by contrast.
      ctx.fillStyle = seen ? (checker ? '#f0dfae' : '#dcc691') : (checker ? '#3a4f78' : '#31466c');
      ctx.fillRect(geo.x + x * cell, geo.y + y * cell, cell + 0.5, cell + 0.5);
      const px = geo.x + (x + 0.22 + cellHash(x, y, 6) * 0.56) * cell;
      const py = geo.y + (y + 0.22 + cellHash(x, y, 7) * 0.56) * cell;
      if (seen && cellHash(x, y, 5) > 0.8) {
        // Pebbles and tiny garden flowers on the lit paths.
        ctx.fillStyle = cellHash(x, y, 8) > 0.72 ? '#e88ca0' : 'rgba(120,96,52,0.32)';
        ctx.beginPath();
        ctx.arc(px, py, cell * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(px - cell * 0.02, py - cell * 0.02, cell * 0.028, 0, Math.PI * 2);
        ctx.fill();
      } else if (!seen && cellHash(x, y, 5) > 0.78) {
        // Fireflies drifting over the unexplored hedge.
        const tw = 0.45 + 0.4 * Math.sin(world.now * 2.2 + x * 1.7 + y * 2.3);
        ctx.fillStyle = `rgba(255,233,168,${tw.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.3, cell * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Your own trail, so a wrong turn is visible as a wrong turn.
  for (const key of g.trail) {
    const [x, y] = key.split(',').map(Number);
    const tx = geo.x + (x + 0.5) * cell;
    const ty = geo.y + (y + 0.5) * cell;
    ctx.fillStyle = 'rgba(255,190,80,0.28)';
    ctx.beginPath();
    ctx.arc(tx, ty, cell * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(183,121,31,0.85)';
    ctx.beginPath();
    ctx.arc(tx, ty, cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  drawThorns(ctx, world, geo);
  drawHint(ctx, world, geo);
  drawChalk(ctx, world, geo);
  drawHedges(ctx, world, geo);
  // The gate and the keys glint through the dark: the way out is always marked.
  drawGate(ctx, world, geo);
  drawPickups(ctx, world, geo);
  drawWisps(ctx, world, geo);
  drawKeeper(ctx, world, geo);
  drawParticles(ctx, world, geo);

  // Lantern light over everything, and night at the edges.
  const kp = keeperPosition(g);
  const lx = geo.x + (kp.x + 0.5) * cell;
  const ly = geo.y + (kp.y + 0.5) * cell;
  const light = ctx.createRadialGradient(lx, ly, cell * 0.4, lx, ly, cell * 5.2);
  light.addColorStop(0, 'rgba(255,214,120,0.2)');
  light.addColorStop(0.55, 'rgba(255,190,90,0.08)');
  light.addColorStop(1, 'rgba(4,8,18,0.10)');
  ctx.fillStyle = light;
  ctx.fillRect(geo.x, geo.y, geo.w, geo.h);
  ctx.restore();
}

function drawHedges(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  const segments = [];
  for (let y = 0; y < g.maze.rows; y++) {
    for (let x = 0; x < g.maze.cols; x++) {
      const c = cellAt(g.maze, x, y);
      const seen = g.explored.has(keyOf(x, y));
      if (c.walls.n) segments.push({ x1: x, y1: y, x2: x + 1, y2: y, seen, seed: x * 31 + y });
      if (c.walls.w) segments.push({ x1: x, y1: y, x2: x, y2: y + 1, seen, seed: x * 17 + y * 41 });
      if (y === g.maze.rows - 1 && c.walls.s) segments.push({ x1: x, y1: y + 1, x2: x + 1, y2: y + 1, seen, seed: x * 13 + 7 });
      if (x === g.maze.cols - 1 && c.walls.e) segments.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1, seen, seed: y * 19 + 3 });
    }
  }
  const pass = (width, lit, far) => {
    ctx.lineCap = 'round';
    for (const s of segments) {
      ctx.strokeStyle = s.seen ? lit : far;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(geo.x + s.x1 * cell, geo.y + s.y1 * cell);
      ctx.lineTo(geo.x + s.x2 * cell, geo.y + s.y2 * cell);
      ctx.stroke();
    }
  };
  // Far hedges are moonlit teal, clearly darker than lit hedge but never
  // invisible: the whole maze reads even before you explore it.
  pass(cell * 0.44, P.hedgeDark, '#16283f');
  pass(cell * 0.34, '#256b45', '#1f3d5c');
  pass(cell * 0.2, '#37a05f', '#2c587e');
  pass(cell * 0.09, '#57c47e', '#3d74a3');
  // Leaf speckle along the hedges — lush flowers where lit, pale moonlit
  // leaves where not.
  for (const s of segments) {
    for (let i = 0; i < 3; i++) {
      if (!s.seen && i > 0) continue;
      const t = 0.18 + cellHash(s.seed, i, 11) * 0.64;
      const off = (cellHash(s.seed, i, 12) - 0.5) * cell * 0.22;
      const horiz = s.y1 === s.y2;
      const px = geo.x + (s.x1 + (s.x2 - s.x1) * t) * cell + (horiz ? 0 : off);
      const py = geo.y + (s.y1 + (s.y2 - s.y1) * t) * cell + (horiz ? off : 0);
      const bloom = cellHash(s.seed, i, 13);
      ctx.fillStyle = !s.seen ? '#7fb2d9'
        : bloom > 0.86 ? '#ffb3c6' : bloom > 0.74 ? '#ffe9a8' : '#6fd68f';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.5, cell * (s.seen ? 0.07 : 0.05)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGate(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  const cx = geo.x + (g.gate.x + 0.5) * cell;
  const cy = geo.y + (g.gate.y + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(world.now * 3);
  // A moonbeam beacon so the way out is findable from anywhere in the maze.
  const beam = ctx.createLinearGradient(cx, geo.y, cx, cy);
  beam.addColorStop(0, 'rgba(255,233,168,0)');
  beam.addColorStop(1, g.gateOpen ? 'rgba(255,215,106,0.5)' : 'rgba(255,215,106,0.28)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - cell * 0.3, geo.y, cell * 0.6, Math.max(0, cy - geo.y));
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * (g.gateOpen ? 2.8 : 2.1));
  glow.addColorStop(0, g.gateOpen ? 'rgba(255,215,106,0.9)' : 'rgba(255,215,106,0.62)');
  glow.addColorStop(1, 'rgba(255,215,106,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.8, cy - cell * 2.8, cell * 5.6, cell * 5.6);
  // Pulsing ring marking the goal cell.
  ctx.strokeStyle = `rgba(255,215,106,${(0.55 + 0.35 * pulse).toFixed(2)})`;
  ctx.lineWidth = Math.max(2.5, cell * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, cell * (0.52 + 0.07 * Math.sin(world.now * 3)), 0, Math.PI * 2);
  ctx.stroke();
  // The arch itself: two posts, a lintel, and the moon carved over it.
  ctx.strokeStyle = g.gateOpen ? '#ffe9a8' : '#f2c14e';
  ctx.lineWidth = Math.max(4, cell * 0.17);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy + cell * 0.42);
  ctx.lineTo(cx - cell * 0.34, cy - cell * 0.12);
  ctx.quadraticCurveTo(cx, cy - cell * 0.58, cx + cell * 0.34, cy - cell * 0.12);
  ctx.lineTo(cx + cell * 0.34, cy + cell * 0.42);
  ctx.stroke();
  ctx.fillStyle = g.gateOpen ? '#fff3c4' : '#8a6d2f';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.05, cell * 0.17 * pulse + cell * 0.05, 0, Math.PI * 2);
  ctx.fill();
  if (!g.gateOpen) {
    // A padlock, so "locked, find keys" reads at a glance.
    ctx.fillStyle = P.brassDark;
    roundRect(ctx, cx - cell * 0.14, cy + cell * 0.08, cell * 0.28, cell * 0.24, 3);
    ctx.fill();
    ctx.strokeStyle = P.brass;
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy + cell * 0.08, cell * 0.1, Math.PI, 0);
    ctx.stroke();
  }
  // Label pill, clamped inside the maze so it never clips at the edge,
  // stating the goal and exactly what unlocks it.
  const label = g.gateOpen ? '★ EXIT OPEN ★'
    : `★ MOON GATE · ${g.keysHeld}/${g.level.keys} keys`;
  const labelFont = `800 ${Math.max(11, cell * 0.38)}px "Segoe UI", sans-serif`;
  ctx.font = labelFont;
  const labelW = ctx.measureText(label).width + 20;
  const labelX = Math.max(geo.x + labelW / 2 + 4,
    Math.min(cx, geo.x + geo.w - labelW / 2 - 4));
  const labelY = Math.min(cy + cell * 0.85, geo.y + geo.h - 14);
  roundRect(ctx, labelX - labelW / 2, labelY - 12, labelW, 24, 12);
  ctx.fillStyle = g.gateOpen ? 'rgba(20,80,45,0.94)' : 'rgba(58,42,8,0.94)';
  ctx.fill();
  ctx.strokeStyle = P.gateGlow;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, label, labelX, labelY + 1, labelFont,
    g.gateOpen ? '#b8ffd2' : '#ffe9a8', 'center');
}

function drawPickups(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  for (const key of g.keys) {
    if (key.taken) continue;
    const cx = geo.x + (key.x + 0.5) * cell;
    const cy = geo.y + (key.y + 0.5) * cell + Math.sin(world.now * 2.4 + key.x) * cell * 0.05;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 1.05);
    glow.addColorStop(0, 'rgba(242,193,78,0.75)');
    glow.addColorStop(1, 'rgba(242,193,78,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell * 1.05, cy - cell * 1.05, cell * 2.1, cell * 2.1);
    // Dark disc + gold ring so the key pops on lit and dark ground alike.
    ctx.fillStyle = 'rgba(58,42,8,0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = Math.max(2.5, cell * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.4 + 0.04 * Math.sin(world.now * 3.4 + key.x)), 0, Math.PI * 2);
    ctx.stroke();
    drawKeyIcon(ctx, cx, cy, cell * 0.92, -0.35);
    // Sparkles orbiting the key.
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < 3; i++) {
      const a = world.now * 2.6 + i * 2.1 + key.x;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * cell * 0.58, cy + Math.sin(a) * cell * 0.58,
        Math.max(1.6, cell * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const jar of g.jars) {
    if (jar.taken) continue;
    const cx = geo.x + (jar.x + 0.5) * cell;
    const cy = geo.y + (jar.y + 0.5) * cell;
    ctx.strokeStyle = 'rgba(220,240,255,0.85)';
    ctx.lineWidth = Math.max(1.6, cell * 0.05);
    roundRect(ctx, cx - cell * 0.2, cy - cell * 0.26, cell * 0.4, cell * 0.52, cell * 0.1);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx + (cellHash(jar.x, i, 31) - 0.5) * cell * 0.24,
        cy + (cellHash(jar.y, i, 32) - 0.5) * cell * 0.34, cell * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Start marker.
  const sx = geo.x + (g.start.x + 0.5) * cell;
  const sy = geo.y + (g.start.y + 0.5) * cell;
  text(ctx, 'START', Math.max(sx, geo.x + cell * 0.8), sy + cell * 0.68,
    `800 ${Math.max(9, cell * 0.3)}px "Segoe UI", sans-serif`, '#6d5a33', 'center');
}

export function drawKeyIcon(ctx, cx, cy, size, angle = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = P.brass;
  ctx.fillStyle = P.brass;
  ctx.lineWidth = size * 0.13;
  ctx.beginPath();
  ctx.arc(-size * 0.28, 0, size * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.06, 0);
  ctx.lineTo(size * 0.44, 0);
  ctx.stroke();
  ctx.fillRect(size * 0.26, 0, size * 0.1, size * 0.24);
  ctx.fillRect(size * 0.42, 0, size * 0.1, size * 0.32);
  ctx.restore();
}

function drawThorns(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  for (const thorn of g.thorns.values()) {
    const x0 = geo.x + thorn.x * cell;
    const y0 = geo.y + thorn.y * cell;
    ctx.fillStyle = 'rgba(122,46,77,0.4)';
    ctx.fillRect(x0 + 2, y0 + 2, cell - 4, cell - 4);
    ctx.strokeStyle = P.thorn;
    ctx.lineWidth = Math.max(1.6, cell * 0.06);
    for (let i = 0; i < 4; i++) {
      const bx = x0 + (0.2 + cellHash(thorn.x, i, 41) * 0.6) * cell;
      const by = y0 + cell * 0.86;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + cell * 0.08, by - cell * 0.4,
        bx + (cellHash(thorn.y, i, 42) - 0.5) * cell * 0.3, by - cell * 0.68);
      ctx.stroke();
      ctx.fillStyle = P.thornTip;
      ctx.beginPath();
      ctx.arc(bx + (cellHash(thorn.y, i, 42) - 0.5) * cell * 0.3, by - cell * 0.68,
        Math.max(1.4, cell * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHint(ctx, world, geo) {
  const g = world.garden;
  if (!g.hintPath.length || world.now > g.hintUntil) return;
  const { cell } = geo;
  const kp = keeperPosition(g);
  ctx.strokeStyle = 'rgba(255,183,54,0.95)';
  ctx.lineWidth = Math.max(3, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([cell * 0.28, cell * 0.2]);
  ctx.lineDashOffset = -world.now * cell * 1.6;
  ctx.beginPath();
  ctx.moveTo(geo.x + (kp.x + 0.5) * cell, geo.y + (kp.y + 0.5) * cell);
  for (const step of g.hintPath) {
    ctx.lineTo(geo.x + (step.x + 0.5) * cell, geo.y + (step.y + 0.5) * cell);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawChalk(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(2.4, cell * 0.09);
  ctx.lineCap = 'round';
  for (const key of g.chalk) {
    const [x, y] = key.split(',').map(Number);
    const cx = geo.x + (x + 0.5) * cell;
    const cy = geo.y + (y + 0.5) * cell;
    const r = cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
}

function drawKeeper(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  const kp = keeperPosition(g);
  const cx = geo.x + (kp.x + 0.5) * cell;
  const cy = geo.y + (kp.y + 0.5) * cell;
  const bob = g.keeper.to ? Math.abs(Math.sin(g.keeper.walkPhase)) * cell * 0.06 : 0;
  const blink = world.now < g.keeper.invulnerableUntil
    && Math.floor(world.now * 9) % 2 === 0;
  // Pulsing locator ring: the player must be findable at a glance.
  ctx.strokeStyle = `rgba(255,233,168,${(0.65 + 0.3 * Math.sin(world.now * 4)).toFixed(2)})`;
  ctx.lineWidth = Math.max(2.5, cell * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, cell * (0.56 + 0.05 * Math.sin(world.now * 4)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Draw the keeper a third larger than a cell so the hero reads clearly.
  ctx.translate(cx, cy);
  ctx.scale(1.32, 1.32);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.36, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak, head, pointed hat.
  ctx.fillStyle = P.cloak;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, cy + cell * 0.38 - bob);
  ctx.quadraticCurveTo(cx - cell * 0.34, cy - cell * 0.12 - bob, cx, cy - cell * 0.2 - bob);
  ctx.quadraticCurveTo(cx + cell * 0.34, cy - cell * 0.12 - bob, cx + cell * 0.3, cy + cell * 0.38 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6e1f12';
  ctx.lineWidth = Math.max(2, cell * 0.055);
  ctx.stroke();
  // Cream scarf so the red cloak separates from the warm path.
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.2, cy - cell * 0.08 - bob);
  ctx.quadraticCurveTo(cx, cy + cell * 0.04 - bob, cx + cell * 0.2, cy - cell * 0.08 - bob);
  ctx.stroke();
  ctx.fillStyle = '#f2c99b';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.24 - bob, cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.hat;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, cy - cell * 0.34 - bob);
  ctx.quadraticCurveTo(cx + cell * 0.05, cy - cell * 0.86 - bob, cx + cell * 0.34, cy - cell * 0.72 - bob);
  ctx.quadraticCurveTo(cx + cell * 0.22, cy - cell * 0.5 - bob, cx + cell * 0.3, cy - cell * 0.34 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(cx - cell * 0.34, cy - cell * 0.4 - bob, cell * 0.68, cell * 0.09);
  // Eyes toward the facing direction.
  const look = { east: [0.07, 0], west: [-0.07, 0], north: [0, -0.04], south: [0, 0.05] }[g.keeper.facing];
  ctx.fillStyle = '#20242e';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + (side * 0.07 + look[0]) * cell, cy + (-0.24 + look[1]) * cell - bob,
      Math.max(1.3, cell * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern, held out front, swinging as you walk.
  const swing = Math.sin(g.keeper.walkPhase) * cell * 0.05;
  const lx = cx + cell * 0.38;
  const ly = cy + cell * 0.08 - bob + swing;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,226,150,0.9)');
  glow.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - cell * 0.85, ly - cell * 0.85, cell * 1.7, cell * 1.7);
  ctx.strokeStyle = '#5d4a1e';
  ctx.lineWidth = Math.max(1.6, cell * 0.05);
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.15, cell * 0.22, cell * 0.3, 3);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // YOU pill with a pointer, clamped so it never clips at the maze edge.
  const youFont = `800 ${Math.max(11, cell * 0.36)}px "Segoe UI", sans-serif`;
  ctx.font = youFont;
  const youW = ctx.measureText('▼ YOU').width + 18;
  const youX = Math.max(geo.x + youW / 2 + 4, Math.min(cx, geo.x + geo.w - youW / 2 - 4));
  const youY = Math.max(geo.y + 14, cy - cell * 1.05);
  roundRect(ctx, youX - youW / 2, youY - 12, youW, 24, 12);
  ctx.fillStyle = 'rgba(122,32,32,0.94)';
  ctx.fill();
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, '▼ YOU', youX, youY + 1, youFont, '#fff7dd', 'center');
}

function drawWisps(ctx, world, geo) {
  const g = world.garden;
  const { cell } = geo;
  for (const wisp of g.wisps) {
    const wp = wispPosition(wisp);
    const cx = geo.x + (wp.x + 0.5) * cell;
    const cy = geo.y + (wp.y + 0.5) * cell + Math.sin(world.now * 3 + wisp.phase) * cell * 0.06;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 1.25);
    glow.addColorStop(0, 'rgba(179,136,255,0.8)');
    glow.addColorStop(1, 'rgba(179,136,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell * 1.25, cy - cell * 1.25, cell * 2.5, cell * 2.5);
    ctx.strokeStyle = 'rgba(200,170,255,0.8)';
    ctx.lineWidth = Math.max(2, cell * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = P.wisp;
    ctx.beginPath();
    ctx.arc(cx, cy - cell * 0.1, cell * 0.36, Math.PI, 0);
    for (let i = 0; i <= 4; i++) {
      const fx = cx + cell * 0.36 - (i / 4) * cell * 0.72;
      const fy = cy + cell * 0.4 + Math.sin(world.now * 7 + wisp.phase + i * 1.7) * cell * 0.07;
      ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.fill();
    // Big white eyes, angry brows, open mouth: danger reads instantly.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + side * cell * 0.14, cy - cell * 0.13, cell * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a1650';
      ctx.beginPath();
      ctx.arc(cx + side * cell * 0.14, cy - cell * 0.12, cell * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a1650';
      ctx.lineWidth = Math.max(2, cell * 0.05);
      ctx.beginPath();
      ctx.moveTo(cx + side * cell * 0.24, cy - cell * 0.3);
      ctx.lineTo(cx + side * cell * 0.05, cy - cell * 0.23);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a1650';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.12, cell * 0.09, cell * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `WISP +${RULES.caughtPenalty}s`, cx, cy - cell * 0.68,
      `800 ${Math.max(9, cell * 0.3)}px "Segoe UI", sans-serif`, '#e3d4ff', 'center');
  }
}

function drawParticles(ctx, world, geo) {
  const g = world.garden;
  for (const p of g.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 1.6);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(geo.x + p.x * geo.cell, geo.y + p.y * geo.cell,
      Math.max(1.5, p.size * geo.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- the right-hand panel: map, legend, stats, buttons, controls ----

function drawPanel(ctx, world) {
  const g = world.garden;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const px = PANEL.x + 20;
  const pw = PANEL.w - 40;
  let y = PANEL.y + 26;
  text(ctx, 'MAP — fills as you explore', px, y, FONT.body, P.moon);
  text(ctx, `${exploredPercent(world)}%`, PANEL.x + PANEL.w - 20, y, FONT.stat, P.ink, 'right');
  y += 16;
  y = drawMinimap(ctx, world, px, y, pw) + 14;
  y = drawLegend(ctx, world, px, y, pw) + 10;
  y = drawObjective(ctx, world, px, y, pw) + 12;
  y = drawStamina(ctx, world, px, y, pw) + 14;
  y = drawButtons(ctx, world, px, y, pw) + 14;
  drawControls(ctx, px, y, pw);
}

function drawMinimap(ctx, world, x, y, w) {
  const g = world.garden;
  const cell = Math.min(w / g.maze.cols, 146 / g.maze.rows);
  const mw = cell * g.maze.cols;
  const mh = cell * g.maze.rows;
  const ox = x + (w - mw) / 2;
  roundRect(ctx, ox - 6, y - 6, mw + 12, mh + 12, 10);
  ctx.fillStyle = P.mapBg;
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.stroke();
  for (let cy = 0; cy < g.maze.rows; cy++) {
    for (let cx = 0; cx < g.maze.cols; cx++) {
      // Unexplored cells are faint blue, explored warm parchment: the map
      // visibly fills in, and its full extent is always legible.
      ctx.fillStyle = g.explored.has(keyOf(cx, cy)) ? P.mapPath : '#2c4066';
      ctx.fillRect(ox + cx * cell, y + cy * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = P.mapWall;
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.lineCap = 'round';
  for (let cy = 0; cy < g.maze.rows; cy++) {
    for (let cx = 0; cx < g.maze.cols; cx++) {
      if (!g.explored.has(keyOf(cx, cy))) continue;
      const c = cellAt(g.maze, cx, cy);
      ctx.beginPath();
      if (c.walls.n) { ctx.moveTo(ox + cx * cell, y + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, y + cy * cell); }
      if (c.walls.w) { ctx.moveTo(ox + cx * cell, y + cy * cell); ctx.lineTo(ox + cx * cell, y + (cy + 1) * cell); }
      if (cy === g.maze.rows - 1 && c.walls.s) { ctx.moveTo(ox + cx * cell, y + (cy + 1) * cell); ctx.lineTo(ox + (cx + 1) * cell, y + (cy + 1) * cell); }
      if (cx === g.maze.cols - 1 && c.walls.e) { ctx.moveTo(ox + (cx + 1) * cell, y + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, y + (cy + 1) * cell); }
      ctx.stroke();
    }
  }
  // Chalk, keys you have seen, the gate (always marked), and you.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  for (const key of g.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    const mx = ox + (cx + 0.5) * cell, my = y + (cy + 0.5) * cell, r = cell * 0.3;
    ctx.beginPath();
    ctx.moveTo(mx - r, my - r); ctx.lineTo(mx + r, my + r);
    ctx.moveTo(mx + r, my - r); ctx.lineTo(mx - r, my + r);
    ctx.stroke();
  }
  for (const key of g.keys) {
    if (key.taken || !g.explored.has(keyOf(key.x, key.y))) continue;
    drawKeyIcon(ctx, ox + (key.x + 0.5) * cell, y + (key.y + 0.5) * cell, Math.max(9, cell * 0.9), -0.6);
  }
  const gx = ox + (g.gate.x + 0.5) * cell;
  const gy = y + (g.gate.y + 0.5) * cell;
  ctx.fillStyle = g.gateOpen ? '#7be0a3' : P.gateGlow;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? Math.max(6, cell * 0.55) : Math.max(2.6, cell * 0.24);
    const sx = gx + Math.cos(angle) * radius;
    const sy = gy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
  const kp = keeperPosition(g);
  const mx = ox + (kp.x + 0.5) * cell;
  const my = y + (kp.y + 0.5) * cell;
  ctx.strokeStyle = `rgba(255,120,120,${(0.6 + 0.4 * Math.sin(world.now * 4)).toFixed(2)})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(mx, my, Math.max(8, cell * 0.62), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(mx, my, Math.max(5.5, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  return y + mh + 6;
}

function drawLegend(ctx, world, x, y, w) {
  const g = world.garden;
  const items = [
    ['gate', g.gateOpen ? 'Moon Gate OPEN' : 'Moon Gate locked'],
    ['key', `Brass keys ${g.keysHeld}/${g.level.keys}`],
    ['wisp', g.level.wisps ? `Wisps ×${g.level.wisps} (+${RULES.caughtPenalty}s)` : 'No wisps here'],
    ['thorn', `Thorns slow (+${RULES.thornPenalty}s)`],
  ];
  items.forEach(([kind, label], i) => {
    const ix = x + (i % 2) * (w / 2);
    const iy = y + Math.floor(i / 2) * 26;
    if (kind === 'gate') {
      ctx.strokeStyle = P.gateGlow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ix + 4, iy + 9); ctx.lineTo(ix + 4, iy - 2);
      ctx.quadraticCurveTo(ix + 13, iy - 13, ix + 22, iy - 2);
      ctx.lineTo(ix + 22, iy + 9);
      ctx.stroke();
    } else if (kind === 'key') {
      drawKeyIcon(ctx, ix + 13, iy, 24, -0.6);
    } else if (kind === 'wisp') {
      ctx.fillStyle = P.wisp;
      ctx.beginPath();
      ctx.arc(ix + 13, iy - 2, 9, Math.PI, 0);
      ctx.lineTo(ix + 22, iy + 9); ctx.lineTo(ix + 4, iy + 9);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = P.thornTip;
      ctx.lineWidth = 2.4;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(ix + 6 + s * 7, iy + 9);
        ctx.lineTo(ix + 9 + s * 7, iy - 9);
        ctx.stroke();
      }
    }
    text(ctx, label, ix + 30, iy, FONT.small, P.dim);
  });
  return y + 52;
}

function drawObjective(ctx, world, x, y, w) {
  const g = world.garden;
  roundRect(ctx, x, y, w, 58, 10);
  ctx.fillStyle = g.gateOpen ? 'rgba(123,224,163,0.14)' : 'rgba(242,193,78,0.12)';
  ctx.fill();
  ctx.strokeStyle = g.gateOpen ? P.good : P.brassDark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const headline = g.gateOpen
    ? 'Moon Gate OPEN — run for the gold arch!'
    : `Find ${g.level.keys - g.keysHeld} more key${g.level.keys - g.keysHeld > 1 ? 's' : ''} — unlock the Moon Gate`;
  ctx.font = FONT.body;
  const headlineFont = ctx.measureText(headline).width > w - 28 ? FONT.small : FONT.body;
  text(ctx, headline, x + 14, y + 19, headlineFont, g.gateOpen ? P.good : P.moon);
  text(ctx, `Par ${formatTime(g.level.parTime)} · ${g.level.parMoves} moves · dead ends ${g.deadEnds} · caught ${g.caught}×`,
    x + 14, y + 41, FONT.small, P.dim);
  return y + 58;
}

function drawStamina(ctx, world, x, y, w) {
  const g = world.garden;
  text(ctx, 'SPRINT (Shift)', x, y + 8, FONT.tiny, P.faint);
  roundRect(ctx, x + 104, y, w - 104, 16, 8);
  ctx.fillStyle = '#1a2947';
  ctx.fill();
  const frac = g.keeper.stamina / RULES.staminaMax;
  roundRect(ctx, x + 104, y, Math.max(10, (w - 104) * frac), 16, 8);
  ctx.fillStyle = frac > 0.3 ? P.good : P.warn;
  ctx.fill();
  return y + 16;
}

export function drawButton(ctx, world, id, x, y, w, h, label, active = false) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = active ? '#7a5410' : '#16263f';
  ctx.fill();
  ctx.strokeStyle = active ? P.brass : P.panelEdge;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, FONT.body, active ? '#fff3c4' : P.ink, 'center');
  world.buttons.push({ id, x, y, w, h });
}

function drawButtons(ctx, world, x, y, w) {
  const g = world.garden;
  const bw = (w - 12) / 2;
  drawButton(ctx, world, 'hint', x, y, bw, 38, `Hint  H  (+${RULES.hintPenalty}s)`);
  drawButton(ctx, world, 'chalk', x + bw + 12, y, bw, 38,
    `Chalk ${g.chalk.size}/${RULES.chalkMax}`, g.chalkMode);
  drawButton(ctx, world, 'pause', x, y + 48, bw, 38,
    world.screen === 'pause' ? 'Resume  P' : 'Pause  P');
  drawButton(ctx, world, 'restart', x + bw + 12, y + 48, bw, 38, 'Restart  R');
  drawButton(ctx, world, 'sound', x, y + 96, bw, 38, isMuted() ? 'Sound off  M' : 'Sound on  M');
  drawButton(ctx, world, 'menu', x + bw + 12, y + 96, bw, 38, 'Gardens  Esc');
  return y + 134;
}

function drawControls(ctx, x, y, w) {
  const lines = [
    'WASD / arrows — walk      Shift — sprint',
    'Click a corridor — walk there',
    'Right-click / C — chalk a dead end',
    'H — lantern hint (+5s)    P — pause',
  ];
  lines.forEach((line, i) => text(ctx, line, x, y + i * 19, FONT.small, P.faint));
  return y + lines.length * 19;
}

function drawToast(ctx, world) {
  const label = world.message;
  ctx.font = FONT.body;
  const w = Math.min(800, ctx.measureText(label).width + 44);
  const x = 24 + (832 - w) / 2;
  const y = VIEW.height - 52;
  roundRect(ctx, x, y, w, 40, 12);
  ctx.fillStyle = 'rgba(8,14,26,0.92)';
  ctx.fill();
  ctx.strokeStyle = P.brassDark;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 21, FONT.body, P.moon, 'center');
}

// ---- overlays ----

function overlayShade(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(4,8,16,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, world) {
  // Lighter shade + a framed card: the living maze stays visible behind
  // the title instead of sinking into near-black.
  overlayShade(ctx, 0.42);
  roundRect(ctx, 70, 116, 740, 556, 22);
  ctx.fillStyle = 'rgba(9,17,32,0.82)';
  ctx.fill();
  ctx.strokeStyle = P.brassDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cx = 440;
  text(ctx, '★  A  T I M E D  ·  C O U N T E D  ·  M A P P E D  M A Z E  ★',
    cx, 133, FONT.small, P.brass, 'center');
  text(ctx, 'LANTERN OF THE', cx, 168, FONT.title, P.moon, 'center');
  text(ctx, 'HOLLOW HEDGE', cx, 218, '700 58px Georgia, "Times New Roman", serif', P.ink, 'center');
  text(ctx, 'Five night gardens. Brass keys in the dead ends. Wisps in the dark.',
    cx, 262, FONT.body, P.dim, 'center');
  text(ctx, 'Reach the Moon Gate — timed, counted, and mapped as you go.',
    cx, 288, FONT.body, P.dim, 'center');
  const cards = [
    ['✦  EXPLORE', 'Your lantern fills the map'],
    ['◆  UNLOCK', 'Keys hide in far dead ends'],
    ['★  ESCAPE', 'Reach the Moon Gate — wisps +8s'],
  ];
  cards.forEach(([head, body], i) => {
    const x = cx - 330 + i * 228;
    roundRect(ctx, x, 322, 212, 86, 14);
    ctx.fillStyle = 'rgba(16,30,54,0.96)';
    ctx.fill();
    ctx.strokeStyle = P.brassDark;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, head, x + 106, 350, FONT.body, P.brass, 'center');
    ctx.font = FONT.small;
    const bodyFont = ctx.measureText(body).width > 196
      ? '600 12px "Segoe UI", sans-serif' : FONT.small;
    text(ctx, body, x + 106, 380, bodyFont, P.ink, 'center');
  });
  drawButton(ctx, world, 'start', cx - 150, 440, 300, 58, 'Enter Garden 1  ↵');
  text(ctx, 'or pick a garden:', cx, 528, FONT.small, P.faint, 'center');
  LEVELS.forEach((level, i) => {
    const x = cx - 330 + i * 136;
    const short = ['Rosewood', 'Fern', 'Orchard', 'Briar', 'Moonfall'][i];
    drawButton(ctx, world, `level-${i}`, x, 548, 124, 52,
      `${i + 1}. ${short}`, i < world.unlocked);
  });
  text(ctx, 'WASD / arrows walk · click a corridor to walk there · right-click chalks a dead end · Shift sprints',
    cx, 640, FONT.small, P.dim, 'center');
}

function drawPause(ctx, world) {
  overlayShade(ctx);
  text(ctx, 'PAUSED', 440, 320, FONT.title, P.moon, 'center');
  text(ctx, 'The hedge holds its breath. The clock is stopped.',
    440, 366, FONT.body, P.dim, 'center');
  drawButton(ctx, world, 'pause', 290, 404, 300, 54, 'Resume  P');
}

function drawClear(ctx, world) {
  const g = world.garden;
  const result = g.lastResult;
  if (!result) return;
  overlayShade(ctx, 0.48);
  const cx = 440;
  // Framed results card so every stat reads cleanly over the maze.
  roundRect(ctx, 120, 122, 640, 512, 22);
  ctx.fillStyle = 'rgba(9,17,32,0.9)';
  ctx.fill();
  ctx.strokeStyle = P.brassDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  const won = world.screen === 'win';
  text(ctx, won ? 'THE MOON IS DOWN — YOU WIN' : `${result.level.name.toUpperCase()} CLEARED`,
    cx, 176, FONT.title, P.moon, 'center');
  for (let i = 0; i < 3; i++) {
    const sx = cx - 76 + i * 76;
    ctx.fillStyle = i < result.stars ? P.brass : '#33445f';
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const angle = -Math.PI / 2 + (p * Math.PI) / 5;
      const radius = p % 2 === 0 ? 30 : 13;
      const px = sx + Math.cos(angle) * radius;
      const py = 238 + Math.sin(angle) * radius;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const rows = [
    ['Time', `${formatTime(result.time)}  (par ${formatTime(result.level.parTime)})`],
    ['Moves', `${result.moves}  (par ${result.level.parMoves})`],
    ['Map explored', `${result.explored}%`],
    ['Dead ends found', String(result.deadEnds)],
    ['Caught by wisps', `${result.caught}×`],
    ['Hints used', String(result.hintsUsed)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 306 + i * 36;
    if (i % 2 === 0) {
      roundRect(ctx, cx - 210, y - 16, 420, 32, 8);
      ctx.fillStyle = 'rgba(255,233,168,0.07)';
      ctx.fill();
    }
    text(ctx, label, cx - 190, y, FONT.body, P.dim);
    text(ctx, value, cx + 190, y, FONT.body, P.ink, 'right');
  });
  if (won) {
    text(ctx, `Campaign: ${formatTime(world.campaignTime)} · ${world.campaignMoves} moves · ${world.totalStars} stars`,
      cx, 540, FONT.body, P.brass, 'center');
    drawButton(ctx, world, 'menu', cx - 150, 572, 300, 54, 'Back to the gardens');
  } else {
    drawButton(ctx, world, 'next', cx - 310, 548, 300, 56,
      `Next: ${LEVELS[world.levelIndex + 1].name}  ↵`);
    drawButton(ctx, world, 'replay', cx + 10, 548, 300, 56, 'Replay for 3 stars  R');
  }
}
