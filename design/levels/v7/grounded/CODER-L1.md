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
      // Sluice Ditch: bed 189..191, both banks over 3 m
      if (z >= 189 && z <= 191 && x >= -12 && x <= -5) y = 2.2;
      if (z >= 186 && z < 189 && x >= -12 && x <= -5) y = 2.2 + 0.8 * (189 - z) / 3;
      if (z > 191 && z <= 194 && x >= -12 && x <= -5) y = 2.2 + 0.8 * (z - 191) / 3;
      // Bloom Knoll east walk-up (floor already ramps)
      if (z >= 242 && z < 246 && x >= 5 && x <= 8) y = Math.max(y, 3.5 + 0.8 * (z - 242) / 4);
      // East lip of the ditch bed (x=-5 -> -2) eased over 3 m so the bed edge is <= 20 deg
      if (z >= 186 && z <= 194 && x > -5 && x <= -2) {
        const bedY = z < 189 ? 2.2 + 0.8 * (189 - z) / 3 : z > 191 ? 2.2 + 0.8 * (z - 191) / 3 : 2.2;
        y = bedY + (floor - bedY) * (x + 5) / 3;
      }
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
    { id: 'driftHedgeW',     kind: 'wall',  mech: 'static', telegraph: { lead: 2.75 }, shape: { type: 'box', x: -3.5, z: 191, w: 3.2,  d: 11.0 } },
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
    { id: 'brookWater',  x: 0,    y: 0.2, z: 37,  w: 20.0, h: 1.45, d: 2.2, yaw: 0, occlude: false, noCam: true, surface: 'stone' },
    { id: 'sluiceWater', x: -8.5, y: 2.2, z: 190, w:  7.0, h: 1.45, d: 2.2, yaw: 0, occlude: false, noCam: true, surface: 'stone' },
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
    { f: 0.31, label: 'Crossing',      color: '#ffd98a' },
    { f: 0.47, label: 'East Ridge', color: '#ffae6e' },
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

Staged prompts (`def.triggers`) that changed this pass: `tut_sunpatch` (“Stay in this light…”), `tut_two_suns` (“Rest here until the East Ridge mark, then take the lee of the standing stone.”), `tut_red_sun` retitled **Violet Sun** (“The violet sun drinks the open ground. Shelter behind the stone, then go.”).
