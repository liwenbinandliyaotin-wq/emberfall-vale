// Emberfall Vale — pure world logic. No DOM, no canvas: the same module drives
// the browser game and the node --test suite, so rules are verified headlessly.

export const WORLD = { width: 4800, height: 3600 };
export const SPEEDS = { walk: 235, sprint: 365, horse: 545, horseGallop: 660, wolf: 205 };

/** Deterministic PRNG (mulberry32) so a seed always grows the same vale. */
export function createRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LANDMARKS = [
  { id: 'quay', name: 'Lantern Quay', sub: 'Harbour Town', x: 720, y: 2980, icon: '⚓' },
  { id: 'pinewood', name: 'Pinewood Hollow', sub: 'The Keeper’s Grove', x: 660, y: 1520, icon: '♣' },
  { id: 'lake', name: 'Mirror Lake', sub: 'Stonebridge Crossing', x: 2350, y: 1800, icon: '≈' },
  { id: 'court', name: 'Sunken Court', sub: 'Desert Ruins', x: 3980, y: 2480, icon: '♜' },
  { id: 'shrine', name: 'Frostpeak Shrine', sub: 'Snow Sanctuary', x: 2420, y: 520, icon: '✦' },
  { id: 'beacon', name: 'Beacon of Emberfall', sub: 'The Great Lighthouse', x: 4280, y: 560, icon: '☀' },
  { id: 'meadow', name: 'Suncup Meadow', sub: 'Southern Grasslands', x: 1650, y: 2920, icon: '❀' },
];

/** The Lantern Road: one polyline a traveller can follow across the whole vale. */
export const ROAD = [
  [720, 2980], [1180, 2880], [1650, 2920], [1850, 2480], [1700, 2050], [1660, 1800],
  [2350, 1800], [3040, 1800], [3450, 2050], [3800, 2320], [3980, 2480],
];
export const ROAD_NORTH = [
  [3040, 1800], [3350, 1280], [2980, 820], [2420, 520], [3120, 430], [3780, 480], [4280, 560],
];
export const ROAD_WEST = [
  [720, 2980], [560, 2380], [660, 1900], [660, 1520], [1050, 1250], [1660, 1500], [1700, 1800],
];

export const QUESTS = [
  { id: 'mayor', title: 'The Darkening Vale', target: 'quay', x: 760, y: 2920,
    objective: 'Speak with Mayor Mira in Lantern Quay',
    npc: 'Mayor Mira', color: '#e8b34b',
    lines: ['Traveller — the Beacon of Emberfall went dark three nights ago, and the wolves grow bold.',
      'Its lantern-heart was carried to Wren, keeper of Pinewood Hollow, for safekeeping.',
      'Bring the Ember Core back along the Lantern Road. Ride my horse, Bramble — she knows every mile.'] },
  { id: 'core', title: 'The Ember Core', target: 'pinewood', x: 700, y: 1470,
    objective: 'Retrieve the Ember Core from Wren in Pinewood Hollow',
    npc: 'Wren the Keeper', color: '#7fb069',
    lines: ['You came on Bramble, so Mira trusts you. Here — the Ember Core, still warm.',
      'It must wake in stages: first the brazier of the Sunken Court, east across Mirror Lake.',
      'Cross by Stonebridge, and mind the wolves on the far shore.'] },
  { id: 'brazier', title: 'Fire in the Ruins', target: 'court', x: 3980, y: 2430,
    objective: 'Light the great brazier of the Sunken Court',
    npc: 'The Great Brazier', color: '#e07a3f',
    lines: ['The Ember Core drinks the desert wind and blooms into flame.',
      'One fire lit. The core now hums toward the snows — to Frostpeak Shrine, far north.'] },
  { id: 'shrine', title: 'The Snow Blessing', target: 'shrine', x: 2420, y: 560,
    objective: 'Receive the blessing at Frostpeak Shrine',
    npc: 'Sister Alba', color: '#a8c8e8',
    lines: ['Rest, traveller. The shrine mends what the road has worn.',
      'I bless the core with snow-light, so its fire cannot be quenched by sea wind.',
      'Now east, to the Beacon of Emberfall. Light it, and the vale breathes again.'] },
  { id: 'beacon', title: 'Light the Beacon', target: 'beacon', x: 4280, y: 640,
    objective: 'Light the Beacon of Emberfall',
    npc: 'The Beacon', color: '#ffd166',
    lines: ['The Ember Core settles into the great lens — and the Beacon of Emberfall roars alight!',
      'Light spills over snow, lake and harbour. Ships will find Lantern Quay tonight.'] },
];

// --- terrain ---------------------------------------------------------------
const LAKE = { x: 2350, y: 1800, rx: 700, ry: 430 };
const SEA = { x: -260, y: 3300, rx: 760, ry: 620 };
export const BRIDGE = { x1: 1600, x2: 3100, y1: 1752, y2: 1848 };
const RIVER = [[2420, 640], [2560, 980], [2480, 1320], [2400, 1560]]; // shrine stream to the lake

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function distToPolyline(x, y, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, distToSegment(x, y, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  }
  return best;
}
const inEllipse = (x, y, e, grow = 0) =>
  ((x - e.x) / (e.rx + grow)) ** 2 + ((y - e.y) / (e.ry + grow)) ** 2 < 1;

export function isWater(x, y) {
  if (inEllipse(x, y, LAKE) || inEllipse(x, y, SEA)) return true;
  return distToPolyline(x, y, RIVER) < 52;
}
export const onBridge = (x, y) => x >= BRIDGE.x1 && x <= BRIDGE.x2 && y >= BRIDGE.y1 && y <= BRIDGE.y2;
const onDock = (x, y) => x > 300 && x < 560 && y > 3040 && y < 3120;

/** Biome name at a point — drives ground colour, decor and the minimap. */
export function biomeAt(x, y) {
  if (isWater(x, y) && !onBridge(x, y)) return 'water';
  if (onBridge(x, y)) return 'bridge';
  const wobble = Math.sin(x * 0.004) * 90 + Math.cos(y * 0.005) * 70;
  if (y < 860 + wobble) return 'snow';
  if (x > 3380 + wobble && y > 1480) return 'desert';
  if (x < 1280 + wobble && y > 880 && y < 2480) return 'forest';
  if (y > 2460 && x < 3200) return 'meadow';
  if (inEllipse(x, y, LAKE, 190)) return 'shore';
  return 'grass';
}

// Buildings & solid props (rects and circles the player cannot walk through).
export const HOUSES = [
  { x: 560, y: 2820, w: 150, h: 110, roof: '#b5543c', name: 'Inn' },
  { x: 820, y: 2800, w: 170, h: 120, roof: '#8a5a44', name: 'Mayor’s Hall' },
  { x: 540, y: 3050, w: 130, h: 100, roof: '#c97b4a', name: 'Bakery' },
  { x: 880, y: 3060, w: 140, h: 105, roof: '#7a6a9a', name: 'Chandlery' },
  { x: 1080, y: 2900, w: 120, h: 95, roof: '#a85f3d', name: 'Stable' },
];
export const SOLIDS = [
  ...HOUSES.map(h => ({ kind: 'rect', ...h })),
  { kind: 'circle', x: 4280, y: 540, r: 78 },           // lighthouse tower
  { kind: 'circle', x: 3980, y: 2430, r: 46 },          // brazier
  { kind: 'circle', x: 2420, y: 470, r: 60 },           // shrine altar
  ...[[3780, 2280], [4180, 2280], [3780, 2680], [4180, 2680], [3880, 2480], [4080, 2480]]
    .map(([x, y]) => ({ kind: 'circle', x, y, r: 30 })), // ruin pillars
];

export function isWalkable(x, y, world = null) {
  if (x < 40 || y < 40 || x > WORLD.width - 40 || y > WORLD.height - 40) return false;
  if (isWater(x, y) && !onBridge(x, y) && !onDock(x, y)) return false;
  for (const s of SOLIDS) {
    if (s.kind === 'rect' && x > s.x - 14 && x < s.x + s.w + 14 && y > s.y - 10 && y < s.y + s.h + 14) return false;
    if (s.kind === 'circle' && Math.hypot(x - s.x, y - s.y) < s.r + 12) return false;
  }
  if (world) {
    for (const t of world.trees) {
      if (Math.abs(t.x - x) < 30 && Math.abs(t.y - y) < 30 && Math.hypot(t.x - x, t.y - y) < 20) return false;
    }
  }
  return true;
}

// --- generation ------------------------------------------------------------
const SHARD_SPOTS = [
  [1050, 2620], [420, 2050], [900, 1080], [1900, 1180], [2950, 1050], [3600, 700],
  [4550, 1250], [4350, 2050], [3450, 2900], [2500, 3150], [1750, 3300], [3050, 1520],
];
const WOLF_DENS = [
  [1250, 1650], [3250, 1900], [3650, 2650], [2900, 900], [1500, 2700],
  [4200, 1500], [900, 1250], [3350, 3150],
];

export function createWorld(seed = 1) {
  const rng = createRandom(seed * 2654435761);
  const trees = [], rocks = [], flowers = [], lanterns = [];
  for (let i = 0; i < 2600 && trees.length < 620; i++) {
    const x = 60 + rng() * (WORLD.width - 120), y = 60 + rng() * (WORLD.height - 120);
    const b = biomeAt(x, y);
    if (b === 'water' || b === 'bridge' || b === 'desert') continue;
    if (distToPolyline(x, y, ROAD) < 85 || distToPolyline(x, y, ROAD_NORTH) < 85 || distToPolyline(x, y, ROAD_WEST) < 85) continue;
    if (LANDMARKS.some(l => Math.hypot(l.x - x, l.y - y) < 190)) continue;
    const density = b === 'forest' ? 0.95 : b === 'snow' ? 0.4 : b === 'meadow' ? 0.16 : 0.34;
    if (rng() > density) continue;
    trees.push({ x, y, s: 0.75 + rng() * 0.7, kind: b === 'snow' || b === 'forest' ? 'pine' : 'round', tone: rng() });
  }
  for (let i = 0; i < 420; i++) {
    const x = 60 + rng() * (WORLD.width - 120), y = 60 + rng() * (WORLD.height - 120);
    const b = biomeAt(x, y);
    if (b === 'water' || b === 'bridge') continue;
    rocks.push({ x, y, s: 0.5 + rng() * 1.1, tone: rng(), cactus: b === 'desert' && rng() < 0.55 });
  }
  for (let i = 0; i < 900; i++) {
    const x = 60 + rng() * (WORLD.width - 120), y = 60 + rng() * (WORLD.height - 120);
    const b = biomeAt(x, y);
    if (b !== 'meadow' && b !== 'grass' && b !== 'forest') continue;
    flowers.push({ x, y, tone: rng() });
  }
  for (const line of [ROAD, ROAD_NORTH, ROAD_WEST]) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      const steps = Math.floor(Math.hypot(bx - ax, by - ay) / 330);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        lanterns.push({ x: ax + (bx - ax) * t + 46, y: ay + (by - ay) * t - 30 });
      }
    }
  }
  const shards = SHARD_SPOTS.map(([x, y], i) => ({
    id: i, x: x + (rng() - 0.5) * 60, y: y + (rng() - 0.5) * 60, taken: false,
  }));
  const wolves = WOLF_DENS.map(([x, y], i) => ({
    id: i, x, y, homeX: x, homeY: y, hp: 30, angle: rng() * Math.PI * 2,
    wanderT: rng() * 3, biteT: 0, hurtT: 0, dead: false, phase: rng() * 9,
  }));
  const npcs = [
    { name: 'Mayor Mira', x: 760, y: 2965, color: '#e8b34b', quest: 0 },
    { name: 'Wren the Keeper', x: 700, y: 1515, color: '#7fb069', quest: 1 },
    { name: 'Sister Alba', x: 2420, y: 590, color: '#a8c8e8', quest: 3 },
    { name: 'Fisher Tam', x: 470, y: 3080, color: '#5b8e7d', quest: -1,
      lines: ['Beacon’s dark, so I fish by lantern-light. Mind the wolves past Stonebridge, traveller.'] },
    { name: 'Old Sef', x: 3900, y: 2620, color: '#c97b4a', quest: -1,
      lines: ['The Sunken Court was a city once. Its brazier has not burned in a hundred years.'] },
  ];
  return { seed, trees, rocks, flowers, lanterns, shards, wolves, npcs, landmarks: LANDMARKS };
}

// --- game state ------------------------------------------------------------
export function createState(seed = 1) {
  const world = createWorld(seed);
  return {
    world, seed,
    player: { x: 720, y: 3060, angle: -Math.PI / 2, hp: 100, maxHp: 100, stamina: 100,
      mounted: false, swingT: 0, hurtT: 0, walkPhase: 0, moving: false, speedNow: 0 },
    horse: { x: 800, y: 3090, angle: -Math.PI / 2, phase: 0 },
    quest: 0, shards: 0, kills: 0, time: 0, dayT: 0.32, // 0=dawn … 0.5=dusk-ish
    brazierLit: false, beaconLit: false, dialogue: null, toast: '', toastT: 0,
    clickTarget: null, explored: new Set(), finished: false, finishTime: 0, respawn: { x: 720, y: 3060 },
  };
}

export const questTarget = (state) => (state.quest < QUESTS.length ? QUESTS[state.quest] : null);

/** Waypoints for the dashed route: road nodes between player and quest target, simplified. */
export function routePoints(state) {
  const q = questTarget(state);
  if (!q) return [];
  const p = state.player;
  // Walk the Lantern Road graph: nearest node on any road, then along roads to the target's node.
  const nodes = [];
  for (const line of [ROAD, ROAD_NORTH, ROAD_WEST]) for (const [x, y] of line) nodes.push({ x, y });
  const nearest = (x, y) => nodes.reduce((b, n) => (Math.hypot(n.x - x, n.y - y) < Math.hypot(b.x - x, b.y - y) ? n : b), nodes[0]);
  const from = nearest(p.x, p.y), to = nearest(q.x, q.y);
  // Dijkstra over road edges (shared coordinates connect the three roads).
  const key = (n) => `${n.x},${n.y}`;
  const adj = new Map();
  const addEdge = (a, b) => {
    if (!adj.has(key(a))) adj.set(key(a), []);
    adj.get(key(a)).push(b);
  };
  for (const line of [ROAD, ROAD_NORTH, ROAD_WEST]) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = { x: line[i][0], y: line[i][1] }, b = { x: line[i + 1][0], y: line[i + 1][1] };
      addEdge(a, b); addEdge(b, a);
    }
  }
  const dist = new Map([[key(from), 0]]), prev = new Map(), seen = new Set();
  const queue = [from];
  while (queue.length) {
    queue.sort((a, b) => (dist.get(key(a)) ?? 1e9) - (dist.get(key(b)) ?? 1e9));
    const cur = queue.shift();
    if (seen.has(key(cur))) continue;
    seen.add(key(cur));
    if (key(cur) === key(to)) break;
    for (const nb of adj.get(key(cur)) || []) {
      const d = (dist.get(key(cur)) ?? 0) + Math.hypot(nb.x - cur.x, nb.y - cur.y);
      if (d < (dist.get(key(nb)) ?? Infinity)) { dist.set(key(nb), d); prev.set(key(nb), cur); queue.push(nb); }
    }
  }
  const path = [];
  let cur = to;
  while (cur && key(cur) !== key(from)) { path.unshift({ x: cur.x, y: cur.y }); cur = prev.get(key(cur)); }
  return [{ x: p.x, y: p.y }, ...path, { x: q.x, y: q.y }];
}

/** What pressing E would do right now: quest talk, flavour talk, mount, or nothing. */
export function interactTarget(state) {
  const p = state.player, q = questTarget(state);
  if (q && Math.hypot(p.x - q.x, p.y - q.y) < 130) return { kind: 'quest', quest: q };
  for (const npc of state.world.npcs) {
    if (npc.lines && Math.hypot(p.x - npc.x, p.y - npc.y) < 95) return { kind: 'npc', npc };
  }
  if (!p.mounted && Math.hypot(p.x - state.horse.x, p.y - state.horse.y) < 95) return { kind: 'mount' };
  if (p.mounted) return { kind: 'dismount' };
  return null;
}

/** Advance the quest chain (called when its dialogue opens). Returns the dialogue. */
export function advanceQuest(state) {
  const q = questTarget(state);
  if (!q) return null;
  if (q.id === 'brazier') state.brazierLit = true;
  if (q.id === 'shrine') { state.player.hp = state.player.maxHp; state.respawn = { x: 2420, y: 640 }; }
  if (q.id === 'beacon') { state.beaconLit = true; state.finished = true; state.finishTime = state.time; }
  state.quest += 1;
  return { name: q.npc, color: q.color, lines: q.lines, index: 0, quest: true };
}

export function interact(state) {
  const t = interactTarget(state);
  if (!t) return null;
  if (t.kind === 'quest') { state.dialogue = advanceQuest(state); return 'quest'; }
  if (t.kind === 'npc') {
    state.dialogue = { name: t.npc.name, color: t.npc.color, lines: t.npc.lines, index: 0, quest: false };
    return 'npc';
  }
  if (t.kind === 'mount') { state.player.mounted = true; return 'mount'; }
  if (t.kind === 'dismount') {
    state.player.mounted = false;
    state.horse.x = state.player.x + Math.cos(state.player.angle) * 10;
    state.horse.y = state.player.y + Math.sin(state.player.angle) * 10;
    state.horse.angle = state.player.angle;
    state.player.x += Math.cos(state.player.angle + Math.PI / 2) * 46;
    state.player.y += Math.sin(state.player.angle + Math.PI / 2) * 46;
    return 'dismount';
  }
  return null;
}

/** Sword swing: damages wolves in a frontal arc. Returns how many were hit. */
export function swingSword(state) {
  const p = state.player;
  if (p.swingT > 0 || p.mounted) return 0;
  p.swingT = 0.38;
  let hits = 0;
  for (const w of state.world.wolves) {
    if (w.dead) continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d > 105) continue;
    let da = Math.atan2(w.y - p.y, w.x - p.x) - p.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > 1.15) continue;
    w.hp -= 16; w.hurtT = 0.25; hits++;
    w.x += Math.cos(p.angle) * 34; w.y += Math.sin(p.angle) * 34;
    if (w.hp <= 0) { w.dead = true; state.kills++; }
  }
  return hits;
}

export function collectAt(state, x, y) {
  let got = 0;
  for (const s of state.world.shards) {
    if (!s.taken && Math.hypot(s.x - x, s.y - y) < 52) { s.taken = true; state.shards++; got++; }
  }
  return got;
}

/**
 * One simulation step. input: {dx, dy, sprint} with dx/dy in -1..1 (already
 * normalised by the caller when diagonal). Returns event names for sound/UI.
 */
export function step(state, dt, input = {}) {
  const events = [];
  const p = state.player;
  state.time += dt;
  state.dayT = (state.dayT + dt / 420) % 1; // a full day in seven minutes
  if (state.toastT > 0) state.toastT -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  let dx = input.dx || 0, dy = input.dy || 0;
  if (dx === 0 && dy === 0 && state.clickTarget) {
    const tx = state.clickTarget.x - p.x, ty = state.clickTarget.y - p.y;
    const d = Math.hypot(tx, ty);
    if (d < 26) state.clickTarget = null;
    else { dx = tx / d; dy = ty / d; }
  } else if (dx !== 0 || dy !== 0) {
    state.clickTarget = null;
  }
  const len = Math.hypot(dx, dy);
  p.moving = len > 0.01;
  let speed = 0;
  if (p.moving) {
    dx /= len; dy /= len;
    p.angle = Math.atan2(dy, dx);
    if (p.mounted) speed = input.sprint ? SPEEDS.horseGallop : SPEEDS.horse;
    else if (input.sprint && p.stamina > 1) { speed = SPEEDS.sprint; p.stamina = Math.max(0, p.stamina - 26 * dt); }
    else speed = SPEEDS.walk;
    const nx = p.x + dx * speed * dt, ny = p.y + dy * speed * dt;
    if (isWalkable(nx, p.y, state.world)) p.x = nx;
    if (isWalkable(p.x, ny, state.world)) p.y = ny;
    p.walkPhase += dt * (p.mounted ? 11 : speed / 26);
    if (p.mounted) { state.horse.x = p.x; state.horse.y = p.y; state.horse.angle = p.angle; state.horse.phase = p.walkPhase; }
  }
  p.speedNow = p.moving ? speed : 0;
  if (!input.sprint || p.mounted) p.stamina = Math.min(100, p.stamina + 17 * dt);

  if (collectAt(state, p.x, p.y) > 0) {
    events.push('shard');
    state.toast = `Lantern Shard found — ${state.shards} of 12`;
    state.toastT = 2.6;
  }
  // Shrine sanctuary: standing in its light slowly mends you.
  if (Math.hypot(p.x - 2420, p.y - 560) < 200 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 9 * dt);
  }
  state.explored.add(`${Math.floor(p.x / 400)},${Math.floor(p.y / 400)}`);

  // Wolves: wander near their den, chase when the traveller is close, bite on contact.
  for (const w of state.world.wolves) {
    if (w.dead) continue;
    if (w.hurtT > 0) w.hurtT -= dt;
    if (w.biteT > 0) w.biteT -= dt;
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    let vx = 0, vy = 0, sp = 0;
    if (d < 430 && !state.dialogue) {
      vx = (p.x - w.x) / (d || 1); vy = (p.y - w.y) / (d || 1); sp = SPEEDS.wolf;
      if (d < 58 && w.biteT <= 0) {
        w.biteT = 0.9;
        if (!p.mounted) {
          p.hp -= 8; p.hurtT = 0.35; events.push('hurt');
          if (p.hp <= 0) {
            p.hp = p.maxHp; p.x = state.respawn.x; p.y = state.respawn.y; p.mounted = false;
            state.horse.x = p.x + 80; state.horse.y = p.y + 30;
            state.toast = 'You wake at the last sanctuary, lantern still lit.';
            state.toastT = 3.4; events.push('respawn');
          }
        } else events.push('horse-shy');
      }
    } else {
      w.wanderT -= dt;
      if (w.wanderT <= 0) { w.wanderT = 2 + ((w.id * 37 + Math.floor(state.time)) % 3); w.angle += 1.7; }
      const home = Math.hypot(w.homeX - w.x, w.homeY - w.y);
      const a = home > 260 ? Math.atan2(w.homeY - w.y, w.homeX - w.x) : w.angle;
      vx = Math.cos(a); vy = Math.sin(a); sp = 62;
    }
    if (sp > 0 && d > 46) {
      const nx = w.x + vx * sp * dt, ny = w.y + vy * sp * dt;
      if (isWalkable(nx, ny, null)) { w.x = nx; w.y = ny; w.angle = Math.atan2(vy, vx); }
      w.phase += dt * 9;
    }
  }
  return events;
}

/** 0 = deep night … 1 = full day, from the day cycle position. */
export function daylight(dayT) {
  return Math.max(0, Math.min(1, Math.sin(dayT * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.62));
}
