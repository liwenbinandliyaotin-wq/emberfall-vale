// Deterministic screenshot poses (?shot=start|play|end&seed=1): each stages the
// real game state — same rules, same renderer — at a moment that shows the vale.
import { createState, step } from './world.js';
import { SCREEN_END, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function collectFirst(state, n) {
  let taken = 0;
  for (const s of state.world.shards) {
    if (taken >= n) break;
    s.taken = true; taken++;
  }
  state.shards = taken;
}

/** Stage `name` and return { state, screen } ready to paint. */
export function stageShot(name, seed = 1) {
  const state = createState(seed);
  if (name === 'play') {
    // Mid-journey: Ember Core in hand, riding Bramble east across Stonebridge
    // at dusk, golden route running to the Sunken Court, wolves on the far shore.
    state.quest = 2;
    state.time = 186;
    state.dayT = 0.50; // golden dusk, lanterns lit
    state.player.x = 2380; state.player.y = 1792;
    state.player.angle = -0.06;
    state.player.mounted = true;
    state.player.moving = true;
    state.player.walkPhase = 2.2;
    state.player.hp = 84; state.player.stamina = 72;
    state.horse.x = state.player.x; state.horse.y = state.player.y; state.horse.angle = -0.06;
    collectFirst(state, 5);
    state.toast = '★ Cross Mirror Lake — the Sunken Court waits east';
    state.toastT = 4;
    for (let i = 0; i < 30; i++) step(state, 1 / 60, { dx: 1, dy: 0 });
    state.toastT = 4;
    return { state, screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // The Beacon lit: night over the lighthouse, journey complete.
    state.quest = 5;
    state.brazierLit = true;
    state.beaconLit = true;
    state.finished = true;
    state.time = 612; state.finishTime = 612;
    state.dayT = 0.56;
    state.player.x = 4280; state.player.y = 700;
    state.player.angle = -Math.PI / 2;
    state.horse.x = 4370; state.horse.y = 730; state.horse.angle = -2.4;
    state.kills = 4;
    collectFirst(state, 9);
    for (let i = 0; i < 90; i++) {
      state.explored.add(`${i % 12},${Math.floor(i / 12) % 9}`);
    }
    return { state, screen: SCREEN_END };
  }
  // start: title over Lantern Quay at golden morning, horse waiting.
  state.time = 24;
  state.dayT = 0.30;
  state.player.x = 760; state.player.y = 3040; state.player.angle = -0.5;
  state.horse.x = 850; state.horse.y = 3075; state.horse.angle = -0.4;
  return { state, screen: SCREEN_TITLE };
}
