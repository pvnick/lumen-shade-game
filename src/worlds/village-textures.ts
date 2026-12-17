// Phase B: the village's shared seamless texture library (512 px canvas, drawn once per scene, zero network / 404 risk).
// Every repeated building, lane tile and stall shares these few textures through the triplanar plugin, so texture
// memory stays at ~8 x 1 MB and the draw-call count does not change.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

type Ctx = CanvasRenderingContext2D;
const N = 512;

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function make(scene: Scene, name: string, draw: (c: Ctx, r: () => number) => void, seed: number): DynamicTexture {
  const dt = new DynamicTexture('VillageTex_' + name, N, scene, true);
  const c = dt.getContext() as unknown as Ctx;
  draw(c, rng(seed));
  dt.update(true);
  dt.wrapU = Texture.WRAP_ADDRESSMODE; dt.wrapV = Texture.WRAP_ADDRESSMODE;
  dt.anisotropicFilteringLevel = 8;
  return dt;
}
// draw a shape at all 9 wrap offsets so every texture tiles seamlessly
function wrap(fn: (ox: number, oy: number) => void) { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) fn(ox, oy); }
function speckle(c: Ctx, r: () => number, n: number, a: number, light = false) {
  for (let i = 0; i < n; i++) { const v = light ? 255 : 0; c.fillStyle = `rgba(${v},${v},${v},${a * r()})`; c.fillRect(r() * N, r() * N, 1 + r() * 3, 1 + r() * 3); }
}
function stone(c: Ctx, x: number, y: number, w: number, h: number, base: number[], r: () => number, round = 0.35) {
  const k = 0.82 + r() * 0.3, col = base.map((v) => Math.round(v * k));
  wrap((ox, oy) => {
    c.beginPath();
    const rr = Math.min(w, h) * round;
    c.roundRect(x + ox, y + oy, w, h, rr);
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + ox + rr, y + oy + 2); c.lineTo(x + ox + w - rr, y + oy + 2); c.stroke();
  });
}

export function createVillageTextures(scene: Scene) {
  // weathered cobblestones in dark mortar (lanes)
  const cobble = make(scene, 'cobble', (c, r) => {
    c.fillStyle = '#4a463e'; c.fillRect(0, 0, N, N);
    const rows = 9, rh = N / rows;
    for (let j = 0; j < rows; j++) { let x = (j % 2) * 20 - r() * 10; while (x < N) { const w = 40 + r() * 26; stone(c, x + 2, j * rh + 2, w - 4, rh - 4, [150, 142, 128], r, 0.45); x += w; } }
    speckle(c, r, 5000, 0.25); speckle(c, r, 2000, 0.12, true);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(70,95,50,${0.25 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 3 + r() * 9, 0, 7); c.fill(); }
  }, 11);
  // large mossy carved flagstones (Hush Lamp plaza, Sunpool court)
  const flags = make(scene, 'flags', (c, r) => {
    c.fillStyle = '#3f4436'; c.fillRect(0, 0, N, N);
    for (let j = 0; j < 4; j++) { let x = (j % 2) * 64; while (x < N) { const w = 96 + r() * 64; stone(c, x + 3, j * 128 + 3, w - 6, 122, [146, 140, 126], r, 0.08); x += w; } }
    speckle(c, r, 6000, 0.25);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(80,110,55,${0.35 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 4 + r() * 14, 0, 7); c.fill(); }
  }, 23);
  // lime plaster with half-timber framing (projected in world space: beams every ~2.6 m)
  const plaster = make(scene, 'plaster', (c, r) => {
    c.fillStyle = '#e6d3b4'; c.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${150 + r() * 60},${120 + r() * 50},90,${0.08 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 6 + r() * 30, 0, 7); c.fill(); }
    speckle(c, r, 7000, 0.18);
    const beam = (x: number, y: number, w: number, h: number) => { c.fillStyle = '#3e2c1f'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 6; k++) c.fillRect(x + r() * w, y, 1, h); };
    beam(0, 0, N, 16); beam(0, N / 2 - 8, N, 16); beam(0, 0, 16, N); beam(N / 2 - 8, 0, 16, N);
    c.save(); c.translate(22, 22); c.rotate(Math.atan2(N / 2 - 44, N / 2 - 44)); beam(0, -8, Math.hypot(N / 2 - 44, N / 2 - 44), 16); c.restore();
    c.save(); c.translate(N / 2 + 11, N - 11); c.rotate(-Math.atan2(N / 2 - 44, N / 2 - 44)); beam(0, -8, Math.hypot(N / 2 - 44, N / 2 - 44), 16); c.restore();
  }, 37);
  // coursed fieldstone / ashlar masonry (bases, bell tower, orchard walls, mill)
  const masonry = make(scene, 'masonry', (c, r) => {
    c.fillStyle = '#6d665a'; c.fillRect(0, 0, N, N);
    const rows = 8, rh = N / rows;
    for (let j = 0; j < rows; j++) { let x = (j % 2) * 40 - r() * 20; while (x < N) { const w = 60 + r() * 50; stone(c, x + 3, j * rh + 3, w - 6, rh - 6, [196, 184, 162], r, 0.12); x += w; } }
    speckle(c, r, 8000, 0.25); speckle(c, r, 2500, 0.1, true);
  }, 41);
  // clay roof tiles / shingles in overlapping courses
  const tiles = make(scene, 'tiles', (c, r) => {
    c.fillStyle = '#5a2f22'; c.fillRect(0, 0, N, N);
    const rows = 12, rh = N / rows, tw = N / 14;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 15; i++) {
      const x = i * tw + (j % 2) * tw / 2, y = j * rh, k = 0.8 + r() * 0.35;
      wrap((ox, oy) => { const g = c.createLinearGradient(0, y + oy, 0, y + oy + rh); g.addColorStop(0, `rgb(${180 * k},${92 * k},${62 * k})`); g.addColorStop(1, `rgb(${120 * k},${58 * k},${40 * k})`); c.fillStyle = g; c.beginPath(); c.roundRect(x + ox + 1, y + oy, tw - 2, rh + 2, [0, 0, tw / 2, tw / 2]); c.fill(); });
    }
    speckle(c, r, 5000, 0.25);
    for (let i = 0; i < 50; i++) { c.fillStyle = `rgba(90,105,60,${0.3 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 3 + r() * 10, 0, 7); c.fill(); }
  }, 53);
  // weathered timber planks with grain (doors, stalls, bridge, sails' spars, mill timber)
  const planks = make(scene, 'planks', (c, r) => {
    const pw = N / 8;
    for (let i = 0; i < 8; i++) {
      const k = 0.8 + r() * 0.3; c.fillStyle = `rgb(${128 * k},${92 * k},${62 * k})`; c.fillRect(i * pw, 0, pw, N);
      for (let g = 0; g < 26; g++) { c.strokeStyle = `rgba(40,25,15,${0.15 + 0.25 * r()})`; c.lineWidth = 1 + r(); c.beginPath(); const x0 = i * pw + r() * pw; c.moveTo(x0, 0); c.bezierCurveTo(x0 + (r() - 0.5) * 10, N / 3, x0 + (r() - 0.5) * 10, N * 2 / 3, x0, N); c.stroke(); }
      c.fillStyle = 'rgba(20,12,6,0.85)'; c.fillRect(i * pw, 0, 3, N);
      const ny = r() * N; c.fillStyle = 'rgba(30,20,12,0.7)'; c.fillRect(i * pw, ny, pw, 3);
    }
    speckle(c, r, 3000, 0.2);
  }, 67);
  // woven striped awning cloth
  const cloth = make(scene, 'cloth', (c, r) => {
    const sw = N / 8;
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#efe2c4' : '#b5533f'; c.fillRect(i * sw, 0, sw, N); }
    for (let y = 0; y < N; y += 4) { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(0, y, N, 2); }
    for (let x = 0; x < N; x += 4) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x, 0, 2, N); }
    speckle(c, r, 3000, 0.12);
  }, 71);
  // wrought iron / weathered metal
  const iron = make(scene, 'iron', (c, r) => {
    c.fillStyle = '#5a5e62'; c.fillRect(0, 0, N, N); speckle(c, r, 12000, 0.3); speckle(c, r, 3000, 0.12, true);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(120,70,40,${0.25 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 3 + r() * 12, 0, 7); c.fill(); }
  }, 83);
  // undyed canvas / linen weave (mill sails, laundry)
  const linen = make(scene, 'linen', (c, r) => {
    c.fillStyle = '#d9ccb0'; c.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 8) { c.fillStyle = `rgba(90,70,40,${0.03 + 0.04 * r()})`; c.fillRect(0, y, N, 3); }
    for (let xx = 0; xx < N; xx += 8) { c.fillStyle = `rgba(255,250,235,${0.03 + 0.04 * r()})`; c.fillRect(xx, 0, 3, N); }
    for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(120,95,60,${0.08 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 10 + r() * 40, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(70,50,30,0.5)'; c.fillRect(0, 0, N, 6); c.fillRect(0, N / 2, N, 4); // seams
  }, 97);
  return { cobble, flags, plaster, masonry, tiles, planks, cloth, iron, linen };
}
