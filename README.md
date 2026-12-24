# emberfall-vale
[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/liwenbinandliyaotin-wq/emberfall-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/liwenbinandliyaotin-wq/emberfall-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Emberfall Vale — The Lantern Road.** An open-world journey across a living
vale: the great Beacon has gone dark, and you — the Lantern-Bearer — must
carry the Ember Core from Lantern Quay to the lighthouse, on foot or on
horseback, before the wolves claim the road.

All art is drawn in code on a canvas (harbour town, pine forest, lake and
Stonebridge, desert ruins, snow shrine, lighthouse); all sound is synthesized
with WebAudio (plucked-lute arpeggio, hooves, sword, chimes). No build step,
no network, no external assets — open `game/index.html` via any static server
(`node serve.ts`, then http://localhost:8080).

## The world

- **One continuous vale** (4800×3600) with seven named landmarks: Lantern
  Quay harbour town, Pinewood Hollow, Mirror Lake & Stonebridge, Suncup
  Meadow, the Sunken Court desert ruins, Frostpeak Shrine, and the Beacon of
  Emberfall lighthouse — joined by the Lantern Road, lit by road lanterns.
- **A five-quest story chain** across the whole map: Mayor Mira sends you for
  the Ember Core, the keeper Wren hands it over, the Sunken Court brazier
  wakes its fire, Sister Alba blesses it in the snows, and you light the
  Beacon. NPC dialogue, a golden route dashed across the world and both maps,
  and a pulsing objective star keep you oriented.
- **Travel your way** — walk, sprint on stamina, click-to-travel, or ride
  Bramble the horse (gallop included) and cross the vale in minutes. Lakes
  and the sea block you; Stonebridge and the harbour dock carry you over.
- **Living systems** — a seven-minute day/night cycle with dusk lantern-glow
  and fireflies, snow on the peak, desert dust, wolf packs that hunt and
  bite, a sword to drive them off, a healing shrine sanctuary, and 12 hidden
  Lantern Shards scattered from shore to summit.
- **Maps** — a live minimap (terrain, landmarks, route, shards, your heading)
  and a full-screen map of Emberfall Vale with quest, shard and exploration
  progress.

## Controls

- **WASD / arrows** walk · **SHIFT** sprint (stamina) or gallop
- **E** talk, use, mount & dismount Bramble · **SPACE** sword
- **Mouse click** travel to a point
- **M** full map · **P / Esc** pause · **N** sound · **R** journey again

## Layout

- `game/` — the static game (`index.html` + ES modules in `game/src/`:
  `world.js` pure simulation and quest logic, `render.js` canvas painting,
  HUD and maps, `audio.js` synthesized sound, `shots.js` screenshot poses,
  `main.js` input and phases)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`
- `tests/game.test.mjs` — `node --test tests/game.test.mjs` covers world
  generation, collision, the quest chain, riding, wolves, shards and routing
- `shots.json` — the deterministic screenshot poses (`?shot=start|play|end`)
