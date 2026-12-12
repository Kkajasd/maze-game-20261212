// maze.js — growing the hedge and reading it back: a recursive-backtracker
// maze with a little braiding (loops, so a wisp can be dodged), breadth-first
// routes for click-to-walk, hints and wisp hunting, and far dead ends where
// the brass keys hide.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east',  dx: 1, dy: 0,  wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1,  wall: 's', opposite: 'n' },
  { name: 'west',  dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export const keyOf = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
export const cellAt = (maze, x, y) => maze.cells[y * maze.cols + x];

export function generateMaze(cols, rows, rng, braid) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const maze = { cols, rows, cells };
  const stack = [cellAt(maze, 0, rows - 1)];
  stack[0].visited = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: inBounds(maze, current.x + dir.dx, current.y + dir.dy)
        ? cellAt(maze, current.x + dir.dx, current.y + dir.dy) : null }))
      .filter(({ next }) => next && !next.visited);
    if (!options.length) { stack.pop(); continue; }
    const { dir, next } = options[Math.floor(rng.next() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Braiding: knock a few dead-end walls through so the garden has loops.
  // A pure tree maze makes every wrong turn a long backtrack and every wisp
  // unavoidable; loops turn both into route choices.
  for (const cell of cells) {
    if (openDirs(maze, cell.x, cell.y).length !== 1 || !rng.chance(braid)) continue;
    const closed = DIRS.filter((dir) => cell.walls[dir.wall]
      && inBounds(maze, cell.x + dir.dx, cell.y + dir.dy));
    if (!closed.length) continue;
    const dir = closed[Math.floor(rng.next() * closed.length)];
    cell.walls[dir.wall] = false;
    cellAt(maze, cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
  }
  return maze;
}

export function openDirs(maze, x, y) {
  const cell = cellAt(maze, x, y);
  return DIRS.filter((dir) => !cell.walls[dir.wall]
    && inBounds(maze, x + dir.dx, y + dir.dy));
}

export function canStep(maze, x, y, dir) {
  return !cellAt(maze, x, y).walls[dir.wall]
    && inBounds(maze, x + dir.dx, y + dir.dy);
}

// Breadth-first distances from one cell to everywhere reachable.
export function distancesFrom(maze, sx, sy) {
  const dist = new Map([[keyOf(sx, sy), 0]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const dir of openDirs(maze, x, y)) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (!dist.has(keyOf(nx, ny))) {
        dist.set(keyOf(nx, ny), dist.get(keyOf(x, y)) + 1);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

// The shortest corridor route between two cells, as a list of cells to enter
// (the start cell itself is not included). Empty when already there.
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const cameFrom = new Map([[keyOf(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    if (x === tx && y === ty) break;
    for (const dir of openDirs(maze, x, y)) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (!cameFrom.has(keyOf(nx, ny))) {
        cameFrom.set(keyOf(nx, ny), { x, y });
        queue.push({ x: nx, y: ny });
      }
    }
  }
  if (!cameFrom.has(keyOf(tx, ty))) return null;
  const path = [];
  let cursor = { x: tx, y: ty };
  while (cursor && !(cursor.x === sx && cursor.y === sy)) {
    path.push(cursor);
    cursor = cameFrom.get(keyOf(cursor.x, cursor.y));
  }
  return path.reverse();
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => openDirs(maze, cell.x, cell.y).length === 1);
}

// Choose hiding places that force a real detour: dead ends far from the start,
// spread apart from each other, never on the gate cell.
export function pickFarCells(maze, start, count, rng, banned = new Set()) {
  const dist = distancesFrom(maze, start.x, start.y);
  const scored = maze.cells
    .filter((cell) => !banned.has(keyOf(cell.x, cell.y)))
    .map((cell) => ({
      cell,
      score: (dist.get(keyOf(cell.x, cell.y)) ?? 0)
        + (openDirs(maze, cell.x, cell.y).length === 1 ? 14 : 0)
        + rng.range(0, 6),
    }))
    .sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const { cell } of scored) {
    if (chosen.length >= count) break;
    if (chosen.every((other) => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) >= 6)) {
      chosen.push(cell);
    }
  }
  for (const { cell } of scored) {
    if (chosen.length >= count) break;
    if (!chosen.includes(cell)) chosen.push(cell);
  }
  return chosen.map(({ x, y }) => ({ x, y }));
}
