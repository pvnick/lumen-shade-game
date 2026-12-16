# AGENTS.md — Lumen Engineering & Agent Handbook

This handbook defines the architecture, module map, non-negotiable invariants, and verification workflows for **Lumen** (`lumen-shade-game`). Read this before making code or content changes.

---

## 1. Architecture & Coordinate System

- **Stack**: **TypeScript** (`typescript` 5.9, `esbuild` bundler) + **Babylon.js 9.x** (`@babylonjs/core`, `@babylonjs/loaders`). All gameplay, rendering, physics, and puzzle code lives under `src/` and compiles into `game/`.
- **Coordinate System**: **Right-Handed Y-Up** (`scene.useRightHandedSystem = true` in `src/engine/babylon.ts`):
  - **`+Z`**: North (forward along the valley toward First Bloom)
  - **`+X`**: East (**screen-left** when facing North `+Z`)
  - **`-X`**: West (**screen-right** when facing North `+Z`)
  - **`+Y`**: Up
- **World Origin**: Level 1 (**First Light**, id `v7-first-light`) is placed at world origin `OX = 21000, OZ = 0` (`src/worlds/levels-v7.ts`). Local coordinates `(lx, lz)` map to world `(OX + lx, OZ + lz)` with `lz` spanning roughly `0..264` m.
  - Because `OX = 21000` is large, floating-point precision matters in shadow matrices, shaders, and world-space snapping — never use naive absolute rounding or low-precision world positions.

---

## 2. File Ownership & Module Map

| Path | Responsibility |
| --- | --- |
| `src/main.ts` | Main game loop, camera, input dispatch, HUD/prompts, Safe Reading Pause, `sunLight` texel snapping, `syncGroundShadeField()`, luminescence/burn/Sun-Mote rules, and `window.__game` test hooks. |
| `src/core/orbits.ts` | Pure deterministic sky/orbit math: `evalBinarySuns()` (Binary → Figure-8 → Eclipse C∞ blend) and `evalAntiWaveAt()` (traveling spatial Anti-Sun wavefront). |
| `src/core/solver.ts` | Deterministic level solvability checker (`solveLevel`, `naiveCheck`) over the level nav graph (`w.nav`), sun exposure, lamps, and gates. |
| `src/core/input.ts`, `math.ts`, `warn.ts`, `version.ts` | Key/action queue, math utilities, low-light warning helpers, version string. |
| `src/engine/babylon.ts` | Babylon Engine, Scene, Right-Handed camera (`camera.minZ = 0.35`), `DirectionalLight` shadow generator (`±58 m` ortho frustum), SSAO/post-processing, quality presets (`high`, `mobile`, `low`). |
| `src/engine/lighting.ts` | Sun exposure raycasting (`sunExposure`, `transmitList`) against `w.occ` occluders. |
| `src/engine/materials.ts` | Shared PBR/Standard material helpers and `WindMaterialPlugin` (foliage sway only). |
| `src/engine/tendrils.ts` | Living object-shadow creep (`createShadeTendrils`): GPU ground sheet shader + CPU active luminescence siphon/drain rooted strictly in real world objects (`w.shadeCasters` & `w.occ`). |
| `src/engine/foto.ts`, `physics.ts`, `sky.ts`, `particles.ts`, `geometry.ts`, `kit.ts`, `assets.ts`, `art-hooks.ts`, `textures.ts` | Foto character rig/animations, movement/jump/double-jump/sprint physics (Luminous Dash was removed in the phone pass; Sprint is the only burst move), dual-sun sky dome, particle systems, procedural geometry builders, world-building kit (`EngineKit`), GLB asset loader. |
| `src/v7/puzzles.ts` | Unified optical puzzle system (`createPuzzleSystem`): glowing ThinInstanced ground conduits, Trial Archways with Crystal Lock Orbs, rotatable Prism Mirrors with live volumetric Sun/Eclipse beams, Receptor Crystals, and sliding Shadow-Shutters. |
| `src/v7/movers.ts` | Moving walls, gates, and drifting clouds (`evalMotion`, `attachV7`, `makeExpAt`). |
| `src/v7/v7fx.ts` | Visual FX & `EvilTintMaterialPlugin` (ground shade field texture sampling, cloud shadows via `v7cloudOnly`, Anti-Sun wavefront tinting, Searing Burn scorch veins, lamp ward cutouts, Counter-Sun sky visuals). |
| `src/v7/terrain.ts`, `triggers.ts`, `zones.ts` | Heightmap terrain collision/queries (`groundAt`, `normalAt`, `inBounds`), tutorial triggers/events, zone evaluation. |
| `src/worlds/levels-v7.ts` | Level 1 (`L1_FIRST_LIGHT`) code: builds the def from `levels/first-light/level.json` (rules, switches, walls, movers, lamps, trials and triggers live there), the gate-line barriers, the tick, and the `w.nav` navigation graph. |
| `src/worlds/L1/first-light.world.ts` | Level 1 art assembly: 5-surface splat terrain, sculpted ThinInstanced 3D oaks & pink-flowering bushes, cottages/rocks/props, `w.shadeCasters` & `w.occ` registration, Sun-Motes, and stream/First Bloom visuals. |
| `src/worlds/L1/acts.ts` | Act lighting mood transitions. |
| `levels/first-light/` | Level 1 data: `level.json`, exact `heights.json`, preview `variants.json`. The only source of truth (the design repo's L1.json is not). Schema `src/levels/schema.ts`; see `docs/LEVEL_FORMAT.md`. |
| `src/worlds/flora.ts`, `dressing.ts`, `groundcover.ts`, `props.ts`, `skyline.ts`, `terrain-gen.ts` | Procedural 3D foliage, groundcover, rocks, cottages, and skyline meshes. |
| `src/audio/`, `src/ui/touch.ts`, `src/assets/dreamtex.ts`, `src/types/index.ts` | Music/SFX hooks, mobile touch controls, embedded WebP textures, shared TS types. |
| `game/` | Playable web root (`index.html`, `style.css`, `mobile.css`, static `assets/` & `audio/`, and **generated** bundles `main.js`, `orbits.js`, `version.js`, `warn.js`). |
| `scripts/` | `build.mjs` (`esbuild`), `dev.mjs` (live-reload server), `test-l1-regression.mjs`, `playtest.mjs`. |

---

## 3. Non-Negotiable Engineering & Design Invariants

### Toolchain & Repo Hygiene
1. **TypeScript + Babylon.js only**: Never reintroduce Three.js. Never hand-edit compiled bundles (`game/main.js`, `game/main.js.map`, `game/orbits.js`, `game/version.js`, `game/warn.js`); always edit `src/` and run `npm run build`.
2. **Keep `tsc --noEmit` green**: Every change must pass `npm run typecheck` with zero errors.

### Shading & Dual-Sun Physics Invariants
3. **Orthonormal Delta-Based Texel Snapping on `sunLight`**:
   - In `src/main.ts`, `sunLight` uses a `±58 m` orthographic shadow frustum (`SH = 58` in `src/engine/babylon.ts`) centered on Foto.
   - Because Level 1 sits at `OX = 21000`, light-space texel snapping MUST stay **delta-based** (`dR`, `dU` offsets added to `tgt`) along orthonormal light-right and light-up vectors. Do not revert to naive world-axis rounding or shrink the frustum below `±58 m` without verifying shadow stability across `z = 0..264`.
   - Every quality tier filters its sun shadow map with PCF (high 2048 + PCF high, phone 2048 + PCF medium, low 1024 + PCF low). Unfiltered maps stair-step and pop as the suns move.
4. **60 FPS Spatially-Culled Ground Shade Field + Traveling Wavefront Parity**:
   - `syncGroundShadeField()` in `src/main.ts` spatially culls `w.occ` around Foto (`54 × 54 m` field) and uploads live object/cloud shadow channels to `EvilTintMaterialPlugin` (`src/v7/v7fx.ts`).
   - The field is read with a 5-tap tent filter (`uWaveExtra.y` = 1/cells) so shade draws as a smooth soft-edged shape, never a cell grid. Visual only: drain stays CPU-side.
   - The GPU traveling violet Anti-Sun wavefront shader MUST match `evalAntiWaveAt()` (`src/core/orbits.ts`) **1:1** so what the player sees on the ground matches CPU drain/burn physics exactly.
5. **Clouds Projected Analytically (`v7cloudOnly`), Never via Directional Shadow Map**:
   - Cloud meshes use `cast: false` and are projected analytically per terrain height in `syncGroundShadeField()` (`out[2] = cNow`, sampled as `v7cloudOnly` in `EvilTintMaterialPlugin`), with a `+2.0 s` lookahead telegraph (`out[1]`). Do not attach high cloud meshes to `shadowGen`.
6. **Golden Lamps Are the ONLY Safe Sanctuaries**:
   - **No umbral walls** (`zones: []` in L1) and **no wall-occlusion "lee"** sheltering Foto from the Anti-Sun.
   - Under Anti-Sun dominance: open ground = manageable Anti-Sun Shade (`-14 * anti / s`); real object/cloud shadow = **Searing Shade Burn (~3× faster damage)** unless protected by a Sun-Mote burn shield (`1.4 s`) or standing inside a Golden Lamp.
7. **Creeping Object Shade Actively Drains Luminescence**:
   - In `src/engine/tendrils.ts`, lingering slowly near real object shadows grows tendrils toward Foto and applies `extraDrain` — overriding passive sunlight refill until Foto moves fast or sprints away (full-speed Sprint sheds creep), grabs a Sun-Mote, or enters a Golden Lamp. There is no Dash.
   - Slot locking (`slotKeys[0..3]`) prevents anchor popping; keep sources strictly bound to real physical casters (`w.shadeCasters` and `w.occ`).
8. **Continuous C∞ Orbit Morphing**:
   - `evalBinarySuns()` in `src/core/orbits.ts` uses a unified continuous orbital phase with smoothstep blend weights (`wFig8`, `wEcl`) across Acts (`Binary → Figure-8 → Eclipse`). Never introduce discontinuous phase jumps or shadow snaps when crossing Act boundaries.

### Puzzle, Controls & Tutorial Invariants
9. **Three Systematic Optical Trials (Original Terminology Only)**:
   - Use `createPuzzleSystem()` (`src/v7/puzzles.ts`) for all trial elements: glowing ground conduits, Trial Archways with Crystal Lock Orbs, rotatable Prism Mirrors (Golden Sunbeams also provide walkable light via `lightAt()`), Receptor Crystals, and sliding Shadow-Shutters (which sync live `BoxCollider` + `BoxOccluder`).
   - **Never reference copyrighted third-party game titles** anywhere in code, UI copy, comments, or documentation.
10. **Non-Modal Tutorial Hints (no pausing)**:
    - Paul's phone pass removed the modal tutorial box and the Safe Reading Pause: hints never freeze the clock, drain, or shade creep, and never need dismissing. `PromptController` (`src/v7/triggers.ts`) presents each zone / coach hint in one of three switchable styles (`?tutorial=a|b|c`, or the Feel Tuner): **a** a short in-world hint pinned over the spot it teaches that fades on its own (default), **b** a glowing guide ring + ghost demo at that spot (`src/engine/tutorial-guide.ts`, visual only) with a one-line subtitle, **c** minimal, a one-line hint only when the player seems stuck (no progress for 30 s or 2 deaths). Trigger prompts carry `short`, `at` and `demo`. `H` / tapping the objective re-shows the current tip. `__game.setForceReadingPause` survives only as a capture-tool freeze.
11. **Player Control Surface**:
    - **No `R` restart shortcut** and **no `O` orbit-switching shortcut** for players. Level restart lives inside the `L` menu; orbit patterns escalate automatically across Acts (`binaryPattern: 'auto'`). Programmatic orbit switching is test-hook only (`__game.setOrbitPattern(...)`).

### Visual & Performance Invariants
12. **Zero Z-Fighting**:
    - Keep `camera.minZ = 0.35` (`src/engine/babylon.ts`), apply `zOffset` on decals/conduits/shade sheets (`-2`), and inset overlapping beam/core meshes cleanly.
13. **ThinInstanced 3D Foliage & Proper Wind Scoping**:
    - Sculpted 3D oaks (bark + leaf canopy) and pink-flowering bushes MUST use Babylon ThinInstances (`thinInstanceSetBuffer`) for draw-call efficiency.
    - **Never attach `WindMaterialPlugin` to solid stone, rocks, walls, gates, or cottages** — foliage only.
14. **Zero Negative Lights**:
    - Never use negative-intensity `DirectionalLight`s for the Anti-Sun (causes WebGL/Babylon specular & PBR artifacts). All Anti-Sun darkness and scorch effects are handled via `EvilTintMaterialPlugin`, sky/fog uniforms, and `tendrils.ts`.
15. **Level 1 Side Fences Are Solid**:
    - `src/worlds/L1/l1-fence.ts` builds the brown fence 0.16 m outside the east and west chains of `L1_WALKABLE_POLY`, plus a 40 m tall thin collider per run (`occlude:false`, `noCam:true`). The fence casts no sun shadow because it is not a shade occluder. If the walkable polygon changes, the fence follows it. `npm run test:fence` (in verify) must stay at 0 escapes / perches / softlocks.

---

## 4. Build, Dev Server & Verification Commands

```bash
# 1. Type-check TypeScript (strict, zero errors required)
npm run typecheck

# 2. Build bundles into game/
npm run build
# (or minified release bundle)
npm run build:release

# 3. Live-reload development server at http://localhost:8765/
npm run serve
```

### Headless Chromium Verification

Always run headless Chromium with writable `/tmp/ch` XDG directories (prevents sandbox/profile permission failures in CI or restricted shells):

```bash
# Comprehensive Level 1 regression suite (boot, shading/burn, tendrils, reading pause,
# all 3 Optical Trials, quality presets, audio hooks, zero console/page errors)
XDG_CONFIG_HOME=/tmp/ch XDG_CACHE_HOME=/tmp/ch node scripts/test-l1-regression.mjs

# End-to-end playtest + solver margin=25 verification + screenshot capture (/tmp/lumen-babylon-shots/)
XDG_CONFIG_HOME=/tmp/ch XDG_CACHE_HOME=/tmp/ch node scripts/playtest.mjs
```

Both scripts spin up their own ephemeral local HTTP server on `127.0.0.1:0` and exit non-zero on any failed assertion.
