// Procedural Canvas Textures & DreamTex (WebP data URI) cache with synchronous GPU readiness.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

import { DREAM } from '../assets/dreamtex.js';
import { rand, rr } from '../core/math.js';

export function noiseFill(
  g: CanvasRenderingContext2D,
  s: number,
  base: string,
  n: number,
  amt: number,
  sz = 2
): void {
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const l = rr(-amt, amt);
    g.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`;
    g.fillRect(rand() * s, rand() * s, sz * rr(0.5, 2), sz * rr(0.5, 2));
  }
}

export function createTextureKit(scene: Scene) {
  function canvasTex(
    size: number,
    draw: (ctx: CanvasRenderingContext2D, s: number) => void,
    repeat = 1,
    srgb = true
  ): DynamicTexture {
    const dt = new DynamicTexture('ctex_' + Math.random().toString(36).slice(2, 7), size, scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, size);
    draw(ctx, size);
    dt.update(true);
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = repeat;
    dt.vScale = repeat;
    dt.anisotropicFilteringLevel = 4;
    dt.gammaSpace = srgb;
    return dt;
  }

  function leafTexture(dense: boolean): DynamicTexture {
    return canvasTex(512, (g, s) => {
      const n = dense ? 150 : 70;
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * s * 0.36;
        const x = s / 2 + Math.cos(a) * d;
        const y = s / 2 + Math.sin(a) * d;
        const L = rr(34, 62) * (dense ? 1 : 0.85);
        const W = L * rr(0.32, 0.45);
        const ang = a + rr(-0.6, 0.6);
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        const hue = dense ? rr(150, 175) : rr(78, 105);
        const lit = dense ? rr(18, 34) : rr(38, 58);
        g.fillStyle = `hsl(${hue},${rr(35, 60)}%,${lit}%)`;
        g.beginPath();
        g.moveTo(-L / 2, 0);
        g.quadraticCurveTo(0, -W, L / 2, 0);
        g.quadraticCurveTo(0, W, -L / 2, 0);
        g.fill();
        g.strokeStyle = `hsla(${hue},40%,${lit + 18}%,0.6)`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(-L / 2, 0);
        g.lineTo(L / 2, 0);
        g.stroke();
        g.restore();
      }
    });
  }

  // Decoded image cache for DREAM WebP data URIs so level switches get images synchronously (G1 parity)
  const dreamImgs: Record<string, { img: HTMLImageElement | null; wait: ((im: HTMLImageElement) => void)[] }> = {};
  const normalCache: Record<string, { data?: ImageData; wait: ((d: ImageData) => void)[] }> = {};

  function dreamImage(key: string, cb: (im: HTMLImageElement) => void): void {
    let e = dreamImgs[key];
    if (!e) {
      e = dreamImgs[key] = { img: null, wait: [] };
      const im = new Image();
      im.onload = () => {
        e.img = im;
        const w = e.wait;
        e.wait = [];
        for (const f of w) f(im);
      };
      im.onerror = () => {
        console.warn('Lumen: failed to decode dreamtex', key);
      };
      im.src = DREAM[key];
    }
    if (e.img) cb(e.img);
    else e.wait.push(cb);
  }

  function preloadDreamTextures(): Promise<void> {
    const keys = Object.keys(DREAM);
    return Promise.all(
      keys.map(
        (k) =>
          new Promise<void>((resolve) => {
            if (dreamImgs[k]?.img) {
              resolve();
              return;
            }
            dreamImage(k, () => resolve());
          })
      )
    ).then(() => {});
  }

  function dreamTex(key: string, repeat = 1): DynamicTexture {
    // 512px canvas backed DynamicTexture ensures non-black immediate fallback and synchronous image blit once decoded
    const dt = new DynamicTexture(`dream_${key}`, 512, scene, true);
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = repeat;
    dt.vScale = repeat;
    dt.anisotropicFilteringLevel = 8;
    dt.gammaSpace = true;
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#8b9980';
    ctx.fillRect(0, 0, 512, 512);
    dt.update(true);

    dreamImage(key, (im) => {
      const sz = Math.min(1024, Math.max(im.naturalWidth || 512, 256));
      if (dt.getSize().width !== sz) dt.scaleTo(sz, sz);
      const c2 = dt.getContext() as unknown as CanvasRenderingContext2D;
      c2.drawImage(im, 0, 0, sz, sz);
      dt.update(true);
      (dt as any)._dreamLoaded = true;
    });
    return dt;
  }

  function dreamNormal(key: string, repeat = 1, strength = 2.5): DynamicTexture {
    const N = 256;
    const dt = new DynamicTexture(`dreamN_${key}`, N, scene, true);
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.uScale = repeat;
    dt.vScale = repeat;
    dt.gammaSpace = false;
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = 'rgb(128,128,255)';
    ctx.fillRect(0, 0, N, N);
    dt.update(true);

    const fill = (src: ImageData) => {
      const c2 = dt.getContext() as unknown as CanvasRenderingContext2D;
      c2.putImageData(src, 0, 0);
      dt.update(true);
      (dt as any)._dreamLoaded = true;
    };

    const ck = key + strength;
    if (normalCache[ck]) {
      if (normalCache[ck].data) fill(normalCache[ck].data!);
      else normalCache[ck].wait.push(fill);
      return dt;
    }
    normalCache[ck] = { wait: [fill] };

    dreamImage(key, (img) => {
      const off = document.createElement('canvas');
      off.width = off.height = N;
      const g = off.getContext('2d')!;
      g.drawImage(img, 0, 0, N, N);
      const d = g.getImageData(0, 0, N, N);
      const px = d.data;
      const L = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) {
        L[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
      }
      const l = (x: number, y: number) => L[((y + N) % N) * N + ((x + N) % N)];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const dx = (l(x + 1, y) - l(x - 1, y)) * strength;
          const dy = (l(x, y + 1) - l(x, y - 1)) * strength;
          const n = 1 / Math.hypot(dx, dy, 1);
          const i = (y * N + x) * 4;
          px[i] = (-dx * n * 0.5 + 0.5) * 255;
          px[i + 1] = (dy * n * 0.5 + 0.5) * 255;
          px[i + 2] = (n * 0.5 + 0.5) * 255;
          px[i + 3] = 255;
        }
      }
      normalCache[ck].data = d;
      for (const f of normalCache[ck].wait) f(d);
      normalCache[ck].wait = [];
    });
    return dt;
  }

  function glowTexture(): DynamicTexture {
    return canvasTex(
      128,
      (g, s) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.3, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, s, s);
      },
      1,
      false
    );
  }

  function ringTexture(): DynamicTexture {
    return canvasTex(
      128,
      (g, s) => {
        const c = s / 2;
        const gr = g.createRadialGradient(c, c, c * 0.25, c, c, c);
        gr.addColorStop(0, 'rgba(255,255,255,0.16)');
        gr.addColorStop(0.58, 'rgba(255,255,255,0.06)');
        gr.addColorStop(0.72, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.84, 'rgba(255,255,255,0.7)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, s, s);
      },
      1,
      false
    );
  }

  const baseGroundNoise = canvasTex(256, (g, s) => noiseFill(g, s, '#ffffff', 2600, 0.16, 3), 70);

  const tex: Record<string, DynamicTexture> = {
    leafDense: leafTexture(true),
    leafLight: leafTexture(false),
    bark: dreamTex('bark', 1),
    barkN: dreamNormal('bark', 1, 4),
    grass: canvasTex(256, (g, s) => {
      for (let i = 0; i < 70; i++) {
        const x = rr(10, s - 10);
        const h = rr(s * 0.45, s * 0.95);
        const lean = rr(-30, 30);
        g.fillStyle = `hsl(${rr(85, 120)},${rr(40, 60)}%,${rr(28, 48)}%)`;
        g.beginPath();
        g.moveTo(x - 4, s);
        g.quadraticCurveTo(x + lean * 0.3, s - h * 0.6, x + lean, s - h);
        g.quadraticCurveTo(x + lean * 0.3 + 2, s - h * 0.5, x + 4, s);
        g.fill();
      }
    }),
    groundNoise: baseGroundNoise,
    ground: dreamTex('ground_detail', 70),
    groundN: dreamNormal('ground_detail', 70, 3),
    plaster: canvasTex(256, (g, s) => noiseFill(g, s, '#e9dcc0', 2000, 0.07, 3), 1),
    stone: dreamTex('stone', 1),
    stoneN: dreamNormal('stone', 1, 4),
    moss: dreamTex('moss_soil', 70),
    mossN: dreamNormal('moss_soil', 70, 1.1),
    grassFull: dreamTex('grass', 70),
    grassFullN: dreamNormal('grass', 70, 3),
    crystal: dreamTex('crystal', 1),
    crystalN: dreamNormal('crystal', 1, 4),
    temple: dreamTex('temple_tile', 1),
    templeN: dreamNormal('temple_tile', 1, 4),
    cloudRock: dreamTex('cloud_rock', 1),
    cloudRockN: dreamNormal('cloud_rock', 1, 5),
    roof: canvasTex(
      256,
      (g, s) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, s, s);
        for (let row = 0; row < 16; row++) {
          for (let col = 0; col < 8; col++) {
            g.fillStyle = `rgba(0,0,0,${rr(0.05, 0.25)})`;
            g.fillRect(col * 32 + (row % 2) * 16, row * 16, 30, 3);
            g.fillStyle = `rgba(0,0,0,${rr(0, 0.12)})`;
            g.fillRect(col * 32 + (row % 2) * 16, row * 16 + 3, 30, 12);
          }
        }
      },
      3
    ),
    wood: canvasTex(
      128,
      (g, s) => {
        g.fillStyle = '#8a6440';
        g.fillRect(0, 0, s, s);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = `rgba(40,20,10,${rr(0.1, 0.4)})`;
          g.fillRect(0, rand() * s, s, rr(1, 3));
        }
      },
      1
    ),
    skyPano: dreamTex('sky_pano', 1),
  };

  tex.skyPano.wrapV = Texture.CLAMP_ADDRESSMODE;

  const glowTex = glowTexture();
  const ringTex = ringTexture();

  return {
    tex,
    glowTex,
    ringTex,
    canvasTex,
    noiseFill,
    dreamTex,
    dreamNormal,
    preloadDreamTextures,
  };
}
