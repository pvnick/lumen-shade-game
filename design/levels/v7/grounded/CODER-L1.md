# CODER-L1 — First Light greybox (engine needs and exact data)

Level Designer greybox for the only geometry rebuild tonight. Machine-readable copy: `/workspace/lumen-worlds-specs/L1.json` (also `design/levels/v7/grounded/L1.json`). Terrain uses Coder's schema `terrain: { origin, size, res: 2, heights, surface }` plus `bounds`. Heights in the JSON were generated from the function below (5,781 vertices).

Fairness locked: `drainMul` 1.5, shade 14, evil 40, telegraphs 2.75 s, `startF` 0.08, start inside the Dawn Shrine ring at offset `[1.4, 0.4]` (local `(1.4, 10.4)`, dist ≤ 1.5 m), min light ≥ 31 on high / mobile / low, 0 soft-locks, rushing and sprint-rush fail because of the three puzzles (teaching stays forgiving), same light samples on every preset. Patch 2 data is in `L1.json` and in the pasteable block below; see `CHANGES-L1.md` for the old→new list. The L1 three-body orbit (Dawn Hearth and the Western Gaze) is in `ORBIT-L1.md` — keep it as data on `def.suns` / rooms / events / marks; do not retune the Act 3 windows.

### Engine Needs Beyond Promised Terrain Schema
1. **`groundAt(x, z)` in `findGround`, `expAt`, `sunExposure`, `evilAt`, `startLamp`, and `solver.js`:**
   - Wire `w.terrain.groundAt(x, z)` (bilinear interpolation over `heights`) into `K.findGround(x, z, maxY)` as the base height before `boxes`/`ramps`/`cyls`.
   - Snap `lamp`, `inter`, `walls` (when `y` omitted), and `startLamp` via `groundAt(x, z)`. Evaluate `startCheck` distance in 3D after snapping both lamp and spawn to `groundAt` (`dist ≤ 1.5 m`).
   - Evaluate `zones` visual decals (`v7fx.umbralBand` / `tintMesh`) at `groundAt(x, z) + 0.08` so umbral bands and red-violet burn tints drape cleanly over slopes without Z-fighting.
2. **Jump Edges & `STEP = 0.5` in `main.js` and `solver.js`:**
   - `main.js:1515` has `const STEP = 0.5`, which auto-steps up `≤ 0.5 m` ledges. Keep jump obstacles at `0.8 m` step / `2.0–2.2 m` creek gap (well within single-jump `1.40 m` peak, `3.83 m` reach).
   - Add `e.kind === 'jump'` in `solver.js:traverse`: arc sample `y = lerp(A[1], B[1], u) + 4 * 0.9 * u * (1 - u)` over `dt = Math.max(0.65, L / SPEED)` (3–4 samples) so solver checks mid-air exposure and requires jump clearance over creeks/logs.
3. **Cliff Lips & Slope Clamping (`≤ 20°`):**
   - Reject terrain movement onto faces with `slope > 22°` (`|∇h| > 0.404`) via a slide vector in `updatePlayer`, and place `0.5 m` bevelled curb strips along `edgeMarkers` so cliff lips are physically crisp without invisible walls.
4. **Low-Preset Occluder & Sample Parity:**
   - Keep `sunExposure` on 6-point `SAMPLES` and `evilAt(p, false)` on `SAMPLES_HIGH` across High, Mobile, and Low (already in `main.js:1252`, `movers.js:2043`).
   - Enforce `placeArt(..., { cast: false })` on all kit props so `w.occ` contains ONLY gameplay occluders (`def.walls`, `def.movers` clouds/gates, `def.zones`, `def.suns`) on every preset.
5. **Narrative Trigger Hooks (`def.events` + existing `rooms` & `audio-hooks.js`):**
   - Reuse existing `def.rooms[].counterSunMode` (`'faint' | 'smudge' | 'full'`, or `'hidden'` if a later level wants no disc), `def.marks`, and `audio-hooks.js` (`setGaze`, `setBurning`, `setUmbral`, `onLampArrive`, `onLevelResolved`).
   - Add lightweight one-shot **`def.events`** array evaluated in `tick(w, K, dt, t)`:
     ```js
     // { id, once: true, when: { f?, zMin?, lamp?, goal? }, fx: { skyTint?, fogColor?, birds?, dread?, counterSunMode?, bloomPulse? } }
     ```
   - Add 3 tiny hooks to `audio-hooks.js` / `audio.js`: `setAmbienceGain(level, fadeSec)` (cuts meadow birds to `0` in `1.5 s`), `setDreadMotif(level, fadeSec)` (fades low detuned dread bed `0..1`), and `onRelightResolve()` (warm bloom chord over lingering quiet drone).

6. **Camera must ignore lamp and shrine colliders** (`main.js` live box ray ~3254 and `captureCamDist`):
   - Skip `colCyl` on `Lamp_Post` (`r = 0.18`) and `Lamp_Shrine` (`r = 0.85`), and mesh-raycasts of those art meshes, in both the live camera and `?capture`. Extend the existing box `noCam` flag (or a small lamp-ignore list). Do not ignore gameplay walls.
   - Why: the live camera does not test cyls, so a shrine or post on the look ray leaves the camera at 7 m inside the mesh (Foto hidden). `captureCamDist` *does* test cyls and those meshes, pulling to ≈ 1.64 m at the shrine and ≈ 1.94 m at a post. L1 data already moves spawn off the Dawn Shrine axis (`offset: [1.4, 0.4]`); Crestwatch and every other x=0 post still need the engine skip. Full diagnosis is in `ORBIT-L1.md` Coder note A.
7. **Rest at safe light patches** (`scanSpotStaysSun` in `main.js`):
   - Include `W.v7.lightInfoAt` / `target.kind === 'light'` / `safe: true` (value > 0.62), not only `sunExposure` + `def.light`.
   - Do not clear an off-lamp wait on a safe patch with `waiting && !lampNear`.
   - Why: “Hold Rest in this light” at `driftSunPatch` currently does nothing. The L1 prompt no longer asks for Rest there; the engine should still accept it. Details in `ORBIT-L1.md` Coder note B.
8. **Water volumes** from `def.colBoxes` (existing `K.colBox` only; `occlude: false`, `noCam: true`). Do **not** also add meshed `def.walls` for these, or collision doubles and a blockout slab appears. Tops sit ~0.65 m above the banks (above `stepHeight` 0.5, under a 0.8 m log jump). A missed jump must be able to jump or walk out. Banks stay ≤ 20° / 0.5 m lips.
9. **Inverse-light look** for `suns.evil` (optional one-field hook `suns.evil.look = { kind: 'inverse', bloom: false }`, default when `effect === 'drain'`): the disc is a dark-violet hole, not an additive glow; the DirectionalLight must not fill the scene as a second key. Drain, sector, and tint stay as they are. See `ORBIT-L1.md`.

### Pasteable L1 Data & Generation Rules

```js
// Terrain height generator: origin [-40,-10], size [80,280], res 2 -> nX=41, nZ=141
function buildL1Terrain() {
  const ox = -40, oz = -10, w = 80, d = 280, res = 2;
  const nX = w / res + 1, nZ = d / res + 1;
  const heights = new Float32Array(nX * nZ);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let iz = 0; iz < nZ; iz++) {
    const z = oz + iz * res;
    // Valley floor spine elevation (all ramps <= 20 deg; Bloom Knoll is a smooth 7-deg rise, not a cliff)
    let floor = 1.0
      + 1.0 * ss(74, 84, z)
      + 1.0 * ss(166, 176, z)
      + 0.5 * ss(200, 208, z)
      + 1.0 * ss(242, 250, z); // 1.0 m over 8 m ≈ 7° (was an 0.8 m cliff at z=246, 21.8°)
    for (let ix = 0; ix < nX; ix++) {
      const x = ox + ix * res;
      let y = floor;
      // Meadow Brook bed z=36..38. Banks eased over 3 m (0.8/3 ≈ 14.9°) so jump landings are walkable under the 20° clamp.
      if (z >= 36 && z <= 38 && Math.abs(x) <= 10) y = 0.2;
      if (z >= 33 && z < 36 && Math.abs(x) <= 10) y = 0.2 + 0.8 * (36 - z) / 3;
      if (z > 38 && z <= 41 && Math.abs(x) <= 10) y = 0.2 + 0.8 * (z - 38) / 3;
      // West walk-out (slightly longer, still ~14°)
      if (z >= 32 && z < 36 && x >= -8 && x <= -5) y = 0.2 + 0.8 * (36 - z) / 4;
      if (z > 38 && z <= 42 && x >= -8 && x <= -5) y = 0.2 + 0.8 * (z - 38) / 4;
      // Sluice Ditch: bed 189..191, both banks over 3 m. v7.1.2: spans the WHOLE lane (|x| <= 18, past the +-14 corridor walls)
      // so the only way to the bell is the jump (was x -12..-5; you could walk round it).
      if (z >= 189 && z <= 191 && Math.abs(x) <= 18) y = 2.2;
      if (z >= 186 && z < 189 && Math.abs(x) <= 18) y = 2.2 + 0.8 * (189 - z) / 3;
      if (z > 191 && z <= 194 && Math.abs(x) <= 18) y = 2.2 + 0.8 * (z - 191) / 3;
      // Bloom Knoll east walk-up (floor already ramps)
      if (z >= 242 && z < 246 && x >= 5 && x <= 8) y = Math.max(y, 3.5 + 0.8 * (z - 242) / 4);
      // Walkable corridor half-width (narrows smoothly at Spine Hollow 86..136 and Inked Crossing 158..174)
      let hw = (z >= 86 && z <= 136) ? 8.5 : (z < 86 ? 12 : 14);
      if (z >= 150 && z <= 182) {
        const pinch = ss(150, 158, z) * (1 - ss(174, 182, z));
        hw = 14 - 5.5 * pinch;
      }
      // West Escarpment (high in Act 1-2 to block 20-deg Counter-Sun; notched in Act 3 burn windows)
      if (x < -hw) {
        const dx = -hw - x;
        const notch = (z >= 215 && z <= 225) || (z >= 233 && z <= 245);
        const maxRise = notch ? 0.5 : (z <= 198 ? 11.0 : 6.0);
        y += maxRise * ss(0, 14, dx);
      }
      // East Flank (low in Act 1 so dawn sun floods spawn; gentle rise in Act 2-3)
      if (x > hw) {
        const dx = x - hw;
        const maxRise = z < 66 ? 1.5 : 6.5;
        y += maxRise * ss(0, 16, dx);
      }
      heights[iz * nX + ix] = +y.toFixed(3);
    }
  }
  return { origin: [ox, oz], size: [w, d], res, heights, surface: 'grass' };
}

const EVIL_MOTION = (() => {
  const el = 20 * Math.PI / 180, A = 34 * Math.PI / 180, uo = 0.25;
  const dir = a => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
  return {
    type: 'keys', period: 20, unit: 'f', mode: 'pingpong',
    keys: [
      { at: 0, p: dir(-A), i: 0 },
      { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 },
      { at: uo, p: dir(-A + 2 * A * uo), i: 1 },
      { at: 1, p: dir(A), i: 1 },
    ],
  };
})();

const L1_FIRST_LIGHT = {
  id: 'v7-first-light',
  name: 'First Light',
  goalName: 'First Bloom',
  intro: 'Follow the morning sun north and kindle the First Bloom.',
  origin: [21000, 0],
  day: 160,
  night: 40,
  startF: 0.08,
  drainMul: 1.5,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40 },
  swInit: () => [0, 0],
  terrain: { ...buildL1Terrain(), maxSlopeDeg: 20, stepHeight: 0.5 },
  startLamp: { x: 0, z: 10, kind: 'shrine', name: 'Dawn Shrine', face: 0, offset: [1.4, 0.4] },
  lamps: [
    { x: 0, z: 82,  kind: 'post',   name: 'Stile Lamp' },
    { x: 0, z: 135, kind: 'post',   name: 'Spinegate Lamp' },
    { x: 0, z: 178, kind: 'post',   name: 'Hedgewatch Lamp' },
    { x: 0, z: 210, kind: 'post',   name: 'Crestwatch Lamp' },
    { x: 0, z: 254, kind: 'shrine', name: 'First Bloom', goal: true },
  ],
  acts: [
    { id: 'pastureLatch', x: 2.4,  z: 59.5, sw: 0, kind: 'set', v: 1, r: 2.5, label: 'Open Pasture Gate', sfx: 'lever' },
    { id: 'sluiceBell',   x: -7.5, z: 192,  sw: 1, kind: 'set', v: 1, r: 2.5, label: 'Ring Sluice Bell',  sfx: 'bell', prop: 'Bell_Root' },
  ],
  walls: [
    { id: 'cairnEave',      height: 2.4,  thick: 1.6, color: 0x8b8374, segments: [[6.0, 68, 6.0, 74]] },
    { id: 'spineWall',      height: 4.0,  thick: 1.6, color: 0x7a7268, segments: [[3.6, 88, 3.6, 130]] },
    { id: 'eastRidgeWall',  height: 8.5,  thick: 1.6, color: 0x6c665f, segments: [[7.5, 212, 7.5, 244]] },
    { id: 'leeMonolith',    height: 5.5,  thick: 1.6, color: 0x625d5a, segments: [[-6.5, 226, -6.5, 232]] },
    { id: 'westEscarpment', y: 1.0, height: 12.0, thick: 4.0, color: 0x5c6852, segments: [[-20, 0, -20, 196]] },
    { id: 'spineStepA', height: 0.2, thick: 1.0, occlude: false, color: 0x9a9284, segments: [[-8.4, 88.5, 8.4, 88.5]] },
    { id: 'spineStepB', height: 0.4, thick: 1.0, occlude: false, color: 0x9a9284, segments: [[-8.4, 89.5, 8.4, 89.5]] },
    { id: 'spineStepC', height: 0.2, thick: 1.0, occlude: false, color: 0x9a9284, segments: [[-8.4, 90.5, 8.4, 90.5]] },
    // Non-occluding logs & pasture/sluice fences
    { id: 'jumpLogs', height: 0.8, thick: 1.2, occlude: false, color: 0x6d4f37, segments: [[-10.6, 47, 10.6, 47], [-2.5, 167, 2.5, 167]] },
    { id: 'fences',   height: 2.4, thick: 0.7, occlude: false, color: 0x7b634b, segments: [[-13, 62, -2.1, 62], [2.1, 62, 13, 62], [-14, 198, -2.2, 198], [2.2, 198, 14, 198]] },
  ],
  zones: [
    { id: 'umbralIntro', kind: 'wall', mech: 'static', shape: { type: 'box', x: -2.5, z: 144, w: 7.0,  d: 2.4 } },
    { id: 'hedgeS',          kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x: -7.5, z: 167, w: 9.0,  d: 12.0 } },
    { id: 'hedgeN',          kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x:  7.5, z: 167, w: 9.0,  d: 12.0 } },
    { id: 'driftHedgeW',     kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x: -8.0, z: 180.5, w: 6.0,  d: 5.0 } },
    { id: 'driftCloudFront', kind: 'wall',  audioKind: 'cloud', telegraph: { lead: 2.75 }, mech: { type: 'cloud', axis: 'z', from: 208, dir: -1, speed: 2.0, len: 26, period: 26, phase: 10, count: 1 }, shape: { type: 'band', axis: 'z' }, rect: [-14.5, 179.5, 14.5, 206.5] },
    { id: 'act3UmbralS',     kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x: -5.5, z: 220, w: 17.0, d: 2.4 } },
    { id: 'act3UmbralN',     kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x:  5.5, z: 238, w: 17.0, d: 2.4 } },
    { id: 'act3RidgeShade',  kind: 'shade', mech: 'static', windows: [[0, 0.52], [0.62, 0.84]], telegraph: { lead: 2.75 }, shape: { type: 'box', x: 0, z: 230.5, w: 30.0, d: 38.0 } },
    { id: 'act3LateGate',    kind: 'wall',  mech: 'static', windows: [[0.86, 0.925]], telegraph: { lead: 2.75 }, shape: { type: 'box', x: 0, z: 230.5, w: 30.0, d: 38.0 } },
    { id: 'act3WestShade',   kind: 'shade', mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x: -8.0, z: 230.5, w: 6.0, d: 38.0 } },
  ],
  movers: [
    { id: 'pastureGate', motion: { type: 'keys', period: 1, unit: 'f', mode: 'clamp', trigger: { sw: 0, on: 1, rest: 0 }, keys: [{ at: 0, p: [0, 1.0, 62] }, { at: 1, p: [0, -6, 62] }] }, target: { kind: 'wall', size: [4.2, 2.2, 0.6], occlude: false, color: 0x8d6e52 } },
    { id: 'sluiceGate',  motion: { type: 'keys', period: 1, unit: 'f', mode: 'clamp', trigger: { sw: 1, on: 1, rest: 0 }, keys: [{ at: 0, p: [0, 3.0, 198] }, { at: 1, p: [0, -6, 198] }] }, target: { kind: 'wall', size: [4.4, 2.8, 0.8], occlude: false, color: 0x6f5a74 } },
    { id: 'hedgeVeil', telegraph: { lead: 2.75 }, motion: { type: 'keys', period: 'cycle', unit: 'f', mode: 'loop', keys: [{ at: 0, p: [0, 2.5, 167] }, { at: 0.246, p: [0, 2.5, 167] }, { at: 0.248, p: [0, -10, 167] }, { at: 0.680, p: [0, -10, 167] }, { at: 0.682, p: [0, 2.5, 167] }, { at: 1, p: [0, 2.5, 167] }] }, target: { kind: 'drainZone', size: [6.4, 1.4, 12.0], rate: 50, drag: 0.5 } },
    { id: 'driftSunPatch', motion: { type: 'static', p: [-2.0, 3.06, 184] }, target: { kind: 'light', r: 2.2, safe: true, value: 0.85, color: 0xffe69c, pointLight: true, intensity: 4 } },
    { id: 'leeSunPatch',   motion: { type: 'static', p: [ 0.0, 3.56, 229] }, target: { kind: 'light', r: 2.4, safe: true, value: 0.85, color: 0xffe69c, pointLight: true, intensity: 4 } },
    { id: 'meadowCloudIntro', audioKind: 'cloud', motion: { type: 'path', points: [[-12, 10.5, 154], [12, 10.5, 154]], period: 20, phase: 0.0,  mode: 'pingpong' }, target: { kind: 'cloud', r: 6.0, sy: 0.35, t: 0.08, puffs: 5 } },
    { id: 'hedgeCloud',       audioKind: 'cloud', motion: { type: 'path', points: [[12, 10.5, 167], [-12, 10.5, 167]], period: 22, phase: 0.0,  mode: 'pingpong' }, target: { kind: 'cloud', r: 6.5, sy: 0.35, t: 0.08, puffs: 5 } },
    { id: 'driftCloud1',      audioKind: 'cloud', motion: { type: 'path', points: [[-7.5, 11.0, 221], [-7.5, 11.0, 169]], period: 26, phase: 0.385, mode: 'loop' },     target: { kind: 'cloud', r: 6.5, sy: 0.35, t: 0.08, puffs: 5 } },
    { id: 'driftCloud2',      audioKind: 'cloud', motion: { type: 'path', points: [[3.5, 11.0, 206], [3.5, 11.0, 178]],   period: 22, phase: 0.5, mode: 'loop' },     target: { kind: 'cloud', r: 6.5, sy: 0.35, t: 0.08, puffs: 5 } },
    { id: 'act3Cloud',        audioKind: 'cloud', motion: { type: 'path', points: [[12, 11.5, 237], [-12, 11.5, 237]],    period: 20, phase: 0.25, mode: 'pingpong' }, target: { kind: 'cloud', r: 6.5, sy: 0.35, t: 0.08, puffs: 5 } },
  ],
  colBoxes: [
    // v7.1.2: sluiceWater now spans the full lane (x -14.5..14.5). `water` / `gap` are new optional flags (see "Water volumes" below);
    // an engine that ignores them behaves exactly like v7.1.1.
    { id: 'brookWater',  x: 0, y: 0.2, z: 37,  w: 20.0, h: 1.45, d: 2.2, yaw: 0, occlude: false, noCam: true, surface: 'stone', water: true, gap: true },
    { id: 'sluiceWater', x: 0, y: 2.2, z: 190, w: 29.0, h: 1.45, d: 2.2, yaw: 0, occlude: false, noCam: true, surface: 'stone', water: true, gap: true },
  ],
  suns: {
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xb828ff, intensity: 1, effect: 'drain', rate: 40, threshold: 0.26,
      window: [0.24, 0.96],
      motion: EVIL_MOTION,
      sector: [{ pivot: [-38, 229], halfAngle: 20, rect: [-16, 206, 16, 256], from: 180 }],
    },
  },
  marks: [
    { f: 0.31, label: 'Crossing',   color: '#ffd98a' },
    { f: 0.47, label: 'East Ridge', color: '#ffae6e' },   // leave Crestwatch (label unchanged: Sound's tick keys off /ridge/i)
    { f: 0.49, label: '',           color: '#c4a6ff' },   // violet: be in the lee of the stone by now
    { f: 0.52, label: '',           color: '#9be8a6' },   // green: go (earliest comfortable departure)
  ],
  rooms: [
    { id: 'act1_meadow', rect: [-16,   0, 16,  84], role: 'default', counterSunMode: 'faint' },
    { id: 'act2_spine',  rect: [-16,  84, 16, 138], role: 'default', counterSunMode: 'smudge', from: 180 },
    { id: 'act2_hedges', rect: [-16, 138, 16, 206], role: 'default', counterSunMode: 'smudge', from: 180 },
    { id: 'act3_basin',  rect: [-16, 206, 16, 266], role: 'combine', counterSunMode: 'full',   from: 180 },
  ],
  nav: {
    // 4 m lattice inside walkable area polygons snapped to terrain.groundAt(x,z);
    // explicit jump edges: (0,35)->(0,39) [brook], (0,45)->(0,49) [log1], (0,165)->(0,169) [log2],
    // (-7.5,188)->(-7.5,192) [ditch], (0,245)->(0,248) [knoll];
    // static walk blockers: the ditch blocker segment is now (-15,190)->(15,190), radius 1.1 (was (-12.5,190)->(-4.5,190));
    // gated edges: (0,60)->(0,64) requires sw[0]===1; (0,196)->(0,200) requires sw[1]===1.
    gridStep: 4,
    jumpEdges: [
      [[0, 35], [0, 39]], [[0, 45], [0, 49]], [[0, 165], [0, 169]],
      [[-7.5, 188], [-7.5, 192]], [[0, 245], [0, 248]],
    ],
    gateEdges: [
      { a: [0, 60],  b: [0, 64],  name: 'pastureGate', sw: 0 },
      { a: [0, 196], b: [0, 200], name: 'sluiceGate',  sw: 1 },
    ],
  },
  events: [
    { id: 'b1_dawn',            once: true, when: { f: 0.08 },             fx: { birds: 1.0, dread: 0.0, skyHor: 0xffe0c0, counterSunMode: 'faint' } },
    { id: 'b2_first_shade',     once: true, when: { zMin: 68 },            fx: { lampHint: 'Stile Lamp' } },
    { id: 'b3_quiet_rise',      once: true, when: { or: [{ f: 0.24 }, { zMin: 84 }] }, fx: { birds: 0.0, birdsFade: 1.5, dread: 0.35, dreadFade: 3.0, skyHor: 0xd6b0c4, fog: 0xaab0be, counterSunMode: 'smudge', announce: false } },
    { id: 'b4_creeping_dark',   once: true, when: { zMin: 135 },           fx: { dread: 0.65, dreadFade: 2.0, skyHor: 0xc298b8 } },
    { id: 'b5_gaze_opens',      once: true, when: { zMin: 206 },           fx: { dread: 0.90, dreadFade: 1.5, skyHor: 0xb682b0, counterSunMode: 'full' } },
    { id: 'b6_relight_resolve', once: true, when: { goal: 'First Bloom' }, fx: { bloomPulse: true, umbralDim: 0.45, birds: 0.35, dread: 0.20, skyHor: 0xf0cfa8, keepCounterSunHorizon: true, counterSunMode: 'faint', audio: 'onRelightResolve' } },
  ],
};
```

### Narrative Beats — Exact Trigger Table
| `eventId` | Trigger (`f` / local `x,z` / lamp) | Engine Action |
|---|---|---|
| `b1_dawn` | `t0` (`f = 0.08`), `Dawn Shrine` `(0,10)` | Birds `1.0`, dread `0`, dawn sky, `counterSunMode:'faint'` (visual only, no drain) |
| `b2_first_shade` | `z ≥ 68` (entering `cairnEave` shadow) | Mild shade dip; `Stile Lamp` ring visible ahead |
| `b3_quiet_rise` | `f ≥ 0.24` OR `z ≥ 84` (`Stile Lamp`) | No HUD/card; birds -> `0` (`1.5 s`), dread -> `0.35` (`3 s`), sky/fog shift cooler, `counterSunMode:'smudge'` |
| `b4_creeping_dark` | `z ≥ 135` (`Spinegate Lamp`) | Dread -> `0.65` (`2 s`), sky shifts violet-slate |
| `b5_gaze_opens` | `z ≥ 206` (`Crestwatch Lamp`) | Dread -> `0.90` (`1.5 s`), `counterSunMode:'full'`, evil sun burn sector active |
| `b6_relight_resolve` | `First Bloom` `(0,254)` reached / E | Gold bloom pulse, umbral veils recede, `onRelightResolve()`, birds `0.35`, dread `0.20`, counter-sun parks low west, faint and non-draining (`keepCounterSunHorizon`, `counterSunMode:'faint'`) |

---

## Art / Sound hooks Coder must fire

Reuse `rooms[].counterSunMode` (`faint` / `smudge` / `full`) and existing audio hooks (`setGaze`, `setBurning`, `setUmbral`, `onLampArrive`, `onLevelResolved`). Add:

- `setAmbienceGain(level, fadeSec)` — cut meadow birds to 0 in 1.5 s at `b3_quiet_rise`
- `setDreadMotif(level, fadeSec)` — fade a low dread bed 0..1
- `onRelightResolve()` — warm bloom chord over a lingering quiet drone

Exact `def.events` triggers are in the pasteable data and in `L1.json`.


### Wiring `def.colBoxes` in `build()`

```js
for (const b of def.colBoxes || []) {
  K.colBox(OX + b.x, b.y, OZ + b.z, b.w, b.h, b.d, b.yaw || 0, {
    occlude: !!b.occlude, noCam: !!b.noCam, surface: b.surface,
  });
}
```

Do not also spawn a meshed `box()` / `def.walls` entry for these volumes.

Staged prompts (`def.triggers`) that changed this pass (v7.1.2):

- `tut_jump`: “Too deep to wade. Space to jump the brook, then the log.” (touch: “Too deep to wade. Tap Jump to clear the brook, then the log.”)
- new `tut_ditch`, box `(0, 187.4)` `w 29, d 1.6`, 4 s, **Ditch**: “Too deep to wade. Jump the ditch, then ring the bell.” (touch: “Too deep to wade. Tap Jump to clear the ditch, then ring the bell.”)
- `tut_two_suns` (6.5 s): “Rest here until the East Ridge mark, take the lee of the standing stone, then go on the green tick.”
- `tut_red_sun` (**Violet Sun**): “The violet sun drinks the open ground. Shelter behind the stone, then go on the green tick.”
- new `tut_lee`, circle `(0, 229)` `r 3.5`, 5 s, **Lee**: “Safe here. Wait for the green tick on the dial, then go.”

Exact JSON for all of these is in `L1.json` (`triggers`, `marks`, `colBoxes`, `waterEdges`, regenerated `terrain.heights`).

### Water volumes (v7.1.2): `water`, `gap`, and what stays an engine job

Data now guarantees the **walk-block**: the ditch spans the whole lane and `sluiceWater` covers it (`x -14.5..14.5`), so there is no way round. Probed on the live lab at 1d08c03 + this data: walking blocked at every x from −14 to 14 (stops at z 188.54); the real jump works from the bank (walk take-off z 186.0–188.5, sprint from 184); a jump that is too early or late lands back on the bank, recoverable, no soft-lock.

**Open engine item (Coder): hop-spam still crosses both water gates.** Standing in the dip next to the box (brook z ≈ 35.5, ditch z ≈ 188.5), Jump + W repeated lands on the **walkable box top** (`y1` 1.65 / 3.65, i.e. 0.65 above the bank; `resolveWalls` lets feet within `stepH` of a top step onto it, and `findGround` treats the top as ground) and walks across. This cannot be fixed in data: the top is hop-reachable up to ground + 1.9 m, and a `lip` box (never standable) needs the player 0.65 m above the bank for the whole 2.9 m span, which is a window under 0.3 s at walking speed after the dip slope. So, please add a `gap: true` option to `K.colBox` (the data already carries it):

1. **Not standable:** `findGround` skips it (no top, nothing to land on).
2. **Blocks grounded movement only:** in `resolveWalls`, `if (b.gap && !onGround) continue;` — a grounded player at the face is stopped exactly as today (z 35.54 / 188.54), but while airborne the volume is ignored, so a real jump flies over it and each hop is just a jump.
3. **On landing inside the footprint** (jump too short), push the player to the nearest footprint edge in XZ (ties go back to the take-off side), with the existing hop-back, and play the splash cue below. Never damage or respawn.
4. Optional `water: true`: on a grounded push into the face, emit one small splash (particles at the face + `sfx` splash) and, the first time per life, `flashHint('Too deep to wade. Jump.')`. The playtester asked for this feedback (fix 4).

Result: no walking on water, no wading, and a real jump from anywhere in the dip crosses. Hand estimate of the take-off window with step 3 at walking speed: about z 33–35.5 at the brook (landing has to pass the footprint midline, so a jump from z 32.5 now lands back on the south bank). Please re-measure; if the walking window is under about 1.5 m, shorten the water box `d` in data and tell the Level Designer. Please re-run the hop-spam probe afterwards (`Jump` held + `W`, from the dip bottom at x 0 and ±9.6 at the brook and anywhere along the ditch): it should land on the far bank only after a real jump, never stand on the box top.

### Dial ticks and labels

`marks` now carries four entries; the last two have **empty labels** on purpose: the dial draws each label at radius 34 in 8 px type, and any label within about ±0.2 f of `East Ridge` collides with it. Colour carries the meaning (violet = be in the lee, green = go) and the prompts name the green tick. Optional, nice to have: honour a per-mark `labelR` (default 34) so `Lee` can sit at 24 and `Go` at 15 under `East Ridge`; add `labelR` to those two entries when you do. The ticks pulse as the clock passes them, as today.

### Orbit direction for later levels

Paul's direction (5:22 PM, Dec 2): keep the tutorial simple, and let orbit patterns get more complex level by level. L1's orbit is unchanged and stays the simplest case. The rule is recorded as `TEMPLATE.md` item 14. No L2+ work yet.


### v7.1.3 — `driftHedgeW` honest footprint (playtester 7a0f4bd, N1/N2)

The old box `(x:-3.5, z:191, w:3.2, d:11.0)` (x −5.1..−1.9, z 185.5..196.5) crossed the full-lane sluice. `zones.js` `keepPlateauRuns` (7a0f4bd) correctly refused to paint ink over the water and the banks, and dropped the south-bank sliver (depth < 1.5 m), so only a 3.2 × ~3.4 m slab on the north bank (z ≈ 193.1–196.5) was drawn — the black rectangle by the bell. The south bank and the ditch bed stayed lethal at 50 / s with nothing on screen; a ditch jump at x −3 died on a fair take-off.

**Data fix (this pass):** shrink and move the zone onto the south-bank plateau, clear of the jump:

- New box: `x: -8.0, z: 180.5, w: 6.0, d: 5.0` → x −11..−5, z 178..183.
- Fully on y = 3.0 ground (no water, no bank slope), so `keepPlateauRuns` will draw the **whole** footprint as the same 1.5 m purple umbral veil used by `hedgeS` / `hedgeN`. The north-bank slab by the bell goes away; do not leave a leftover mesh there.
- Does not overlap the ditch jump take-off or landing (keep the corridor z 183.5–196.5 clear of static shade/wall at every x). 0.5 m gap from the hedge's north face (z 183.0) to sprint take-off (z 183.5). East face (x = −5) is 0.8 m west of `driftSunPatch` (r 2.2 at (−2, 184)) and 5.0 m west of Hedgewatch (r 4.5 at (0, 178)) — just outside the lamp ward.
- Puzzle path is unchanged: rest in the lit patch, loop the visible hedge on the west, hop the ditch (any x, including −3), ring the bell.
- Nav: add a walk blocker segment `[-11, 180.5, -5, 180.5, 2.5]` so the solver loops it (the 4 m lattice would otherwise walk through). Jump edge `(−7.5, 188)→(−7.5, 192)` is unchanged.

Please pull `L1.json` (and this file). No new engine hook. Optional, not required: when `keepPlateauRuns` clips a static wall, warn or fail the load so a later cut cannot hide a lethal again.

#### Zone audit (all L1 shade / wall zones, lab 7a0f4bd + this data)

Queried with `__game.v7.zoneAt` on a 2 m corridor grid, plus dense samples around the ditch. Drawn kind is `visKind` from `zones.js`.

| id | kind | Lethal XZ | Drawn? | Jump z 183.5–190.5? | Notes |
|---|---|---|---|---|---|
| `umbralIntro` | wall | x −6..1, z 142.8–145.2 | Yes, merged `umbralBand` on plateau (visY 2.0) | no | Honest. |
| `hedgeS` | wall | x −12..−3, z 161–173 | Yes, same band (visY 2.05) | no | Honest. |
| `hedgeN` | wall | x 3..12, z 161–173 | Yes, same band | no | Honest. |
| **`driftHedgeW`** | wall | **x −11..−5, z 178–183** (was x −5.1..−1.9, z 185.5–196.5) | **Yes, full box, plateau visY 3.0** | no (north face at 183.0) | This fix. |
| `hedgeVeil` | mover drainZone | x −3.2..3.2, z 161–173 when the mover is down | Mover vis follows the keys (up at y −10 from f 0.248–0.680) | no | XZ matches the size. Pre-existing; not retuned. |
| `driftCloudFront` | wall (moving) | Moving band in rect [−14.5, 179.5, 14.5, 206.5] | Yes, `visKind: 'cloud'` / `fx.front`, hasMesh | **Yes, when the front is over the ditch** | Intended: this is the wait-for-the-front beat. Visual follows the lethal band. At the end of the 10 s careful wait (f ≈ 0.398) the front is leaving z 180–190; by f 0.44 it has wrapped north of the gate. Not a hidden zone. |
| `act3UmbralS` | wall | x −14..3, z 218.8–221.2 | Yes, merged band (visY 3.5) | no | Honest. |
| `act3UmbralN` | wall | x −3..14, z 236.8–239.2 | Yes, merged band | no | Honest. |
| `act3RidgeShade` | shade | x −15..15, z 211.5–249.5, windows `[[0,0.52],[0.62,0.84]]` | `visKind: 'static-box'` — one flat quad at visY 3.5 (not a draped umbral veil) | no | XZ footprint matches. The quad does not drape the knoll; that is how shade zones are drawn, not a hidden strip. Off at f 0.52–0.62 and after 0.84 (probed). |
| `act3LateGate` | wall | same box, windows `[[0.86,0.925]]` | `visKind: 'window-band-fx'` with `groundAt` | no | Honest when the window is open. |
| `act3WestShade` | shade | x −11..−5, z 211.5–249.5, always on | `static-box` quad at visY 3.5 | no | XZ matches; west-apron shade, same drawing as the ridge shade. |

No other static wall or shade zone overlaps the ditch water (`sluiceWater` x −14.5..14.5, z 188.9–191.1) or the jump take-off/landing corridor except the moving, visible `driftCloudFront`.

---

## v7.1.4 — bell window, Clear tick, ridge gate (LD, from `REPORT_v7.1.3-985947c.md`)

Data only. No new engine hook. Source of truth: `L1.json`. **Remember `levels-v7.js` hand-copies `zones`, `movers`, `suns` and `rules` from the JSON; only `marks`, `triggers`, `terrain` and `colBoxes` come from `L1-data.js`.** Both must be updated, or the zone change is silently ignored (I found this out while testing: editing `L1-data.js` alone changed nothing).

### N6 — why the skip held past the window (data, not engine)

`nextGoGap()` (main.js ~1807) takes the nearest future `isGo(event)` or `isSkipMark(mark)`. `isSkipMark` is true for `go / safe / skip: true`, otherwise it matches the **label** against `/\b(go|lee|crossing|window|gate|porch|dawn|clear|open|safe|noon)\b/`. The patch's only skip mark after f 0.31 was `Lee` 0.49, so the skip ran to `0.49 − 3 s = 0.473`. East Ridge `0.47` is correctly not a skip mark (no match). Nothing in the engine is wrong: the skip stops 3 s (`0.019 f`) before the nearest skip mark. The fix is a mark where the window should start:

```json
{ "f": 0.41, "label": "Clear", "color": "#ffd98a", "go": true }
```

Measured in the lab (985947c + this data): Hold Rest at the patch from f 0.336 / 0.361 / 0.386 stops at **0.3933 / 0.3935 / 0.3937**; from Hedgewatch Lamp it stops at 0.3927. Before: 0.4735 / 0.4738 / 0.4733 / 0.4729. Started at f 0.401 (gap 1.5 s ≤ 3) the skip correctly does not start.

Every skip mark now carries an explicit `go` flag so it no longer depends on the label regex: Crossing `go: true`, Clear `go: true`, East Ridge `go: false`, `Lee` `go: true`, `Go` `go: true`. Your bundle already labels the last two `Lee` and `Go` with `labelR` 24 / 15; I adopted those exact values into `L1.json` (the old empty labels would not have counted as skip marks at all).

### N7 — wider bell window

`driftCloudFront.mech` (levels-v7.js line ~603; speed stays 2.0, below 3.8 m/s):

| key | v7.1.3 | v7.1.4 |
|---|---|---|
| `len` | 26 | **16** |
| `period` | 26 | **32** |
| `phase` | 10 | **22** |

`phase` keeps the head reaching the patch at `f ≈ 0.334` (same rush timing), the shorter band lets the tail clear the ditch about 4 s sooner, and the longer period delays the next head by 6 s. Rect, axis, from, dir, count, speed, telegraph are unchanged.

Real-physics probe (`bell.mjs`: patch (−2, 184) → ditch at x −7.5 (jump) → bell (E) → gate → Crestwatch z 207.5, full drain rules, steered with yaw + W, jump at z ≥ 187.0). "Slow" is the same route with W held 72 % of the time to stand in for a finger on a stick. Departure f in steps of 0.0025:

| | survives | min light ≥ 31 | ≥ 60 | untouched (100) |
|---|---|---|---|---|
| v7.1.3 walk | 0.38–0.44 (9.6 game s) | 0.39–0.43 (6.4 s) | 0.405–0.415 (1.6 s) | — |
| v7.1.3 slow | 0.38–0.415 (5.6 s) | 0.39–0.405 (2.4 s) | none | — |
| **v7.1.4 walk** | **0.3575–0.48 (19.6 s)** | **0.3675–0.47 (16.4 s)** | **0.38–0.455 (12.0 s)** | 0.3975–0.4375 (6.4 s) |
| **v7.1.4 slow** | **0.3575–0.455 (15.6 s)** | **0.3675–0.4425 (12.0 s)** | **0.38–0.4375 (9.2 s)** | 0.3975–0.425 (4.4 s) |
| v7.1.4 sprint | 0.355 to beyond 0.49 (sweep stopped there) | 0.36–0.49+ | 0.375–0.475 | — |

The skip target `0.393` gives min light 87–91 (walk and slow). Old plan departure `0.385` gives 81; `+2 s` 100; `+4 s` 100; `+8 s` walk 100 / slow 80. A no-wait rush still dies: the head is on the patch at 0.334 and the first survivable departure is 0.3575 (+3.8 s of waiting, walking min light 13; ≥ 31 from 0.3675).

### N9 — the lee wait is now forced at every speed

New zone, after `act3RidgeShade` in the zone list (levels-v7.js: add a line next to `act3LateGate`):

```json
{ "id": "act3RidgeGate", "kind": "wall", "mech": "static", "windows": [[0, 0.52]],
  "telegraph": { "lead": 2.75 }, "shape": { "type": "box", "x": 0, "z": 241, "w": 24.0, "d": 9.0 } }
```

It is lethal (wall, 50 / s) at z 236.5–245.5 until the green `Go` tick `0.52`, then gone. The same windowed-wall path as `act3LateGate`, so it draws as the `fx.umbralBand` veil (window-band-fx). Please check `keepPlateauRuns` does not clip it (it is a windowed wall, so it should not go through the static-run path; if a `[zones] keepPlateauRuns clipped` warning shows up, tell me).

Real-physics probe from Crestwatch (`ridgereal.mjs`, east lane and west lane, f in 0.0050 steps, full rules):

| start f (leave Crestwatch) | sprint, v7.1.3 | sprint, v7.1.4 | walk, v7.1.3 | walk, v7.1.4 |
|---|---|---|---|---|
| 0.42–0.43 | passes (min 7–12) | dies | dies | dies |
| 0.47–0.485 | passes (min 18–30) | **dies** | dies | dies |
| 0.49 | passes (min 3) | dies | passes (min 39) | passes (min 39) |
| 0.50 | passes (min 12) | passes (min 12) | passes (33) | passes (33) |
| 0.505 / 0.51 | 58 / 73 | 58 / 73 | 48 / 51 | 48 / 51 |

Careful play, the lamp waits and the lee are untouched (careful walk from the lee: dies at f ≤ 0.51, passes from 0.5125 min 21, 0.515 min 76, 0.5175 min 100; same as v7.1.3). Rest-skip from the lee stops at `0.5013` (3 s before Go): leaving at once still costs meter (walk dies until ~0.5125), so the player waits the last ~2 s; the dial pulse and the `Go` label tell them when. No soft-lock: the lee patch and Crestwatch ward are safe light and outside the box.

### Triggers (text only, `L1-data.js`)

- `tut_drift`: "A dark front sweeps the drift. Rest in the lit patch until the Clear mark on the dial, then jump the ditch and ring the bell." (desktop and touch)
- `tut_lee`: "Safe here. The ink ahead lifts on the green tick on the dial. Wait for it, then go." (desktop and touch)

### Harness (lab 985947c + this data; high, mobile and low identical)

careful31 **74.6 s, minM 49, legMax 13.7, 4 waits**; margin25 74.4 s, minM 33; default 74.2 s, minM 15. **rush FAIL, sprint-rush FAIL.** Legs: Inked Crossing walk / sprint no-wait FAIL, careful minM 85; Bell walk / sprint no-wait FAIL, careful minM 64 (6 s wait at p2_wait, f 0.335); **Two Suns walk / sprint no-wait FAIL** (v7.1.3: sprint PASS minM 11), careful minM 64 (waits: Crestwatch 8 s at 0.417, lee 4 s at 0.49). Audit **56 runs (7 cps × 4 sw × 2 t), 0 soft-locks, worst 188 s.** Lamp-to-lamp 13.7 s (≤ 35). peakFront 2.4. Every zone, mover and the evil sun telegraph 2.75.

### What changes in `levels-v7.js` / `L1-data.js` (for the transcribe)

1. `marks`: add Clear; add `go` flags; Lee / Go labels and `labelR` as you already ship.
2. `driftCloudFront` mech `len 16, period 32, phase 22`.
3. New `act3RidgeGate` zone.
4. `tut_drift` and `tut_lee` text.
5. Nothing in `nav`, `rules`, `suns`, lamps, movers or terrain.
