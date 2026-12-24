// Headless rules tests for Emberfall Vale: node --test tests/game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARKS, QUESTS, SPEEDS, advanceQuest, biomeAt, collectAt, createState,
  createWorld, interact, isWalkable, isWater, onBridge, questTarget,
  routePoints, step, swingSword,
} from '../game/src/world.js';

test('world generation is deterministic for a seed', () => {
  const a = createWorld(7), b = createWorld(7), c = createWorld(8);
  assert.deepEqual(a.shards.map(s => [s.x, s.y]), b.shards.map(s => [s.x, s.y]));
  assert.deepEqual(a.trees.slice(0, 20).map(t => [t.x, t.y]), b.trees.slice(0, 20).map(t => [t.x, t.y]));
  assert.notDeepEqual(a.shards.map(s => s.x), c.shards.map(s => s.x));
  assert.equal(a.shards.length, 12);
  assert.ok(a.trees.length > 250, `forest of trees, got ${a.trees.length}`);
});

test('the vale has at least six named landmarks across distinct biomes', () => {
  assert.ok(LANDMARKS.length >= 6);
  const biomes = new Set(LANDMARKS.map(l => biomeAt(l.x, l.y)));
  assert.ok(biomes.size >= 4, [...biomes].join(','));
  assert.equal(biomeAt(2420, 300), 'snow');
  assert.equal(biomeAt(4200, 2700), 'desert');
  assert.equal(biomeAt(500, 1500), 'forest');
});

test('lake water blocks walking but Stonebridge crosses it', () => {
  assert.equal(isWater(2350, 1550), true);
  assert.equal(isWalkable(2350, 1550), false);
  assert.equal(onBridge(2350, 1800), true);
  assert.equal(isWalkable(2350, 1800), true);
  assert.equal(isWalkable(1800, 1800), true);
});

test('buildings and the lighthouse are solid', () => {
  assert.equal(isWalkable(900, 2860), false); // Mayor's Hall
  assert.equal(isWalkable(4280, 540), false); // lighthouse tower
  assert.equal(isWalkable(760, 2980), true);  // town plaza
});

test('quest chain advances through all five stages to the lit Beacon', () => {
  const state = createState(1);
  const seen = [];
  while (questTarget(state)) {
    seen.push(questTarget(state).id);
    const dialogue = advanceQuest(state);
    assert.ok(dialogue.lines.length >= 2);
  }
  assert.deepEqual(seen, ['mayor', 'core', 'brazier', 'shrine', 'beacon']);
  assert.equal(state.brazierLit, true);
  assert.equal(state.beaconLit, true);
  assert.equal(state.finished, true);
  assert.equal(QUESTS.length, 5);
});

test('interacting beside Mayor Mira opens her dialogue and advances the quest', () => {
  const state = createState(1);
  state.player.x = 760; state.player.y = 2940;
  assert.equal(interact(state), 'quest');
  assert.equal(state.quest, 1);
  assert.equal(state.dialogue.name, 'Mayor Mira');
});

test('riding Bramble is far faster than walking', () => {
  const walker = createState(1);
  walker.player.x = 1650; walker.player.y = 2920;
  const rider = createState(1);
  rider.player.x = 1650; rider.player.y = 2920; rider.player.mounted = true;
  for (let i = 0; i < 120; i++) {
    step(walker, 1 / 60, { dx: 1, dy: 0 });
    step(rider, 1 / 60, { dx: 1, dy: 0 });
  }
  const walked = walker.player.x - 1650, rode = rider.player.x - 1650;
  assert.ok(rode > walked * 2, `rode ${rode} vs walked ${walked}`);
  assert.ok(SPEEDS.horse > SPEEDS.sprint);
});

test('mount and dismount through interact', () => {
  const state = createState(1);
  state.player.x = state.horse.x + 30; state.player.y = state.horse.y;
  state.quest = 1; // move quest target away from the stable yard
  assert.equal(interact(state), 'mount');
  assert.equal(state.player.mounted, true);
  assert.equal(interact(state), 'dismount');
  assert.equal(state.player.mounted, false);
});

test('wolves chase and bite; the sword drives them off', () => {
  const state = createState(1);
  const wolf = state.world.wolves[0];
  state.player.x = wolf.x + 200; state.player.y = wolf.y;
  const before = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
  for (let i = 0; i < 60; i++) step(state, 1 / 60, {});
  const after = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
  assert.ok(after < before, 'wolf closed the distance');

  state.player.x = wolf.x + 60; state.player.y = wolf.y;
  state.player.angle = Math.PI; // face the wolf
  const hpBefore = wolf.hp;
  assert.equal(swingSword(state), 1);
  assert.ok(wolf.hp < hpBefore);
  state.player.swingT = 0;
  swingSword(state);
  assert.equal(wolf.dead, true);
  assert.equal(state.kills, 1);
});

test('a wolf bite costs health and death respawns at the sanctuary', () => {
  const state = createState(1);
  const wolf = state.world.wolves[0];
  state.player.x = wolf.x + 40; state.player.y = wolf.y;
  state.player.hp = 5;
  step(state, 1 / 60, {});
  assert.equal(state.player.hp, state.player.maxHp); // respawned, healed
  assert.equal(state.player.x, state.respawn.x);
});

test('collecting Lantern Shards counts up once each', () => {
  const state = createState(1);
  const shard = state.world.shards[0];
  assert.equal(collectAt(state, shard.x, shard.y), 1);
  assert.equal(state.shards, 1);
  assert.equal(collectAt(state, shard.x, shard.y), 0);
  assert.equal(state.shards, 1);
});

test('route points lead from the player to the quest target along roads', () => {
  const state = createState(1);
  state.quest = 2; // Sunken Court, from Lantern Quay
  const route = routePoints(state);
  assert.ok(route.length >= 4);
  assert.deepEqual(route[0], { x: state.player.x, y: state.player.y });
  const last = route[route.length - 1];
  assert.equal(last.x, QUESTS[2].x);
  assert.equal(last.y, QUESTS[2].y);
  // the route must cross Stonebridge over Mirror Lake
  assert.ok(route.some(pt => onBridge(pt.x, pt.y)), 'route crosses the bridge');
});

test('sprint drains stamina and standing still restores it', () => {
  const state = createState(1);
  state.player.x = 1650; state.player.y = 2920;
  for (let i = 0; i < 120; i++) step(state, 1 / 60, { dx: 1, dy: 0, sprint: true });
  assert.ok(state.player.stamina < 60, `stamina ${state.player.stamina}`);
  const drained = state.player.stamina;
  for (let i = 0; i < 180; i++) step(state, 1 / 60, {});
  assert.ok(state.player.stamina > drained);
});

test('click-to-travel walks the player toward the clicked point', () => {
  const state = createState(1);
  state.player.x = 1650; state.player.y = 2920;
  state.clickTarget = { x: 2050, y: 2920 };
  for (let i = 0; i < 240; i++) step(state, 1 / 60, {});
  assert.ok(state.player.x > 1950, `reached x=${state.player.x}`);
});
