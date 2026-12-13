[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/Kkajasd/maze-game-20261212/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/Kkajasd/maze-game-20261212/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

# Lantern of the Hollow Hedge

A complete, original maze game built for the
[make.fun bounty "Make the best maze game"](https://make.fun/c/best-maze-game-20261212-1200)
($100, 50 paid places, free entry).

Five moonlit night gardens of hedge maze, each grown fresh from a seed —
the whole maze readable in blue moonlight, explored paths glowing warm
parchment, a moonbeam marking the Moon Gate, and fireflies over the dark.
You are the
lantern-keeper: brass keys hide in the far dead ends, the gold **Moon Gate**
stays padlocked until you hold them all, and **gloom wisps** hunt the
corridors by scent. Your lantern fills in the **map** as you explore, every
run is **timed and counted** (time, moves, dead ends, catches), and wrong
turns cost real seconds — thorn beds snag your cloak, a labelled gloom wisp
snuffs your
lantern for +8 seconds, and even a hint adds 5 seconds to the clock.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with
`node serve.ts` and open http://localhost:8080). No build step, no network
requests — every asset is a file under `game/`, and the sound is synthesized
with WebAudio.

- **WASD / arrow keys** — walk the corridors
- **Click a corridor** — walk there along the shortest route
- **Right-click / C** — chalk-mark a dead end (14 marks, click again to rub out)
- **Shift** — sprint (stamina bar in the panel); a sprinting keeper slips
  straight through a wisp blocking the corridor
- **H** — lantern-flare hint: lights the way, costs +5s
- **P** — pause · **R** — restart garden · **M** — sound · **Esc** — gardens

## The five gardens

| Garden | Maze | Keys | Wisps | Par |
|---|---|---|---|---|
| 1. Rosewood Gate | 15×11 | 1 | 0 | 0:50 · 95 moves |
| 2. Fern Hollow | 19×13 | 2 | 1 | 1:45 · 230 moves |
| 3. The Sunken Orchard | 23×15 | 2 | 2 | 1:55 · 250 moves |
| 4. Briar Cathedral | 27×17 | 3 | 3 | 2:35 · 340 moves |
| 5. Moonfall Court | 31×19 | 3 | 4 | 3:55 · 520 moves |

Mazes are recursive-backtracker with braiding, so there are loops to dodge a
wisp through; keys are placed in far, spread-out dead ends so every garden
forces a real detour. Firefly jars flare your lantern wide and refill
sprint stamina. Clear a garden for up to 3 stars against its par.

## What's inside

- `game/` — the static game (canvas, no libraries): `src/config.js` (gardens,
  palette, costs), `src/maze.js` (generation + routes), `src/world.js` (the
  run: keeper, wisps, clock), `src/render.js` (hedge, map, panel),
  `src/input.js` (keyboard + mouse), `src/audio.js` (synthesized sound),
  `src/shots.js` (screenshot scenes), `src/main.js` (boot + loop)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game (cover: garden 3 mid-run)
- `shots.mjs` / `shots.json` — how the screenshots were captured
- `serve.ts` — local static server for `game/`

MIT licensed. All names, art and sound are original to this entry.
