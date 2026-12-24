// Canvas renderer: the whole vale is painted in code — pre-rendered ground,
// then buildings, trees, travellers and light, then HUD and maps.
import { WORLD, LANDMARKS, ROAD, ROAD_NORTH, ROAD_WEST, HOUSES, BRIDGE, QUESTS,
  biomeAt, createRandom, daylight, interactTarget, questTarget, routePoints } from './world.js';

export const SCREEN_TITLE = 'title', SCREEN_PLAY = 'play', SCREEN_PAUSED = 'paused', SCREEN_END = 'end';

const BIOME_COLORS = {
  water: '#2e6f9e', bridge: '#9a8a76', snow: '#e8eef4', desert: '#e3c07f', forest: '#4a7a4e',
  meadow: '#8fbf6a', shore: '#d9c493', grass: '#6fa85c',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function pill(ctx, x, y, text, opts = {}) {
  ctx.font = opts.font || '600 13px Georgia, serif';
  const w = ctx.measureText(text).width + 20;
  const h = opts.h || 24;
  ctx.fillStyle = opts.bg || 'rgba(24,20,14,0.78)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
  if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = opts.fg || '#f5e9cf';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
  return w;
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, yy); line = word; yy += lineHeight; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 800, ground = null, groundSeed = null;
  const cam = { x: 720, y: 2980 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- pre-rendered ground (terrain, water, roads, bridge) ----
  function buildGround(state) {
    const S = 0.4;
    ground = document.createElement('canvas');
    ground.width = WORLD.width * S; ground.height = WORLD.height * S;
    const g = ground.getContext('2d');
    g.scale(S, S);
    const rng = createRandom(state.seed * 977 + 13);
    const tile = 50;
    for (let y = 0; y < WORLD.height; y += tile) {
      for (let x = 0; x < WORLD.width; x += tile) {
        const b = biomeAt(x + tile / 2, y + tile / 2);
        g.fillStyle = BIOME_COLORS[b];
        g.fillRect(x, y, tile + 1, tile + 1);
      }
    }
    // mottled patches so no biome reads as flat colour
    for (let i = 0; i < 5200; i++) {
      const x = rng() * WORLD.width, y = rng() * WORLD.height;
      const b = biomeAt(x, y);
      if (b === 'water' || b === 'bridge') continue;
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,240,0.07)' : 'rgba(20,40,20,0.08)';
      g.beginPath(); g.ellipse(x, y, 24 + rng() * 70, 14 + rng() * 40, rng() * 3, 0, 7); g.fill();
    }
    // water sparkle + shore foam
    for (let i = 0; i < 900; i++) {
      const x = rng() * WORLD.width, y = rng() * WORLD.height;
      if (biomeAt(x, y) !== 'water') continue;
      g.strokeStyle = 'rgba(200,235,255,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22 + rng() * 30, y); g.stroke();
    }
    // the Lantern Road
    for (const line of [ROAD, ROAD_NORTH, ROAD_WEST]) {
      for (const [width, color] of [[54, 'rgba(120,92,58,0.55)'], [40, '#c9a86f'], [30, '#d8bc82']]) {
        g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round';
        g.beginPath();
        line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    }
    // town plaza + dock
    g.fillStyle = '#b8a583'; g.beginPath(); g.ellipse(760, 2980, 330, 240, 0, 0, 7); g.fill();
    g.fillStyle = '#8a6a48'; g.fillRect(300, 3040, 260, 80);
    g.strokeStyle = 'rgba(60,40,20,0.5)'; g.lineWidth = 3;
    for (let x = 316; x < 560; x += 32) { g.beginPath(); g.moveTo(x, 3040); g.lineTo(x, 3120); g.stroke(); }
    // Stonebridge over Mirror Lake
    g.fillStyle = '#8d8272'; g.fillRect(BRIDGE.x1, BRIDGE.y1 - 14, BRIDGE.x2 - BRIDGE.x1, BRIDGE.y2 - BRIDGE.y1 + 28);
    g.fillStyle = '#a79a84'; g.fillRect(BRIDGE.x1, BRIDGE.y1, BRIDGE.x2 - BRIDGE.x1, BRIDGE.y2 - BRIDGE.y1);
    g.strokeStyle = 'rgba(70,60,45,0.55)'; g.lineWidth = 3;
    for (let x = BRIDGE.x1 + 40; x < BRIDGE.x2; x += 72) { g.beginPath(); g.moveTo(x, BRIDGE.y1); g.lineTo(x, BRIDGE.y2); g.stroke(); }
    g.beginPath(); g.moveTo(BRIDGE.x1, 1800); g.lineTo(BRIDGE.x2, 1800); g.stroke();
    // ruins floor, shrine clearing, lighthouse rock
    g.fillStyle = '#d9b878'; g.beginPath(); g.ellipse(3980, 2480, 330, 280, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(140,105,55,0.6)'; g.lineWidth = 8;
    g.beginPath(); g.ellipse(3980, 2480, 250, 205, 0, 0, 7); g.stroke();
    g.fillStyle = '#f2f6fa'; g.beginPath(); g.ellipse(2420, 540, 300, 220, 0, 0, 7); g.fill();
    g.fillStyle = '#9aa4ae'; g.beginPath(); g.ellipse(4280, 560, 230, 190, 0, 0, 7); g.fill();
    // flowers
    const flowerColors = ['#ffd166', '#f4a7c3', '#ffffff', '#c39bd3'];
    for (const f of state.world.flowers) {
      g.fillStyle = flowerColors[Math.floor(f.tone * 4) % 4];
      g.beginPath(); g.arc(f.x, f.y, 4.5, 0, 7); g.fill();
    }
    groundSeed = state.seed;
  }

  // ---- entity painters ----
  function shadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(15,25,15,0.28)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
  }
  function drawTree(t, time) {
    const sway = Math.sin(time * 0.9 + t.x * 0.01) * 2;
    shadow(t.x, t.y + 6, 26 * t.s, 9 * t.s);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(t.x - 4 * t.s, t.y - 16 * t.s, 8 * t.s, 20 * t.s);
    if (t.kind === 'pine') {
      const greens = ['#2f5d3a', '#386b42', '#417a4b'];
      for (let i = 0; i < 3; i++) {
        const w = (44 - i * 11) * t.s, y = t.y - (18 + i * 24) * t.s;
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.moveTo(t.x - w / 2 + sway * i * 0.4, y);
        ctx.lineTo(t.x + w / 2 + sway * i * 0.4, y);
        ctx.lineTo(t.x + sway * i * 0.5, y - 34 * t.s);
        ctx.closePath(); ctx.fill();
      }
      if (t.y < 900) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(t.x + sway, t.y - 86 * t.s, 7 * t.s, 0, 7); ctx.fill(); }
    } else {
      const tones = ['#4e8a44', '#5c9a4c', '#6cab57'];
      for (const [ox, oy, r] of [[-18, -34, 24], [18, -36, 25], [0, -54, 29]]) {
        ctx.fillStyle = tones[Math.floor(t.tone * 3) % 3];
        ctx.beginPath(); ctx.arc(t.x + ox * t.s + sway, t.y + oy * t.s, r * t.s, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,240,180,0.5)';
      ctx.beginPath(); ctx.arc(t.x - 10 * t.s + sway, t.y - 62 * t.s, 11 * t.s, 0, 7); ctx.fill();
    }
  }
  function drawRock(r) {
    if (r.cactus) {
      shadow(r.x, r.y + 4, 16 * r.s, 6 * r.s);
      ctx.fillStyle = '#4e8a5a';
      ctx.beginPath(); ctx.roundRect(r.x - 7 * r.s, r.y - 52 * r.s, 14 * r.s, 54 * r.s, 7 * r.s); ctx.fill();
      ctx.beginPath(); ctx.roundRect(r.x + 8 * r.s, r.y - 38 * r.s, 9 * r.s, 24 * r.s, 5 * r.s); ctx.fill();
      ctx.beginPath(); ctx.roundRect(r.x - 17 * r.s, r.y - 30 * r.s, 9 * r.s, 20 * r.s, 5 * r.s); ctx.fill();
      ctx.fillStyle = '#f4a7c3'; ctx.beginPath(); ctx.arc(r.x, r.y - 54 * r.s, 5 * r.s, 0, 7); ctx.fill();
      return;
    }
    shadow(r.x, r.y + 4, 20 * r.s, 7 * r.s);
    ctx.fillStyle = r.tone < 0.5 ? '#8d9299' : '#a3a8ad';
    ctx.beginPath();
    ctx.moveTo(r.x - 20 * r.s, r.y); ctx.lineTo(r.x - 10 * r.s, r.y - 20 * r.s);
    ctx.lineTo(r.x + 8 * r.s, r.y - 24 * r.s); ctx.lineTo(r.x + 20 * r.s, r.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(r.x - 10 * r.s, r.y - 20 * r.s); ctx.lineTo(r.x + 8 * r.s, r.y - 24 * r.s); ctx.lineTo(r.x + 2 * r.s, r.y - 6 * r.s); ctx.closePath(); ctx.fill();
  }
  function drawHouse(h, glow) {
    shadow(h.x + h.w / 2, h.y + h.h + 8, h.w * 0.55, 14);
    ctx.fillStyle = '#f0e2c8'; ctx.fillRect(h.x, h.y + 26, h.w, h.h - 26);
    ctx.fillStyle = h.roof;
    ctx.beginPath();
    ctx.moveTo(h.x - 14, h.y + 34); ctx.lineTo(h.x + h.w / 2, h.y - 34); ctx.lineTo(h.x + h.w + 14, h.y + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.moveTo(h.x + h.w / 2, h.y - 34); ctx.lineTo(h.x + h.w + 14, h.y + 34); ctx.lineTo(h.x + h.w / 2, h.y + 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(h.x + h.w / 2 - 15, h.y + h.h - 52, 30, 52);
    for (const wx of [h.x + 22, h.x + h.w - 46]) {
      ctx.fillStyle = glow > 0.25 ? '#ffd98a' : '#7fa8c8';
      ctx.fillRect(wx, h.y + 52, 24, 24);
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3; ctx.strokeRect(wx, h.y + 52, 24, 24);
    }
  }
  function drawPerson(x, y, color, angle, phase, opts = {}) {
    const bob = opts.moving ? Math.abs(Math.sin(phase)) * 3 : 0;
    shadow(x, y + 4, 15, 6);
    ctx.save(); ctx.translate(x, y - bob);
    const flip = Math.cos(angle) < 0 ? -1 : 1;
    ctx.scale(flip, 1);
    // cloak
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-11, 2); ctx.quadraticCurveTo(-13, -24, 0, -30);
    ctx.quadraticCurveTo(13, -24, 11, 2); ctx.quadraticCurveTo(0, 7, -11, 2);
    ctx.fill();
    // belt + satchel
    ctx.fillStyle = '#5a3d24'; ctx.fillRect(-10, -13, 20, 4);
    ctx.fillStyle = '#8a6a48'; ctx.fillRect(-15, -11, 9, 11);
    // head + hood trim
    ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(1, -36, 9.5, 0, 7); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, -39, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = '#3a2a1c'; ctx.beginPath(); ctx.arc(5, -36, 1.7, 0, 7); ctx.fill();
    if (opts.scarf) {
      ctx.fillStyle = opts.scarf;
      ctx.fillRect(-8, -29, 17, 5);
      const flutter = Math.sin(phase * 1.4) * 3;
      ctx.beginPath(); ctx.moveTo(-8, -27); ctx.lineTo(-22, -20 + flutter); ctx.lineTo(-8, -21); ctx.closePath(); ctx.fill();
    }
    if (opts.lantern) {
      ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(9, -16); ctx.lineTo(17, -8); ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.roundRect(12, -8, 11, 14, 3); ctx.fill();
      ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
  function drawHorse(x, y, angle, phase, moving) {
    shadow(x, y + 8, 42, 13);
    ctx.save(); ctx.translate(x, y);
    const flip = Math.cos(angle) < 0 ? -1 : 1;
    ctx.scale(flip, 1);
    const trot = moving ? Math.sin(phase) : 0;
    ctx.strokeStyle = '#7a4f30'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const [lx, ph] of [[-26, 0], [-16, Math.PI], [20, Math.PI], [30, 0]]) {
      const swing = moving ? Math.sin(phase + ph) * 13 : 0;
      ctx.beginPath(); ctx.moveTo(lx, 2); ctx.lineTo(lx + swing, 30 - Math.abs(trot) * 3); ctx.stroke();
    }
    // tail
    ctx.strokeStyle = '#4a2f1c'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-40, -16);
    ctx.quadraticCurveTo(-56, 2 + trot * 4, -50, 26); ctx.stroke();
    // body
    ctx.fillStyle = '#9a6538';
    ctx.beginPath(); ctx.ellipse(0, -12, 44, 21, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.35)';
    ctx.beginPath(); ctx.ellipse(-4, -22, 32, 11, 0, 0, 7); ctx.fill();
    // neck + head
    ctx.fillStyle = '#9a6538';
    ctx.beginPath();
    ctx.moveTo(30, -24); ctx.lineTo(56, -52); ctx.lineTo(70, -44); ctx.lineTo(46, -8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(66, -46, 17, 10, 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a2f1c';
    ctx.beginPath(); ctx.moveTo(50, -56); ctx.lineTo(56, -70); ctx.lineTo(60, -54); ctx.closePath(); ctx.fill();
    // mane
    ctx.strokeStyle = '#4a2f1c'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(38, -30); ctx.quadraticCurveTo(48, -52, 58, -58); ctx.stroke();
    ctx.fillStyle = '#241812'; ctx.beginPath(); ctx.arc(68, -50, 2.6, 0, 7); ctx.fill();
    // saddle blanket
    ctx.fillStyle = '#b5543c'; ctx.beginPath(); ctx.roundRect(-18, -30, 38, 22, 5); ctx.fill();
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(-18, -13, 38, 4);
    ctx.fillStyle = '#6b4a2f'; ctx.beginPath(); ctx.roundRect(-10, -36, 24, 12, 4); ctx.fill();
    ctx.restore();
  }
  function drawWolf(w, time) {
    shadow(w.x, w.y + 5, 30, 10);
    ctx.save(); ctx.translate(w.x, w.y);
    const flip = Math.cos(w.angle) < 0 ? -1 : 1;
    ctx.scale(flip, 1);
    const run = Math.sin(w.phase);
    ctx.strokeStyle = '#565d66'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const [lx, ph] of [[-20, 0], [-11, Math.PI], [15, Math.PI], [23, 0]]) {
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + Math.sin(w.phase + ph) * 10, 22); ctx.stroke();
    }
    ctx.strokeStyle = '#454b53'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-30, -12); ctx.quadraticCurveTo(-46, -4 + run * 3, -42, 12); ctx.stroke();
    ctx.fillStyle = w.hurtT > 0 ? '#c86a6a' : '#6b727c';
    ctx.beginPath(); ctx.ellipse(0, -10, 34, 16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d848e';
    ctx.beginPath(); ctx.ellipse(36, -20, 16, 11, 0.25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(46, -16); ctx.lineTo(62, -10); ctx.lineTo(45, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#454b53';
    ctx.beginPath(); ctx.moveTo(26, -30); ctx.lineTo(30, -42); ctx.lineTo(36, -29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(42, -22, 2.6, 0, 7); ctx.fill();
    ctx.restore();
    if (w.hp < 30) {
      ctx.fillStyle = 'rgba(20,16,12,0.7)'; ctx.fillRect(w.x - 22, w.y - 58, 44, 6);
      ctx.fillStyle = '#e05a4e'; ctx.fillRect(w.x - 21, w.y - 57, 42 * Math.max(0, w.hp / 30), 4);
    }
  }
  function drawLandmarkStructures(state, glow, time) {
    // Sunken Court pillars + brazier
    for (const [x, y, hgt] of [[3780, 2280, 120], [4180, 2280, 86], [3780, 2680, 96], [4180, 2680, 132], [3880, 2480, 64], [4080, 2480, 64]]) {
      shadow(x, y + 6, 34, 10);
      ctx.fillStyle = '#d8c49a'; ctx.fillRect(x - 17, y - hgt, 34, hgt);
      ctx.fillStyle = '#c4ab7c'; ctx.fillRect(x - 23, y - hgt - 12, 46, 14); ctx.fillRect(x - 23, y - 8, 46, 12);
      ctx.strokeStyle = 'rgba(140,110,60,0.5)'; ctx.lineWidth = 2;
      for (let yy = y - hgt + 22; yy < y - 14; yy += 26) { ctx.beginPath(); ctx.moveTo(x - 17, yy); ctx.lineTo(x + 17, yy); ctx.stroke(); }
    }
    const bx = 3980, by = 2430;
    shadow(bx, by + 8, 46, 13);
    ctx.fillStyle = '#6e5a44';
    ctx.beginPath(); ctx.moveTo(bx - 18, by + 6); ctx.lineTo(bx - 8, by - 34); ctx.lineTo(bx + 8, by - 34); ctx.lineTo(bx + 18, by + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a7355'; ctx.beginPath(); ctx.ellipse(bx, by - 38, 48, 15, 0, 0, 7); ctx.fill();
    if (state.brazierLit) {
      for (let i = 0; i < 3; i++) {
        const f = Math.sin(time * 9 + i * 2.1) * 6;
        ctx.fillStyle = ['rgba(255,120,40,0.85)', 'rgba(255,180,60,0.9)', 'rgba(255,230,150,0.95)'][i];
        ctx.beginPath();
        ctx.moveTo(bx - 26 + i * 9, by - 40);
        ctx.quadraticCurveTo(bx + f, by - 96 - i * 14, bx + 26 - i * 9, by - 40);
        ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle = '#4a3a2a'; ctx.beginPath(); ctx.ellipse(bx, by - 42, 34, 9, 0, 0, 7); ctx.fill();
    }
    // Frostpeak Shrine: stone arch + altar
    const sx = 2420, sy = 470;
    shadow(sx, sy + 66, 110, 16);
    ctx.fillStyle = '#7d8894';
    ctx.fillRect(sx - 92, sy - 40, 26, 112); ctx.fillRect(sx + 66, sy - 40, 26, 112);
    ctx.fillStyle = '#93a0ac'; ctx.fillRect(sx - 116, sy - 72, 232, 26);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 116, sy - 80, 232, 10);
    ctx.fillStyle = '#aeb9c2'; ctx.beginPath(); ctx.roundRect(sx - 52, sy + 6, 104, 52, 6); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(sx, sy - 16, 13 + Math.sin(time * 2.4) * 2, 0, 7); ctx.fill();
    // Beacon lighthouse
    const lx = 4280, ly = 540;
    shadow(lx, ly + 70, 86, 18);
    for (let i = 0; i < 5; i++) {
      const wTop = 52 - i * 5, yTop = ly + 62 - (i + 1) * 62;
      ctx.fillStyle = i % 2 ? '#f2ead8' : '#c14e3e';
      ctx.beginPath();
      ctx.moveTo(lx - wTop - 5, yTop + 62); ctx.lineTo(lx - wTop, yTop);
      ctx.lineTo(lx + wTop, yTop); ctx.lineTo(lx + wTop + 5, yTop + 62);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3d4a57'; ctx.fillRect(lx - 34, ly - 282, 68, 34);
    ctx.fillStyle = state.beaconLit ? '#ffe9a3' : '#5a6a76';
    ctx.fillRect(lx - 24, ly - 276, 48, 22);
    ctx.fillStyle = '#2e3842';
    ctx.beginPath(); ctx.moveTo(lx - 42, ly - 282); ctx.lineTo(lx, ly - 326); ctx.lineTo(lx + 42, ly - 282); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3320'; ctx.fillRect(lx - 14, ly + 18, 28, 44);
    if (state.beaconLit) {
      const ang = time * 0.45;
      for (const off of [0, Math.PI]) {
        const a = ang + off;
        const grad = ctx.createLinearGradient(lx, ly - 265, lx + Math.cos(a) * 900, ly - 265 + Math.sin(a) * 900);
        grad.addColorStop(0, 'rgba(255,233,163,0.5)'); grad.addColorStop(1, 'rgba(255,233,163,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 265);
        ctx.lineTo(lx + Math.cos(a - 0.09) * 900, ly - 265 + Math.sin(a - 0.09) * 900);
        ctx.lineTo(lx + Math.cos(a + 0.09) * 900, ly - 265 + Math.sin(a + 0.09) * 900);
        ctx.closePath(); ctx.fill();
      }
    }
    void glow;
  }

  function drawMap(state, x, y, w, h, full) {
    const sx = w / WORLD.width, sy = h / WORLD.height;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
    const cols = full ? 120 : 60, rows = full ? 90 : 45;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = (c + 0.5) / cols * WORLD.width, wy = (r + 0.5) / rows * WORLD.height;
        ctx.fillStyle = BIOME_COLORS[biomeAt(wx, wy)];
        ctx.fillRect(x + c * w / cols, y + r * h / rows, w / cols + 1, h / rows + 1);
      }
    }
    ctx.strokeStyle = 'rgba(240,220,170,0.9)'; ctx.lineWidth = full ? 3.5 : 2; ctx.lineJoin = 'round';
    for (const line of [ROAD, ROAD_NORTH, ROAD_WEST]) {
      ctx.beginPath();
      line.forEach(([lx, ly], i) => (i ? ctx.lineTo(x + lx * sx, y + ly * sy) : ctx.moveTo(x + lx * sx, y + ly * sy)));
      ctx.stroke();
    }
    // quest route
    const route = routePoints(state);
    if (route.length > 1) {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = full ? 4 : 2.5;
      ctx.setLineDash([8, 6]); ctx.lineDashOffset = -state.time * 26;
      ctx.beginPath();
      route.forEach((pt, i) => (i ? ctx.lineTo(x + pt.x * sx, y + pt.y * sy) : ctx.moveTo(x + pt.x * sx, y + pt.y * sy)));
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const s of state.world.shards) {
      if (s.taken) continue;
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath(); ctx.arc(x + s.x * sx, y + s.y * sy, full ? 4 : 2.4, 0, 7); ctx.fill();
    }
    for (const lm of LANDMARKS) {
      ctx.fillStyle = '#fff7e0'; ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x + lm.x * sx, y + lm.y * sy, full ? 6 : 3.6, 0, 7); ctx.fill(); ctx.stroke();
      if (full) {
        ctx.font = '700 14px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(24,20,14,0.75)';
        const label = `${lm.icon} ${lm.name}`;
        const tw = ctx.measureText(label).width + 14;
        ctx.beginPath(); ctx.roundRect(x + lm.x * sx - tw / 2, y + lm.y * sy - 30, tw, 21, 10); ctx.fill();
        ctx.fillStyle = '#f5e9cf'; ctx.fillText(label, x + lm.x * sx, y + lm.y * sy - 19);
      }
    }
    const q = questTarget(state);
    if (q) {
      const pulse = 1 + Math.sin(state.time * 4) * 0.22;
      ctx.save(); ctx.translate(x + q.x * sx, y + q.y * sy); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 13;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    // player arrow
    const p = state.player;
    ctx.save(); ctx.translate(x + p.x * sx, y + p.y * sy); ctx.rotate(p.angle);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#333'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-4, 0); ctx.lineTo(-7, 6); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.restore();
    ctx.strokeStyle = 'rgba(245,233,207,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
  }

  function bar(x, y, w, frac, color, label) {
    ctx.fillStyle = 'rgba(18,16,12,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 17, 8); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), 13, 6); ctx.fill(); }
    ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7e0'; ctx.fillText(label, x + 9, y + 9);
  }

  function draw(state, ui) {
    if (!ground || groundSeed !== state.seed) buildGround(state);
    const p = state.player, time = state.time;
    // camera
    const target = ui.screen === SCREEN_TITLE ? { x: 1180, y: 2720 }
      : ui.screen === SCREEN_END ? { x: p.x + 440, y: p.y - 170 } : p;
    if (Math.hypot(cam.x - target.x, cam.y - target.y) > 900 || ui.snap) { cam.x = target.x; cam.y = target.y; }
    else { cam.x += (target.x - cam.x) * 0.12; cam.y += (target.y - cam.y) * 0.12; }
    cam.x = clamp(cam.x, W / 2 - 560, WORLD.width - W / 2 + 560);
    cam.y = clamp(cam.y, H / 2 - 420, WORLD.height - H / 2 + 420);
    const ox = cam.x - W / 2, oy = cam.y - H / 2;
    const light = daylight(state.dayT);
    const glow = clamp(1.15 - light, 0, 1);

    ctx.fillStyle = '#2e6f9e'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(ground, ox * 0.4, oy * 0.4, W * 0.4, H * 0.4, 0, 0, W, H);

    ctx.save(); ctx.translate(-ox, -oy);
    // route dashes in the world
    const route = routePoints(state);
    if (route.length > 1 && ui.screen !== SCREEN_TITLE) {
      ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 5;
      ctx.setLineDash([16, 14]); ctx.lineDashOffset = -time * 60; ctx.lineCap = 'round';
      ctx.beginPath();
      route.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (state.clickTarget) {
      ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(state.clickTarget.x, state.clickTarget.y, 16 + Math.sin(time * 6) * 4, 0, 7); ctx.stroke();
    }
    // shards
    for (const s of state.world.shards) {
      if (s.taken || Math.abs(s.x - cam.x) > W / 2 + 80 || Math.abs(s.y - cam.y) > H / 2 + 80) continue;
      const bobY = Math.sin(time * 2.6 + s.id) * 5;
      const grad = ctx.createRadialGradient(s.x, s.y + bobY, 2, s.x, s.y + bobY, 44);
      grad.addColorStop(0, 'rgba(255,220,120,0.75)'); grad.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(s.x, s.y + bobY, 44, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(s.x, s.y + bobY); ctx.rotate(Math.sin(time * 2 + s.id) * 0.35);
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#a8741a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(11, 0); ctx.lineTo(0, 17); ctx.lineTo(-11, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(11, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // sorted entities
    const ents = [];
    for (const t of state.world.trees) if (Math.abs(t.x - cam.x) < W / 2 + 90 && Math.abs(t.y - cam.y) < H / 2 + 120) ents.push({ y: t.y, draw: () => drawTree(t, time) });
    for (const r of state.world.rocks) if (Math.abs(r.x - cam.x) < W / 2 + 70 && Math.abs(r.y - cam.y) < H / 2 + 70) ents.push({ y: r.y, draw: () => drawRock(r) });
    for (const h of HOUSES) ents.push({ y: h.y + h.h, draw: () => drawHouse(h, glow) });
    ents.push({ y: 2560, draw: () => drawLandmarkStructures(state, glow, time) });
    for (const npc of state.world.npcs) {
      ents.push({ y: npc.y, draw: () => {
        drawPerson(npc.x, npc.y, npc.color, Math.PI / 2 + Math.sin(time * 0.7 + npc.x) * 0.3, time * 2, {});
        const q = questTarget(state);
        if (q && q.npc === npc.name) {
          const bobY = Math.sin(time * 3.4) * 5;
          ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(npc.x, npc.y - 74 + bobY, 14, 0, 7); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5a3a08'; ctx.font = '900 19px Georgia, serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('!', npc.x, npc.y - 73 + bobY);
        }
      } });
    }
    for (const w of state.world.wolves) if (!w.dead) ents.push({ y: w.y, draw: () => drawWolf(w, time) });
    if (!p.mounted) ents.push({ y: state.horse.y, draw: () => drawHorse(state.horse.x, state.horse.y, state.horse.angle, state.horse.phase, false) });
    ents.push({ y: p.y + (p.mounted ? 6 : 0), draw: () => {
      if (p.mounted) {
        drawHorse(p.x, p.y, p.angle, p.walkPhase, p.moving);
        drawPerson(p.x, p.y - 34, '#3f6d8e', p.angle, p.walkPhase, { moving: p.moving, scarf: '#e05a4e', lantern: true });
      } else {
        drawPerson(p.x, p.y, '#3f6d8e', p.angle, p.walkPhase, { moving: p.moving, scarf: '#e05a4e', lantern: true });
        if (p.swingT > 0) {
          const prog = 1 - p.swingT / 0.38;
          const a = p.angle - 1.15 + prog * 2.3;
          ctx.strokeStyle = 'rgba(240,248,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * 26, p.y - 18 + Math.sin(a) * 26);
          ctx.lineTo(p.x + Math.cos(a) * 88, p.y - 18 + Math.sin(a) * 88);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(180,220,255,0.4)'; ctx.lineWidth = 13;
          ctx.beginPath(); ctx.arc(p.x, p.y - 18, 72, a - 0.5, a); ctx.stroke();
        }
      }
      if (p.hurtT > 0) {
        ctx.strokeStyle = 'rgba(224,90,78,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y - 20, 34, 0, 7); ctx.stroke();
      }
    } });
    ents.sort((a, b) => a.y - b.y).forEach(e => e.draw());

    // road lanterns + glow
    for (const l of state.world.lanterns) {
      if (Math.abs(l.x - cam.x) > W / 2 + 90 || Math.abs(l.y - cam.y) > H / 2 + 90) continue;
      ctx.fillStyle = '#5a4632'; ctx.fillRect(l.x - 3, l.y - 46, 6, 48);
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.roundRect(l.x - 8, l.y - 62, 16, 19, 4); ctx.fill();
      ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2; ctx.stroke();
      if (glow > 0.12) {
        const grad = ctx.createRadialGradient(l.x, l.y - 52, 4, l.x, l.y - 52, 110);
        grad.addColorStop(0, `rgba(255,205,110,${0.5 * glow})`); grad.addColorStop(1, 'rgba(255,205,110,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(l.x, l.y - 52, 110, 0, 7); ctx.fill();
      }
    }
    // quest objective marker
    const q = questTarget(state);
    if (q && ui.screen !== SCREEN_TITLE) {
      const bobY = Math.sin(time * 3) * 8;
      ctx.save(); ctx.translate(q.x, q.y - 96 + bobY);
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 24;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(q.x, q.y + 6, 52 + Math.sin(time * 3) * 7, 17, 0, 0, 7); ctx.stroke();
    }
    // landmark name plates (nearby ones)
    for (const lm of LANDMARKS) {
      if (ui.screen === SCREEN_TITLE) break;
      const d = Math.hypot(lm.x - cam.x, lm.y - cam.y);
      if (d > 1050) continue;
      const yOff = lm.id === 'beacon' ? -370 : lm.id === 'shrine' ? -130 : lm.id === 'court' ? -190 : -120;
      pill(ctx, lm.x, lm.y + yOff, `${lm.icon}  ${lm.name}`, { font: '700 17px Georgia, serif', h: 32, border: 'rgba(255,209,102,0.75)' });
      pill(ctx, lm.x, lm.y + yOff + 30, lm.sub, { font: 'italic 12px Georgia, serif', h: 20, bg: 'rgba(24,20,14,0.55)', fg: '#e8d9b8' });
    }
    // particles: snow on the peak, fireflies at dusk, dust in the desert
    const biome = biomeAt(p.x, p.y);
    for (let i = 0; i < 70; i++) {
      const seedX = ((i * 173.3) % 1 + 1) % 1, seedY = ((i * 311.7) % 1 + 1) % 1;
      let px = ox + ((seedX * W + time * (biome === 'snow' ? 26 : 9) * (i % 3 + 1)) % W);
      let py = oy + ((seedY * H + time * (biome === 'snow' ? 55 : 13)) % H);
      if (biome === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(px, py, 2.6, 0, 7); ctx.fill(); }
      else if (glow > 0.35) {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.8 + i * 1.7));
        ctx.fillStyle = `rgba(255,230,140,${0.75 * tw})`;
        px += Math.sin(time + i) * 18; py += Math.cos(time * 0.8 + i * 2) * 12;
        ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 7); ctx.fill();
      } else if (biome === 'desert') {
        ctx.fillStyle = 'rgba(240,215,160,0.55)'; ctx.beginPath(); ctx.arc(px, py, 2, 0, 7); ctx.fill();
      }
    }
    ctx.restore();

    // day / night grade
    if (glow > 0.03) {
      ctx.fillStyle = `rgba(16,22,54,${glow * 0.34})`;
      ctx.fillRect(0, 0, W, H);
      const warm = clamp(1 - Math.abs(light - 0.45) * 3.2, 0, 1);
      ctx.fillStyle = `rgba(255,140,60,${warm * 0.10})`;
      ctx.fillRect(0, 0, W, H);
    }
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(10,10,18,0.30)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

    if (ui.screen === SCREEN_TITLE) return drawTitle(state);
    drawHud(state, ui);
    if (ui.mapOpen) drawFullMap(state);
    if (state.dialogue) drawDialogue(state);
    if (ui.screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(12,12,20,0.55)'; ctx.fillRect(0, 0, W, H);
      pill(ctx, W / 2, H / 2 - 30, '❚❚  Paused', { font: '700 30px Georgia, serif', h: 56 });
      pill(ctx, W / 2, H / 2 + 28, 'P to resume · M map · N sound', { font: '15px Georgia, serif', h: 32 });
    }
    if (ui.screen === SCREEN_END) drawEnd(state);
  }

  function drawHud(state, ui) {
    const p = state.player, q = questTarget(state);
    // top-left: traveller panel
    ctx.fillStyle = 'rgba(24,20,14,0.78)';
    ctx.beginPath(); ctx.roundRect(16, 16, 318, q ? 148 : 108, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = '700 16px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5e9cf';
    ctx.fillText(p.mounted ? '🏇 Riding Bramble' : '🧭 The Lantern-Bearer', 32, 38);
    ctx.font = '13px Georgia, serif'; ctx.fillStyle = '#e8d9b8';
    ctx.fillText(`◆ Lantern Shards  ${state.shards} / 12`, 196, 38);
    bar(32, 52, 286, p.hp / p.maxHp, '#e05a4e', `♥ ${Math.ceil(p.hp)}`);
    bar(32, 75, 286, p.stamina / 100, '#7fb069', '⚡ stamina');
    if (q) {
      ctx.font = '700 13px Georgia, serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(`★ ${q.title}  (${state.quest + 1}/5)`, 32, 108);
      ctx.font = '13px Georgia, serif'; ctx.fillStyle = '#f5e9cf';
      wrapText(ctx, q.objective, 32, 128, 290, 16);
      const d = Math.round(Math.hypot(p.x - q.x, p.y - q.y) / 10);
      ctx.fillStyle = '#e8d9b8'; ctx.font = 'italic 12px Georgia, serif';
      ctx.fillText(`${d} paces · follow the golden route`, 196, 108);
    }
    // minimap
    drawMap(state, W - 248, 16, 232, 174, false);
    pill(ctx, W - 132, 204, 'M — full map of Emberfall Vale', { font: '12px Georgia, serif', h: 22 });
    // compass + clock
    const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const dir = dirs[Math.round(((p.angle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];
    const hours = Math.floor(((state.dayT + 0.25) % 1) * 24);
    pill(ctx, W / 2, 30, `✦ ${dir}   ·   ${String(hours).padStart(2, '0')}:00   ·   ${daylight(state.dayT) > 0.55 ? '☀ day' : '☾ dusk'}`, { font: '600 13px Georgia, serif', h: 26 });
    // interact prompt
    const target = interactTarget(state);
    if (target && !state.dialogue && ui.screen !== SCREEN_END) {
      const label = target.kind === 'quest' ? `E — ${target.quest.npc.startsWith('The') ? 'Use' : 'Talk'}: ${target.quest.npc}`
        : target.kind === 'npc' ? `E — Talk: ${target.npc.name}`
        : target.kind === 'mount' ? 'E — Ride Bramble the horse' : 'E — Dismount';
      pill(ctx, W / 2, H - 118, label, { font: '700 16px Georgia, serif', h: 36, border: '#ffd166' });
    }
    if (state.toastT > 0 && state.toast) {
      pill(ctx, W / 2, 74, state.toast, { font: '600 15px Georgia, serif', h: 32, border: 'rgba(255,209,102,0.8)' });
    }
    pill(ctx, W / 2, H - 26,
      'WASD walk · SHIFT sprint/gallop · E talk & ride · SPACE sword · click to travel · M map · P pause · N sound',
      { font: '12.5px Georgia, serif', h: 28, bg: 'rgba(24,20,14,0.62)' });
    void ui;
  }

  function drawDialogue(state) {
    const d = state.dialogue;
    const w = Math.min(820, W - 80), x = (W - w) / 2, y = H - 196;
    ctx.fillStyle = 'rgba(22,18,12,0.92)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 132, 16); ctx.fill();
    ctx.strokeStyle = d.color; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = d.color;
    ctx.beginPath(); ctx.arc(x + 46, y + 46, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#241a10'; ctx.font = '900 24px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.name[0], x + 46, y + 47);
    ctx.textAlign = 'left';
    ctx.font = '700 18px Georgia, serif'; ctx.fillStyle = '#ffd166';
    ctx.fillText(d.name, x + 88, y + 34);
    ctx.font = '16.5px Georgia, serif'; ctx.fillStyle = '#f5e9cf';
    wrapText(ctx, d.lines[d.index], x + 88, y + 64, w - 124, 22);
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillStyle = '#cbb98f';
    ctx.fillText(d.index < d.lines.length - 1 ? 'E / click — continue ▸' : 'E / click — close', x + 88, y + 112);
  }

  function drawFullMap(state) {
    ctx.fillStyle = 'rgba(12,14,22,0.78)'; ctx.fillRect(0, 0, W, H);
    const w = Math.min(W - 120, 980), h = w * 0.75;
    const x = (W - w) / 2, y = (H - h) / 2 - 16;
    pill(ctx, W / 2, y - 34, '🗺  Emberfall Vale — The Lantern Road', { font: '700 24px Georgia, serif', h: 44, border: '#ffd166' });
    drawMap(state, x, y, w, h, true);
    const exploredPct = Math.round(state.explored.size / (12 * 9) * 100);
    const q = questTarget(state);
    pill(ctx, W / 2, y + h + 36,
      `Quest ${Math.min(state.quest + 1, 5)}/5${q ? ` — ${q.objective}` : ' — complete'}   ·   ◆ shards ${state.shards}/12   ·   explored ${exploredPct}%   ·   M to close`,
      { font: '600 14px Georgia, serif', h: 32 });
  }

  function drawTitle(state) {
    const panelW = Math.min(560, W - 60);
    ctx.fillStyle = 'rgba(20,16,10,0.94)';
    ctx.beginPath(); ctx.roundRect(42, 42, panelW, H - 84, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166'; ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText('✦  An open-world journey  ✦', 78, 92);
    ctx.fillStyle = '#fff3cf'; ctx.font = '900 54px Georgia, serif';
    ctx.fillText('Emberfall Vale', 76, 142);
    ctx.fillStyle = '#e8b34b'; ctx.font = 'italic 700 26px Georgia, serif';
    ctx.fillText('— The Lantern Road —', 78, 188);
    ctx.fillStyle = '#f5e9cf'; ctx.font = '16px Georgia, serif';
    let y = wrapText(ctx,
      'The great Beacon has gone dark. Cross a living vale on foot or on horseback — harbour town, pine forest, Mirror Lake, desert ruins and snow peak — carry the Ember Core along the Lantern Road, and light the lighthouse again.',
      78, 232, panelW - 72, 23);
    y += 42;
    ctx.font = '700 15px Georgia, serif'; ctx.fillStyle = '#ffd166';
    ctx.fillText('HOW TO TRAVEL', 78, y); y += 28;
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#f5e9cf';
    const rows = [
      ['WASD / arrows', 'walk the vale'],
      ['SHIFT', 'sprint (stamina) · gallop on horseback'],
      ['E', 'talk, use, mount & dismount Bramble'],
      ['SPACE', 'sword — mind the wolves'],
      ['Mouse click', 'travel to a point'],
      ['M', 'full map & route'],
      ['P · N', 'pause · sound on/off'],
    ];
    for (const [key, what] of rows) {
      ctx.fillStyle = '#ffd166'; ctx.font = '700 15px Georgia, serif';
      ctx.fillText(key, 78, y);
      ctx.fillStyle = '#f5e9cf'; ctx.font = '15px Georgia, serif';
      ctx.fillText(what, 252, y);
      y += 27;
    }
    y += 14;
    const pulse = 0.75 + Math.sin(state.time * 3.2) * 0.25;
    ctx.fillStyle = `rgba(255,209,102,${pulse})`;
    ctx.beginPath(); ctx.roundRect(78, y, panelW - 72, 52, 26); ctx.fill();
    ctx.fillStyle = '#3a2708'; ctx.font = '900 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('▶  Press ENTER or click to begin', 42 + panelW / 2, y + 27);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbb98f'; ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText('Find 12 Lantern Shards · 5 quests · one horse · zero loading screens', 78, y + 82);
  }

  function drawEnd(state) {
    ctx.fillStyle = 'rgba(10,12,26,0.45)'; ctx.fillRect(0, 0, W, H);
    const w = Math.min(640, W - 80), h = 420, x = (W - w) / 2, y = (H - h) / 2;
    ctx.fillStyle = 'rgba(22,18,12,0.93)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166'; ctx.font = '40px Georgia, serif';
    ctx.fillText('☀', W / 2, y + 54);
    ctx.fillStyle = '#fff3cf'; ctx.font = '900 40px Georgia, serif';
    ctx.fillText('The Beacon Burns Again', W / 2, y + 108);
    ctx.fillStyle = '#f5e9cf'; ctx.font = '16px Georgia, serif';
    ctx.textAlign = 'left';
    wrapText(ctx, 'From Frostpeak to Lantern Quay, every window answers with light. The Lantern Road is safe, and Emberfall Vale is yours to wander.', x + 60, y + 150, w - 120, 23);
    ctx.textAlign = 'center';
    const mins = Math.floor(state.finishTime / 60), secs = Math.floor(state.finishTime % 60);
    const stats = [
      ['Journey time', `${mins}:${String(secs).padStart(2, '0')}`],
      ['Lantern Shards', `${state.shards} / 12`],
      ['Wolves driven off', `${state.kills}`],
      ['Vale explored', `${Math.round(state.explored.size / 108 * 100)}%`],
    ];
    stats.forEach(([label, value], i) => {
      const cx = x + w / 4 + (i % 2) * w / 2, cy = y + 228 + Math.floor(i / 2) * 62;
      ctx.fillStyle = '#cbb98f'; ctx.font = 'italic 13px Georgia, serif';
      ctx.fillText(label, cx, cy - 14);
      ctx.fillStyle = '#ffd166'; ctx.font = '900 26px Georgia, serif';
      ctx.fillText(value, cx, cy + 14);
    });
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.roundRect(W / 2 - 190, y + h - 66, 380, 46, 23); ctx.fill();
    ctx.fillStyle = '#3a2708'; ctx.font = '900 18px Georgia, serif';
    ctx.fillText('R — journey again · keep exploring with E', W / 2, y + h - 42);
  }

  return { draw, resize, get size() { return { W, H }; } };
}
export { QUESTS };
