// Boot, input and the game loop for Emberfall Vale.
// ?seed=N fixes the vale's growth; ?shot=start|play|end stages a screenshot pose.
import { createState, interact, step, swingSword } from './world.js';
import { createRenderer, SCREEN_END, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { initAudio, isMuted, musicTick, sfx, toggleMute } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261224;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

if (shot) {
  const scene = stageShot(shot, seed);
  let painted = 0;
  const paint = () => {
    renderer.draw(scene.state, { screen: scene.screen, mapOpen: false, snap: painted === 0 });
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  runGame();
}

function runGame() {
  let state = createState(seed);
  let screen = SCREEN_TITLE;
  let mapOpen = false;
  const keys = new Set();
  let stepSoundT = 0;

  const announce = (text) => { status.textContent = text; };
  announce('Emberfall Vale. Press Enter to begin the journey.');

  function startJourney() {
    initAudio();
    screen = SCREEN_PLAY;
    announce('The journey begins in Lantern Quay. Speak with Mayor Mira.');
  }
  function restart() {
    state = createState(seed);
    screen = SCREEN_PLAY;
    mapOpen = false;
    announce('A new journey begins in Lantern Quay.');
  }
  function advanceDialogue() {
    const d = state.dialogue;
    if (!d) return false;
    sfx.talk();
    if (d.index < d.lines.length - 1) d.index += 1;
    else {
      state.dialogue = null;
      if (state.finished && screen !== SCREEN_END) {
        screen = SCREEN_END;
        sfx.beacon();
        announce('The Beacon of Emberfall burns again. Journey complete.');
      }
    }
    return true;
  }
  function doInteract() {
    if (advanceDialogue()) return;
    const result = interact(state);
    if (result === 'quest') {
      sfx.quest();
      announce(state.dialogue ? `${state.dialogue.name}: ${state.dialogue.lines[0]}` : 'Quest updated.');
    } else if (result === 'npc') { sfx.talk(); announce(state.dialogue.lines[0]); }
    else if (result === 'mount') { sfx.mount(); announce('Riding Bramble. Shift to gallop, E to dismount.'); }
    else if (result === 'dismount') announce('On foot again.');
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) { keys.add(key); return; }
    keys.add(key);
    initAudio();
    if (screen === SCREEN_TITLE) {
      if (key === 'enter' || key === ' ') startJourney();
      return;
    }
    if (key === 'p' || key === 'escape') {
      if (mapOpen) mapOpen = false;
      else screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      return;
    }
    if (screen === SCREEN_PAUSED) return;
    if (key === 'm') { mapOpen = !mapOpen; return; }
    if (key === 'n') { announce(toggleMute() ? 'Sound off.' : 'Sound on.'); return; }
    if (key === 'r' && (screen === SCREEN_END || state.finished)) { restart(); return; }
    if (screen === SCREEN_END) {
      if (key === 'e') { screen = SCREEN_PLAY; announce('Free to wander Emberfall Vale.'); }
      return;
    }
    if (key === 'e' || key === 'enter') doInteract();
    if (key === ' ') {
      const hits = swingSword(state);
      sfx.swing();
      if (hits > 0) sfx.hit();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  // Revision: never let wolves maul a traveller whose tab is in the background.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  });

  canvas.addEventListener('pointerdown', (event) => {
    initAudio();
    if (screen === SCREEN_TITLE) { startJourney(); return; }
    if (screen !== SCREEN_PLAY) return;
    if (advanceDialogue()) return;
    if (mapOpen) { mapOpen = false; return; }
    // Click-to-travel: convert the click to world coordinates around the player.
    const { W, H } = renderer.size;
    const p = state.player;
    state.clickTarget = {
      x: p.x + (event.clientX - W / 2),
      y: p.y + (event.clientY - H / 2),
    };
  });

  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY && !mapOpen) {
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
        const dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
        const input = state.dialogue
          ? { dx: 0, dy: 0 }
          : { dx, dy, sprint: keys.has('shift') };
        const events = step(state, STEP, input);
        for (const e of events) {
          if (e === 'shard') sfx.shard();
          if (e === 'hurt') sfx.hurt();
          if (e === 'respawn') announce(state.toast);
        }
      }
      if (state.player.moving) {
        stepSoundT -= dt;
        if (stepSoundT <= 0) {
          stepSoundT = state.player.mounted ? 0.34 : 0.42;
          if (state.player.mounted) sfx.hoof(); else sfx.step();
        }
      }
      musicTick(dt, true);
    } else if (screen === SCREEN_TITLE) {
      state.time += dt; // title world breathes (water, lanterns, pulse)
    }
    renderer.draw(state, { screen, mapOpen, muted: isMuted() });
  }
  requestAnimationFrame(frame);
}
