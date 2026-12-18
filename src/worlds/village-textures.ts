// Phase B + Storybook Polish: the village's shared seamless texture library (512 px canvas, drawn once per scene, zero 404 risk).
// Soft painterly pastel craftsmanship matching VISION_CANON.md: warm Cotswold limestone, sunlit cobblestones,
// handmade lime plaster, mossy clay roof tiles, honeyed weathered timber, striped market cloth, and soft meadow turf.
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
  const k = 0.86 + r() * 0.24;
  const warm = (r() - 0.5) * 14;
  const col = [
    Math.min(255, Math.max(0, Math.round(base[0] * k + warm))),
    Math.min(255, Math.max(0, Math.round(base[1] * k + warm * 0.4))),
    Math.min(255, Math.max(0, Math.round(base[2] * k - warm * 0.5))),
  ];
  wrap((ox, oy) => {
    c.beginPath();
    const rr = Math.min(w, h) * round;
    c.roundRect(x + ox, y + oy, w, h, rr);
    c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; c.fill();
    c.strokeStyle = 'rgba(255,250,238,0.16)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + ox + rr, y + oy + 2); c.lineTo(x + ox + w - rr, y + oy + 2); c.stroke();
    c.strokeStyle = 'rgba(35,30,24,0.14)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + ox + rr, y + oy + h - 2); c.lineTo(x + ox + w - rr, y + oy + h - 2); c.stroke();
  });
}

export function createVillageTextures(scene: Scene) {
  // Warm sunlit village cobblestones in soft sandy-moss mortar (never dark muddy black)
  const cobble = make(scene, 'cobble', (c, r) => {
    c.fillStyle = '#6f695b'; c.fillRect(0, 0, N, N);
    const rows = 8, rh = N / rows;
    for (let j = 0; j < rows; j++) {
      let x = (j % 2) * 24 - r() * 12;
      while (x < N) {
        const w = 44 + r() * 28;
        stone(c, x + 3, j * rh + 3, w - 6, rh - 6, [172, 160, 142], r, 0.44);
        x += w;
      }
    }
    speckle(c, r, 3200, 0.14); speckle(c, r, 1600, 0.08, true);
    for (let i = 0; i < 45; i++) {
      wrap((ox, oy) => {
        c.fillStyle = `rgba(92,118,64,${0.22 * r()})`;
        c.beginPath(); c.arc(r() * N + ox, r() * N + oy, 3 + r() * 9, 0, 7); c.fill();
      });
    }
  }, 11);

  // Large mossy weathered flagstones (Hush Lamp memorial plaza, shrines)
  const flags = make(scene, 'flags', (c, r) => {
    c.fillStyle = '#525748'; c.fillRect(0, 0, N, N);
    for (let j = 0; j < 4; j++) {
      let x = (j % 2) * 64;
      while (x < N) {
        const w = 96 + r() * 64;
        stone(c, x + 4, j * 128 + 4, w - 8, 120, [152, 146, 134], r, 0.1);
        x += w;
      }
    }
    speckle(c, r, 3600, 0.16);
    for (let i = 0; i < 65; i++) {
      c.fillStyle = `rgba(82,112,58,${0.28 * r()})`;
      c.beginPath(); c.arc(r() * N, r() * N, 4 + r() * 14, 0, 7); c.fill();
    }
  }, 23);

  // Soft painterly handmade lime plaster with gentle trowel warmth (no harsh black cross-lines fighting 3D timber)
  const plaster = make(scene, 'plaster', (c, r) => {
    c.fillStyle = '#e5d3b7'; c.fillRect(0, 0, N, N);
    for (let i = 0; i < 240; i++) {
      const x = r() * N, y = r() * N, rad = 10 + r() * 38;
      const warm = r() > 0.5;
      c.fillStyle = warm ? `rgba(248,236,214,${0.09 * r()})` : `rgba(176,148,116,${0.08 * r()})`;
      wrap((ox, oy) => { c.beginPath(); c.arc(x + ox, y + oy, rad, 0, 7); c.fill(); });
    }
    speckle(c, r, 3200, 0.08);
    // Subtle aged half-timber framing hints (warm chestnut, softer so 3D timber beams remain hero)
    const beam = (x: number, y: number, w: number, h: number) => {
      c.fillStyle = 'rgba(84,60,42,0.72)'; c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(40,26,16,0.22)'; for (let k = 0; k < 5; k++) c.fillRect(x + r() * w, y, 1.5, h);
    };
    beam(0, 0, N, 12); beam(0, N / 2 - 6, N, 12); beam(0, 0, 12, N); beam(N / 2 - 6, 0, 12, N);
  }, 37);

  // Warm Cotswold ashlar/fieldstone masonry calibrated so direct sunlight NEVER clips to pure white
  const masonry = make(scene, 'masonry', (c, r) => {
    c.fillStyle = '#756c5e'; c.fillRect(0, 0, N, N);
    const rows = 8, rh = N / rows;
    for (let j = 0; j < rows; j++) {
      let x = (j % 2) * 40 - r() * 20;
      while (x < N) {
        const w = 58 + r() * 52;
        stone(c, x + 3, j * rh + 3, w - 6, rh - 6, [172, 160, 141], r, 0.14);
        x += w;
      }
    }
    speckle(c, r, 4500, 0.15); speckle(c, r, 1500, 0.07, true);
    for (let i = 0; i < 36; i++) {
      c.fillStyle = `rgba(94,116,66,${0.18 * r()})`;
      c.beginPath(); c.arc(r() * N, r() * N, 4 + r() * 11, 0, 7); c.fill();
    }
  }, 41);

  // Warm storybook terracotta clay roof tiles in overlapping scalloped courses with gentle moss
  const tiles = make(scene, 'tiles', (c, r) => {
    c.fillStyle = '#683929'; c.fillRect(0, 0, N, N);
    const rows = 12, rh = N / rows, tw = N / 14;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 15; i++) {
      const x = i * tw + (j % 2) * tw / 2, y = j * rh, k = 0.84 + r() * 0.28;
      const rose = (r() - 0.5) * 18;
      wrap((ox, oy) => {
        const g = c.createLinearGradient(0, y + oy, 0, y + oy + rh);
        g.addColorStop(0, `rgb(${Math.min(255, 192 * k + rose)},${Math.min(255, 102 * k)},${Math.min(255, 70 * k)})`);
        g.addColorStop(1, `rgb(${Math.min(255, 134 * k + rose * 0.5)},${Math.min(255, 66 * k)},${Math.min(255, 46 * k)})`);
        c.fillStyle = g; c.beginPath(); c.roundRect(x + ox + 1, y + oy, tw - 2, rh + 2, [0, 0, tw / 2, tw / 2]); c.fill();
      });
    }
    speckle(c, r, 2600, 0.14);
    for (let i = 0; i < 42; i++) {
      c.fillStyle = `rgba(98,118,68,${0.26 * r()})`;
      c.beginPath(); c.arc(r() * N, r() * N, 3 + r() * 10, 0, 7); c.fill();
    }
  }, 53);

  // Warm honeyed oak planks with soft wood grain (no stark black vertical gaps or pinkish wash)
  const planks = make(scene, 'planks', (c, r) => {
    const pw = N / 8;
    for (let i = 0; i < 8; i++) {
      const k = 0.85 + r() * 0.22;
      c.fillStyle = `rgb(${Math.round(146 * k)},${Math.round(108 * k)},${Math.round(74 * k)})`;
      c.fillRect(i * pw, 0, pw, N);
      for (let g = 0; g < 22; g++) {
        c.strokeStyle = `rgba(68,44,24,${0.12 + 0.18 * r()})`;
        c.lineWidth = 1 + r();
        c.beginPath();
        const x0 = i * pw + r() * pw;
        c.moveTo(x0, 0);
        c.bezierCurveTo(x0 + (r() - 0.5) * 8, N / 3, x0 + (r() - 0.5) * 8, N * 2 / 3, x0, N);
        c.stroke();
      }
      c.fillStyle = 'rgba(42,28,16,0.68)'; c.fillRect(i * pw, 0, 2.5, N);
      const ny = r() * N; c.fillStyle = 'rgba(48,32,18,0.52)'; c.fillRect(i * pw, ny, pw, 2.5);
    }
    speckle(c, r, 2000, 0.1);
  }, 67);

  // Woven terracotta & warm cream striped awning cloth
  const cloth = make(scene, 'cloth', (c, r) => {
    const sw = N / 8;
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f0e2c6' : '#bf5d46'; c.fillRect(i * sw, 0, sw, N); }
    for (let y = 0; y < N; y += 4) { c.fillStyle = 'rgba(0,0,0,0.05)'; c.fillRect(0, y, N, 2); }
    for (let x = 0; x < N; x += 4) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x, 0, 2, N); }
    speckle(c, r, 1800, 0.08);
  }, 71);

  // Soft weathered wrought iron / antique bronze patina
  const iron = make(scene, 'iron', (c, r) => {
    c.fillStyle = '#5c6066'; c.fillRect(0, 0, N, N);
    speckle(c, r, 6000, 0.16); speckle(c, r, 2000, 0.08, true);
    for (let i = 0; i < 36; i++) { c.fillStyle = `rgba(125,84,54,${0.18 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 3 + r() * 12, 0, 7); c.fill(); }
  }, 83);

  // Soft woven linen (no harsh black horizontal stripe across sheets)
  const linen = make(scene, 'linen', (c, r) => {
    c.fillStyle = '#ebe1cc'; c.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 6) { c.fillStyle = `rgba(110,88,60,${0.03 + 0.03 * r()})`; c.fillRect(0, y, N, 2); }
    for (let xx = 0; xx < N; xx += 6) { c.fillStyle = `rgba(255,252,242,${0.03 + 0.03 * r()})`; c.fillRect(xx, 0, 2, N); }
    for (let i = 0; i < 24; i++) { c.fillStyle = `rgba(140,115,82,${0.06 * r()})`; c.beginPath(); c.arc(r() * N, r() * N, 12 + r() * 38, 0, 7); c.fill(); }
  }, 97);

  // Painterly pastel storybook meadow grass (soft brushstrokes + subtle clover dots, zero pixelated mobile noise)
  const meadow = make(scene, 'meadow', (c, r) => {
    c.fillStyle = '#8fa86a'; c.fillRect(0, 0, N, N);
    for (let i = 0; i < 320; i++) {
      const x = r() * N, y = r() * N, rad = 14 + r() * 44;
      const pick = r();
      c.fillStyle = pick < 0.45 ? `rgba(162,188,112,${0.12 * r()})`
        : pick < 0.8 ? `rgba(104,132,72,${0.11 * r()})`
        : `rgba(182,172,116,${0.09 * r()})`;
      wrap((ox, oy) => { c.beginPath(); c.arc(x + ox, y + oy, rad, 0, 7); c.fill(); });
    }
    // Soft diagonal painterly grass strokes
    for (let i = 0; i < 900; i++) {
      const x = r() * N, y = r() * N, len = 6 + r() * 14, ang = -1.2 + (r() - 0.5) * 0.7;
      c.strokeStyle = r() > 0.45 ? `rgba(184,206,126,${0.18 + 0.14 * r()})` : `rgba(88,116,58,${0.16 + 0.12 * r()})`;
      c.lineWidth = 1.6 + r() * 1.4;
      wrap((ox, oy) => {
        c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len); c.stroke();
      });
    }
    // Delicate tiny clover & daisy flecks
    for (let i = 0; i < 90; i++) {
      const x = r() * N, y = r() * N;
      c.fillStyle = r() > 0.35 ? 'rgba(245,238,210,0.28)' : 'rgba(236,178,198,0.26)';
      wrap((ox, oy) => { c.beginPath(); c.arc(x + ox, y + oy, 1.5 + r() * 2.2, 0, 7); c.fill(); });
    }
  }, 109);

  return { cobble, flags, plaster, masonry, tiles, planks, cloth, iron, linen, meadow };
}
