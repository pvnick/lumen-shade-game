# Lumen Worlds — Engine & Coder Integration Guide (`L1` Grounded Vertical Slice)

This document gives the exact copy locations, ES module API, call order, heightfield/triangulation contract, and quality budgets for integrating grounded **Level 1 ("First Light")** against LD's final `/workspace/lumen-worlds-specs/L1.json` (`CODER-L1.md` + `ART-L1.md`).

All modules are dependency-free ES modules that take `THREE` as a parameter (compatible with the game's bundled three.js r170, no npm dependencies).

---

## Quick start for Coder (v7-terrain dda750f)

```
cd <repo>   # on v7-terrain
cp art/worlds/dressing.js art/worlds/groundcover.js art/worlds/skyline.js game/assets/worlds/
cp art/worlds/L1/first-light.world.js game/assets/worlds/L1/
git apply art/worlds/patches/v7t-hud.patch      # CSS only, appends to game/mobile.css
```
Changes vs art 7b23580 (what you integrated): `dressing.js` (cottage palette converted sRGB->linear: Low/Mobile roofs are terracotta, walls 164-174 grey instead of 195-207), `first-light.world.js` (First Bloom ray scales with camera distance so the beacon reads from spawn; no extra draw calls), `patches/v7t-hud.patch`. `terrain-gen.js`, `acts.js`, `groundcover.js`, `skyline.js`, `L1-data.js` are unchanged. Nothing in `patches/obsolete/` should be applied.

## 1. File Copy Locations (into `game/`)

Copy these files into `game/assets/worlds/` (preserving relative paths so `first-light.world.js` imports work unchanged):

| Source on branch `art` | Destination in `game/` | Size |
|---|---|---|
| `art/terrain/terrain-gen.js` | `game/assets/terrain/terrain-gen.js` *(or adjust relative import to `assets/worlds/terrain-gen.js`)* | ~42 KB |
| `art/worlds/groundcover.js` | `game/assets/worlds/groundcover.js` | ~14 KB |
| `art/worlds/skyline.js` | `game/assets/worlds/skyline.js` | ~8 KB |
| `art/worlds/dressing.js` | `game/assets/worlds/dressing.js` | ~10 KB |
| `art/worlds/L1/acts.js` | `game/assets/worlds/L1/acts.js` | ~12 KB |
| `art/worlds/L1/first-light.world.js` | `game/assets/worlds/L1/first-light.world.js` | ~18 KB |
| `art/worlds/L1/L1-data.js` | `game/assets/worlds/L1/L1-data.js` *(bundled copy of `L1.json`)* | ~48 KB |
| `art/terrain/web/tex/*.webp` (5 files) | `game/assets/worlds/tex/*.webp` | **101 KB total** |

> **Asset Size & Cloudflare Worker Budget:** Total added web payload is **~0.25 MB** (all 5 WebP textures combined = 101 KB; largest single file is `meadow_grass.webp` at 30 KB — well under the 2.5 MB per-asset cap). **No new Cloudflare Worker split is needed.**

---

## 2. Heightfield Schema & Exact Triangulation Contract

### Schema Compatibility (`normalizeTerrain`)
`L1.json` stores `terrain` with local origin `[-40, -10]`, metre extents `size: [80, 280]`, `res: 2`, `nX: 41`, `nZ: 141`, `heights` (`5,781` floats), and `surface: "grass"`.
`terrainFromSpec(l1Spec, 'dawn-meadow')` calls `normalizeTerrain(l1Spec.terrain, l1Spec.origin)` which:
- Keeps `heights` **bit-identical** (`Float32Array(5781)`, zero height edits, zero Y offset on the visual mesh).
- Converts to world-space `origin: [20960, -10]`, cell counts `size: [40, 140]`, `res: 2`, and derives a 5-surface `Uint8Array(5600)` splat map (`0=meadow_grass`, `1=meadow_path`, `2=path_flagstone`, `3=bank_earth`, `4=moss_clover`).
- Attaches convenience methods directly onto `terrain`:
  - `terrain.groundAt(wx, wz)` — exact visual-mesh height at world `(wx, wz)`
  - `terrain.groundAtBilinear(wx, wz)` — bilinear reference sampler
  - `terrain.normalAt(wx, wz, out?)` — unit triangle normal
  - `terrain.surfaceAt(wx, wz)` — surface id `0..4`

### Triangulation Diagonal (`v00 -> v11`)
Every heightfield cell `(ix, iz)` with corners `v00=(ix,iz)`, `v10=(ix+1,iz)`, `v01=(ix,iz+1)`, `v11=(ix+1,iz+1)` is split along the **`v00 -> v11` diagonal** (CCW, Y-up):
- **Tri A (`fz >= fx`):** `(v00, v01, v11)` -> `h = h00 + (h11 - h01) * fx + (h01 - h00) * fz`
- **Tri B (`fx >  fz`):** `(v00, v11, v10)` -> `h = h00 + (h10 - h00) * fx + (h11 - h10) * fz`

> **Coder note on bilinear vs `v00 -> v11`:** On all flat basins and axis-aligned ramps in `L1.json`, bilinear and `v00 -> v11` are mathematically identical. On twisted step corners (e.g., where the Bloom Knoll east ramp meets the `z = 246` step), bilinear diverges from the mesh by up to `0.51 m` at cell center. Using `w.terrain.groundAt(x, z)` (the exact `v00 -> v11` formula above — same cost as bilinear) guarantees **0.000 m** agreement between visual ground, player feet, snapped props, and `groundAt + 0.08` zone decals.

---

## 3. Exact Call Order in `levels-v7.js` & `main.js`

### Step A — Level Build (`levels-v7.js`)
1. Call `terrainFromSpec(L1_SPEC, 'dawn-meadow')` (or let `buildFirstLightWorld(K, w, B, { l1Spec })` do it) **before** placing lamps, interactables, walls, or zones so `w.terrain.groundAt(x, z)` is available immediately.
2. Snap gameplay objects to `w.terrain.groundAt(wx, wz)`:
   - `startLamp`, `lamps[]`, `acts[]`: `y = w.terrain.groundAt(OX + x, OZ + z)`
   - `walls[]`: snap to `groundAt` when `y` omitted, **EXCEPT** `westEscarpment` which is embedded inside the west ridge at `y = 1.0` (`h = 12.0`, matching `L1.md` line 78 so it doesn't poke 12 m above the hill!).
   - `zones[]` (`umbralBand` / `tintMesh` decals): set `visY = w.terrain.groundAt(OX + x, OZ + z) + 0.08` (`CODER-L1.md` §1).
3. **Do NOT add the visual terrain mesh to `w.boxes` or `w.occ`.** Visual terrain is render-only (`castShadow = false`, `receiveShadow = true`). Remove/hide legacy flat `floorGeos` boxes for L1.
4. **CRITICAL — Evil-Sun Ground Tint (`v7fx.evilTint`):**
   `buildFirstLightWorld` creates `groundMat = makeGroundMaterial(THREE, groundTex, L1_BIOME, quality)` and immediately passes it to:
   ```js
   if (K.v7EvilTint) K.v7EvilTint.patch(groundMat);
   ```
   `makeGroundMaterial` chains `onBeforeCompile` and sets a unique `customProgramCacheKey`, so `K.v7EvilTint.patch(groundMat)` composes cleanly on top of the 5-surface splat + slope-aware normal shader on **High, Mobile, and Low**.

### Step B — Engine Ground Collision (`main.js:findGround`)
In `findGround(x, z, maxY)`, seed `g` from `W.terrain.groundAt(x, z)` before testing `boxes`/`ramps`/`cyls`:
```js
let g = W.floorY, surf = null;
if (W.terrain && W.terrain.groundAt) {
  const th = W.terrain.groundAt(x, z);
  if (th <= maxY + 0.35 && th > g) {
    g = th;
    const sid = W.terrain.surfaceAt ? W.terrain.surfaceAt(x, z) : 0;
    surf = sid === 2 ? 'stone' : sid === 1 ? 'dirt' : 'grass';
  }
}
```
Walkable slope rejection (`slope > 22°`, `|∇h| > 0.404` per `CODER-L1.md` §3) uses `W.terrain.normalAt(x, z)` (`ny < Math.cos(22 * Math.PI / 180)`).

### Step C — Per-Frame Tick & Sky/Act Timeline (`levels-v7.js` + `main.js`)
1. In `L1_FIRST_LIGHT.tick(w, K, dt, t)`:
   ```js
   if (w._groundedWorld) w._groundedWorld.tick(dt, t);
   ```
2. In `main.js:updateSky()` (after base sky/fog/hemi/sun + `v7fx.liftShade` run):
   ```js
   if (W._groundedWorld && W._groundedWorld.applySky) {
     W._groundedWorld.applySky({
       skyU, fog: scene.fog, hemi, sun,
       counterSun: v7CounterSun,
       checkpoint,
       dayFrac: clockT / DAY,
       goalReached: !!w._goalReached,
     });
   }
   ```
3. Expose `get rawQuality() { return quality; }` on `K` so groundcover/dressing distinguish `'mobile'` vs `'low'` vs `'high'`.

---

## 4. Quality Branches & Performance Budget (measured)

Whole-scene L1 start view, 844x390, `?capture&q=<preset>`, script `art/worlds/tools/perf_after.mjs`, on v7-terrain 0a1ab7b:

| | Low | Mobile | High |
|---|---|---|---|
| v7-terrain 0a1ab7b as-is (Coder's copies of our modules) | 78 calls / 120,561 tris | 94 / 128,912 | 107 / 257,358 |
| 0a1ab7b + art modules at this commit + v7t-grade-blackfloor | **63 / 127,013** | **79 / 136,084** | **96 / 258,892** |
| Original release-v7 L1 (before) | 42 / 43,970 | 42 / 43,970 | 58 / 54,015 |

Our modules alone (Neon's visibility-toggle audit at aa412ae): Low 12 calls / 90.9k tris, Mobile 13 / 99.9k, High 24 / 208.1k. Terrain 1 call + skirt 1 call + skyline 1 call + ground cover 1-2 (High 5) + merged dressing 4 (rocks 1, oaks 2, cottages 1) + beacon 1. Tris are about +6.5k on Low vs Coder's current copy because the merged dressing keeps full geometry; calls are -15. Not re-measured: greyscale tiers on the merged tree (last measured at 4ab8027, see section 5).

## 5. Slope-Aware Shading & Greyscale Tier Contract (Measured on `v7-terrain`)

- `makeGroundMaterial` blends the terrain shading normal toward world-UP (`slopeFlatWalk = 0.78` for slopes `≤ 35°`, easing to `0.48` on steep cliff walls) and applies triplanar/side-projected UVs on steep banks (`bank_earth.webp`) so vertical cuts never stretch.
- `acts.js` compensates `hemiMul` on `mobile`/`high` (where `main.js` `GradeShader` adds mid-shadow purple lift) and `art/worlds/patches/v7t-grade-blackfloor.patch` (1-line `GradeShader` hunk: `smoothstep(0.03, 0.16, l)`) keeps near-black umbral walls from getting lifted to purple-grey `22–40` on Mobile.
- **Measured real-game tiers (`v7t-run`, ACES, all 3 acts, `grey_probe_l1.py`):**
  - **Sunlit flat ground:** `165.1–179.3 / 255` (Low), `165.6–186.3 / 255` (Mobile).
  - **Sunlit sloped bank (15°–25°):** `141.8–178.3 / 255` (Low), `155.8–171.1 / 255` (Mobile).
  - **Ordinary shade (all 3 acts):** Act 1 `56.4 / 56.0`, Act 2 `52.6 / 55.5`, Act 3 `50.8 / 54.3` (Low / Mobile — every act squarely inside **50–60**).
  - **Umbral `W` walls (opaque slab interior, tight 5×5):** Low `1–3`, Mobile `4–8` (darkest 5×5 nearby `1–2`). The designed violet-white rim is ~150–180. A 9×9 (`r=4`) box on the default downward shots reads Low `12–13` / Mobile `24–31` — that is rim + ground bleed, not a lifted face. The slab is only 0.20 m tall (`zones.js` `_terrainY`: `visY-0.08`, `h=0.20`) and often ~10 px on screen; the 1.5 m veil on the edges is a translucent curtain and is *not* supposed to be near-black. See `LOG.md` 07:40 ET.
  - **Live `v7fx.evilTint` on grounded terrain (Act 3):** `+50..+56` red-violet index swing vs sunlit grass (`rv = +30.0` Low, `+27.0` Mobile vs grass `-20..-29`).

---

## 6. Ready Patches

- `art/worlds/patches/L1-grounded.patch`: Unified diff against `release-v7` `game/levels-v7.js` and `game/main.js` wiring `L1.json` grounded terrain, `groundAt`, `first-light.world.js`, and `acts.js`.
- `art/worlds/patches/L1-hud.patch`: CSS-only mobile/desktop readability patch against `game/style.css` and `game/mobile.css` (zero game-logic changes).

## 7. L1 props + suns on `l1-orbit` 7714cb6 (2026-12-02)
Source of truth: LD `ORBIT-L1.md` @ `design/levels` de6e298, Art section. Coder steps, in order:
1. Apply `patches/l1-orbit-7714cb6/0001..0004` with `git am`. Each passes `git apply --check` on 7714cb6, and together they PASS `tests/orbit-sky.mjs` and `tests/movers.mjs`. Patch 0003 already copies the pack into `game/assets/packs/`, adds the 7 names to `PACK_NAMES`, and places `suns.js` / `props.js` in `game/assets/worlds/`.
2. If you integrate by hand instead, copy:
   - `packs/L1/*.glb` → `game/assets/packs/`, and add `'Gate_Pasture', 'Gate_Sluice', 'Cloud_Puff', 'Fence_Meadow', 'Log_Oak', 'Hedge_Row', 'Cloud_Bank'` to `PACK_NAMES`.
   - `suns.js`, `props.js` → `game/assets/worlds/`.
   - `L1/first-light.world.js` → `game/assets/worlds/L1/`. This is a 3-way merge of Coder's 7714cb6 version: `artSwapName` and `antiSun` are kept.
3. To regenerate the pack, run `node art/worlds/tools/export_l1_props.mjs game/vendor/three.module.js art/worlds/packs/L1`. It writes the GLBs and `models.json` (tris and bounds).

Model axes: +Y up, in metres, origin at the ground contact (the footprint centre at y = 0; clouds are centred). Walls, fences, logs and hedges run along +Z; gates span X. Yaw 0 = the hooks' slot frame. The full table is in `patches/l1-orbit-7714cb6/README.md`.

Measured with headless swiftshader at 844×390. Calls are before → after; tris are 7714cb6 → 7714cb6 + 0001–0004.

| View | Low calls | Low tris | Mobile calls | Mobile tris | High calls | High tris |
|---|---|---|---|---|---|---|
| start | 87 → 87 | 104,259 → 112,897 (+8.3%) | 103 → 103 | 113,330 → 125,942 (+11.1%) | 120 → 120 | 223,350 → 255,532 (+14.4%) |
| gate | 71 → 71 | 101,873 → 110,511 (+8.5%) | 87 → 87 | 110,944 → 123,556 (+11.4%) | 104 → 104 | 220,964 → 253,146 (+14.6%) |
| sky act 1 | 28 → 27 | 95,241 → 103,343 | 44 → 43 | 104,312 → 116,388 | 62 → 60 | 214,344 → 245,978 |
| sky act 2 | 48 → 47 | 90,217 → 98,179 | 64 → 63 | 99,288 → 111,224 | 81 → 79 | 212,114 → 243,472 |
| sky act 3 | 53 → 52 | 90,683 → 98,785 | 69 → 68 | 99,754 → 111,830 | 88 → 86 | 212,958 → 244,592 |

- No view gains a draw call; the 16 close-ups are equal or −1.
- Pack payload is 545 KB over 7 files; the largest is Cloud_Bank at 210 KB.
- Water surfaces on the brook and sluice are dressing only: 1 call, no walls.
- Shots are in `preview/props-suns/{before,after}/` (start, gate, sky act 1/2/3 × Low/Mobile/High) and `.../close/` (brook, sluice gate, Act 3 floor, fence, log, hedges, ink pit, spine, sluice, latch). The contact sheet is `preview/props-suns/contact_before_after.jpg` and the numbers are in `perf.json`.
