// config.js — every tunable of Lantern of the Hollow Hedge in one place:
// the five gardens, the night-garden palette, and the run's costs and speeds.

export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 24, y: 96, w: 832, h: 600 };
export const PANEL = { x: 880, y: 96, w: 376, h: 600 };

// Each garden is bigger, darker and less forgiving than the last: more brass
// keys between you and the Moon Gate, more gloom wisps hunting the corridors,
// more thorn beds that snag your cloak, and a tighter par for three stars.
export const LEVELS = [
  { name: 'Rosewood Gate',       cols: 15, rows: 11, keys: 1, wisps: 0, thorns: 4,
    jars: 2, braid: 0.42, parTime: 50,  parMoves: 95,  wispStep: 0.66, smell: 4,
    blurb: 'One key, no wisps. Learn the hedge.' },
  { name: 'Fern Hollow',         cols: 19, rows: 13, keys: 2, wisps: 1, thorns: 8,
    jars: 2, braid: 0.38, parTime: 105, parMoves: 230,  wispStep: 0.62, smell: 5,
    blurb: 'A gloom wisp drifts the fern paths.' },
  { name: 'The Sunken Orchard',  cols: 23, rows: 15, keys: 2, wisps: 2, thorns: 12,
    jars: 3, braid: 0.34, parTime: 115, parMoves: 250, wispStep: 0.58, smell: 5,
    blurb: 'Two wisps, and the orchard floods with dark.' },
  { name: 'Briar Cathedral',     cols: 27, rows: 17, keys: 3, wisps: 3, thorns: 18,
    jars: 3, braid: 0.30, parTime: 155, parMoves: 340, wispStep: 0.54, smell: 6,
    blurb: 'Three keys under the briar arches.' },
  { name: 'Moonfall Court',      cols: 31, rows: 19, keys: 3, wisps: 4, thorns: 24,
    jars: 4, braid: 0.26, parTime: 235, parMoves: 520, wispStep: 0.50, smell: 6,
    blurb: 'The last court. The moon is almost down.' },
];

export const RULES = {
  walkSpeed: 6.2,          // cells per second
  sprintSpeed: 8.8,
  staminaMax: 100,
  staminaDrain: 34,        // per second while sprinting
  staminaRegen: 22,
  thornSlow: 0.45,         // speed multiplier inside a thorn bed
  thornPenalty: 1.5,       // seconds added the first time a thorn bed snags you
  caughtPenalty: 8,        // seconds added when a wisp catches you
  hintPenalty: 5,          // seconds added for one lantern-flare hint
  hintSteps: 14,           // corridor cells the hint lights up
  hintSeconds: 3.2,
  chalkMax: 14,            // chalk marks you may leave on the paths
  lanternRadius: 2.0,      // cells your lantern reveals onto the map
  jarReveal: 3.6,          // reveal radius for a few seconds after a firefly jar
  jarSeconds: 6,
  invulnerableSeconds: 3,
  wispBanishSeconds: 5,    // a wisp that catches you is spent and drifts, dormant
};

export const PALETTE = {
  night: '#070d16', panel: '#0d1626', panelEdge: '#233453',
  ink: '#eef3ff', dim: '#9db1d6', faint: '#63779e',
  hedgeLit: '#2e7d4f', hedgeMid: '#1f5c3a', hedgeDark: '#123c28',
  hedgeFar: '#16283d', hedgeFarEdge: '#1d3550',
  pathLit: '#e8d9ae', pathMid: '#cdbb8a', pathFar: '#26334d',
  trail: '#b7791f', chalk: '#ffffff',
  brass: '#f2c14e', brassDark: '#a9761c',
  moon: '#ffe9a8', gateGlow: '#ffd76a',
  wisp: '#b388ff', wispCore: '#e6d7ff',
  thorn: '#7a2e4d', thornTip: '#d96a92',
  keeper: '#f4f0e2', cloak: '#c9452c', hat: '#2c4a7c',
  good: '#7be0a3', warn: '#ffb454', bad: '#ff7a7a',
  mapBg: '#0a1220', mapPath: '#d9c48d', mapWall: '#1d3550',
};

export const FONT = {
  title: '700 44px Georgia, "Times New Roman", serif',
  heading: '700 25px Georgia, "Times New Roman", serif',
  big: '800 34px "Segoe UI", system-ui, sans-serif',
  stat: '800 27px "Segoe UI", system-ui, sans-serif',
  body: '600 16px "Segoe UI", system-ui, sans-serif',
  small: '600 13.5px "Segoe UI", system-ui, sans-serif',
  tiny: '700 11.5px "Segoe UI", system-ui, sans-serif',
};

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function starsFor(level, time, moves) {
  let stars = 1;
  if (time <= level.parTime * 1.45 && moves <= level.parMoves * 1.6) stars = 2;
  if (time <= level.parTime && moves <= level.parMoves) stars = 3;
  return stars;
}
