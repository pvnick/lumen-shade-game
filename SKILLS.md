# SKILLS.md — Lumen Reusable Agent Playbooks

Practical, step-by-step playbooks for common engineering, art, puzzle, and QA tasks in **Lumen** (`lumen-shade-game`). Follow `AGENTS.md` invariants alongside every playbook below.

---

## Skill 1: Playtesting & Visual Screenshot Verification

**When to use**: After any visual, shader, lighting, camera, HUD, or layout change.

### Headless Chromium Setup
Launch `puppeteer-core` with SwiftShader WebGL flags and isolated temp profile/XDG paths:
- Environment: `XDG_CONFIG_HOME=/tmp/ch XDG_CACHE_HOME=/tmp/ch`
- Executable: `process.env.CHROME_PATH || '/usr/bin/chromium'` (fallback `/usr/bin/google-chrome`)
- Chromium args:
  ```js
  [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-crash-reporter',
    '--user-data-dir=/tmp/ch-prof-verify',
  ]
  ```
- Serve `game/` via an ephemeral `http.createServer` bound to `127.0.0.1` port `0` (mirroring `scripts/playtest.mjs`).

### Useful URL Query Modes & `window.__game` Hooks
- Default URL (`/`) — normal `requestAnimationFrame` loop; `__game.step` and `__game.renderOnce` are intentionally absent.
- `?fast=1&norender=1` — deterministic headless stepping without continuous rAF rendering:
  - `__game.enter(1)` — enter Level 1 (`v7-first-light`) immediately with intro card hidden.
  - `__game.teleport(OX + lx, __game.groundAt(OX + lx, OZ + lz), OZ + lz)` — position Foto anywhere in the valley (`OX = 21000, OZ = 0`).
  - `__game.setTime(f)` or `__game.clockT = sec` — set time of day (`DAY = 160`).
  - `__game.setOrbitPattern('binary' | 'figure8' | 'eclipse' | 'auto')` — force an orbital phase for testing.
  - `__game.step(1 / 60, n)` — advance physics, sky, shade field, tendrils, and puzzles deterministically.
  - `__game.renderOnce({ lift?, look? })` — force `syncGroundShadeField(true)` and render a single crisp frame for `page.screenshot(...)`.
  - `__game.yaw`, `__game.pitch`, `__game.dist` — aim the camera cleanly for inspection shots.
  - `__game.puzzles`, `__game.rotateMirror(id)`, `__game.toggleShutter(id)` — inspect or manipulate Optical Trials.
  - `__game.info()` — verify mesh counts, occluder counts, draw calls, and triangle counts.

### Visual Inspection Checklist
When viewing captured screenshots (e.g., `/tmp/lumen-babylon-shots/`):
1. **Zero console/page errors** (`pageerror`, `console.error`).
2. **Sightlines**: Dawn Shrine spawn, Trial Archways (`I`, `II`, `III`), and First Bloom are framed cleanly without trees/bushes clipping the central path.
3. **Shadows & Ground Shade**: Crisp directional shadows with zero peter-panning or swimming; soft drifting cloud shadows (`v7cloudOnly`); glowing crimson-violet burn veins visible on shadowed ground during Anti-Sun dominance.
4. **Zero Z-Fighting**: No flickering decals, conduits, water planes, or shutter slabs.
5. **HUD Clarity**: Luminescence bar, sundial, objective tracker, and tutorial cards (`Safe Reading Pause` banner) remain legible and unobstructed at `1280×720` and mobile viewports.

---

## Skill 2: Shading & Dual-Sun Physics Tuning

**When to use**: Adjusting shadow frustums, ground shade field rendering, Anti-Sun burn thresholds, cloud projection, or creeping shade tendrils.

### Key Files
- `src/main.ts` (`sunLight` orthonormal texel snapping, `syncGroundShadeField`, drain/burn math)
- `src/core/orbits.ts` (`evalBinarySuns`, `evalAntiWaveAt`)
- `src/engine/lighting.ts` (`sunExposure`, `transmitList`)
- `src/engine/tendrils.ts` (`createShadeTendrils`)
- `src/v7/v7fx.ts` (`EvilTintMaterialPlugin`)

### Verification Procedure
1. **Shadow-Map Coverage & Precision (`fotoInShadowNDC`)**:
   - Project Foto's world position through `babylon.shadowGen.getTransformMatrix()` and verify NDC stays well within `[-1, 1]` with `±58 m` frustum across `z = 0..264` at `OX = 21000`.
   - Step Foto slowly across several meters and verify shadow edges do not crawl (delta-based orthonormal `dR`/`dU` texel snapping intact).
2. **Visual-vs-Physics Luminance Parity**:
   - Sample ground pixels in screenshots vs. `__game.expAt(x, y, z)` and `__game.v7.evalRate(x, y, z)`.
   - Verify sunlit ground (`exp > 0.62`) looks bright golden, object shade (`exp <= 0.52`) looks dark, and under Anti-Sun (`anti > 0.26`):
     - Open ground drains at manageable Anti-Sun Shade rate (`-14 * anti / s`).
     - Object/cloud shade triggers **Searing Burn** (`~3×` faster: `-(shade + 27 * anti) / s`) unless `burnShieldT > 0` or inside a Lamp.
3. **Traveling Wavefront Continuity**:
   - Confirm `EvilTintMaterialPlugin`'s GLSL wavefront math stays identical to `evalAntiWaveAt()` (`waveK`, `phase`, `sweepDir`, `wFig8`, `wEcl` passed via `v7EvilTint.setWave(...)`).
   - Walk across Act boundaries (`progress` ~`0.34` and `0.72`) and confirm zero sun teleportation or shadow snaps.
4. **Cloud Shadow Alignment**:
   - Verify drifting cloud ground shadows match `evalMotion(m.motion, clockT)` analytically in `syncGroundShadeField()`, and `+2.0 s` telegraph previews appear ahead of moving clouds.
5. **Creeping Tendril Drain**:
   - Stand still beside a wall/tree shadow in bright sunlight (`__game.step(1/60, 180)`): `__game.tendrilCreep` must rise and drain `__game.meter` even in sun.
   - Trigger `__game.dash()` or enter a Golden Lamp: `__game.tendrilCreep` must snap down cleanly.

---

## Skill 3: Authoring Optical Trials & Puzzles

**When to use**: Adding, tuning, or debugging an Optical Trial (conduits, gate lock orbs, Prism Mirrors, Receptor Crystals, Shadow-Shutters, or bells).

### Key Files
- `src/v7/puzzles.ts` (`createPuzzleSystem`, `PuzzleTrialSpec`)
- `src/worlds/levels-v7.ts` (`L1_FIRST_LIGHT`: `swInit`, `movers`, `L1_TRIALS`, `w.nav`, `triggers`)
- `src/core/solver.ts` (`solveLevel`, `naiveCheck`)

### Step-by-Step Workflow
1. **Reserve Switch Indices (`swInit`)**:
   - Assign dedicated indices in `swInit` for every receptor, shutter lever, and bell. Document each index in the comment block above `swInit`.
   - Wire the gate mover's `trigger` (`{ sw }` or `{ allSw: [...] }`) in `movers[]` to the exact lock-orb switches.
2. **Define the `PuzzleTrialSpec` in `L1_TRIALS`**:
   - **Gate**: Set `trialNum`, `lx`, `lz`, `width`, `height`, and `orbs` (`polarity: 'sun' | 'eclipse'`, `swIdx`).
   - **Receptors**: Place `lx`, `lz`, `polarity`, `swIdx`, optional `hoodOpenDir` (`'+x' | '-x' | '+z' | '-z'` to visually explain why overhead sun cannot hit it), and `conduitPoints` tracing cleanly to the gate orb.
   - **Mirrors**: Set `polarity` (`'sun'` fires in sunlight when `antiShade < 0.50`; `'eclipse'` fires when `antiShade > 0.30`), discrete `yawAngles`, `initialIdx !== solutionIdx`, `solutionIdx` pointing straight at `targetReceptorId`, and `maxRange`.
   - **Shadow-Shutters**: Set closed position `(lx, lz)`, dimensions `(w, h, d)`, `slideOffset`, lever `(leverLx, leverLz)`, and `conduitPoints`. `createPuzzleSystem` automatically registers and syncs live `BoxCollider` + `BoxOccluder` + beam ray-AABB blocking.
3. **Ensure a Golden Lamp Guards the Courtyard**:
   - Place a Golden Lamp near each trial entrance so the player can safely observe conduits, wait (`E`) for the right sun phase, and rekindle cleanly on failure.
4. **Update the Navigation Graph (`w.nav`)**:
   - Add anchor nodes for every lever, mirror, bell, and gate endpoint (`{ act: { sw, kind: 'set', v: 1, label } }`), plus gated edges matching the exact required switches.
5. **Verify Solvability & Regression**:
   - Run `solveLevel` via `__game.solve(1, { margin: 25 })` (covered by `scripts/playtest.mjs`) and confirm `ok === true` with healthy luminescence margin (`>= 25`), while naive rushing fails.
   - Add or update assertions in `scripts/test-l1-regression.mjs` testing blocked beam → shutter opened → aligned beam → orb locked → gate open.

---

## Skill 4: Adding 3D Flora, Props & Landmarks

**When to use**: Placing new trees, flowering bushes, rocks, cottages, ruins, or decorative props in Level 1.

### Key Files
- `src/worlds/L1/first-light.world.ts`
- `src/worlds/flora.ts`, `props.ts`, `dressing.ts`, `groundcover.ts`

### Checklist
1. **Batch Repeated Geometry with ThinInstances**:
   - Build one shared mesh per material/part (e.g., oak bark, oak canopy, bush foliage, pink blossoms) and populate transforms via `mesh.thinInstanceSetBuffer('matrix', ...)`. Keep draw calls low (`__game.info().calls`).
2. **Register Dual-Layer Shadow & Physics Data**:
   - **Visual shadows**: Register shadow-casting meshes with `K.addShadowCaster(mesh, false)` (skip tiny grass tufts and high clouds).
   - **Gameplay shade & tendrils**: Push every substantial shadow-casting prop to `w.shadeCasters` (`{ x, z, r, h, kind }`) AND add matching analytical occluders to `w.occ` (`type: 'sph'` for trees/bushes, `type: 'box'` for solid walls/structures). Without both, visual shadows and CPU burn/tendril physics will diverge!
   - **Solid collisions**: Add `K.colBox(...)` or `w.cyls.push(...)` for impassable props and update `segBlocker` in `src/worlds/levels-v7.ts` if it sits near walkable paths.
3. **Wind & Material Safety**:
   - Apply `WindMaterialPlugin` **only** to foliage/grass/blossom materials — never stone, wood architecture, rocks, or gates.
   - Keep `zOffset` clean and avoid coplanar faces to prevent z-fighting.
4. **Protect Central Sightlines & Trial Lanes**:
   - Keep the central valley corridor (`|lx| < 3.5`), jump landing pads, Prism Mirror beam paths, and Golden Lamp rings completely free of obstructing trunks or overhanging bushes.

---

## Skill 5: Release & Regression Checklist

Run this exact sequence before committing or pushing to `origin/main`:

```bash
# 1. Strict TypeScript check
npm run typecheck

# 2. Rebuild compiled bundles in game/
npm run build

# 3. Run full Level 1 headless regression suite
XDG_CONFIG_HOME=/tmp/ch XDG_CACHE_HOME=/tmp/ch node scripts/test-l1-regression.mjs

# 4. Run full end-to-end playtest + solver margin=25 + screenshot suite
XDG_CONFIG_HOME=/tmp/ch XDG_CACHE_HOME=/tmp/ch node scripts/playtest.mjs

# 5. Inspect git status & diff for hygiene
git status -s
```

### Pre-Push Verification Gates
- [ ] `npm run typecheck` exits `0`.
- [ ] `npm run build` succeeds and `game/` bundles are in sync with `src/`.
- [ ] `test-l1-regression.mjs` reports `0` failures and `0` console/page errors.
- [ ] `playtest.mjs` reports `0` failures, `solve(1, { margin: 25 }).ok === true`, and fresh screenshots in `/tmp/lumen-babylon-shots/` visually check out.
- [ ] No temporary files, screenshots, or browser profiles committed into the repo.
- [ ] Zero references to Three.js, removed legacy concepts (umbral walls, wall-lee, `R` restart, `O` orbit), or copyrighted third-party titles.
