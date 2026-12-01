# Lumen v7 Engine — Movers, Two Suns, Clouds, Maze Walls, Drain & Start Lamp

This document specifies the v7 engine features implemented in [`game/movers.js`](../game/movers.js) and demonstrated in [`game/levels-sandbox.js`](../game/levels-sandbox.js).

Every v7 feature is opt-in per level definition. Legacy levels (0..5) declare none of these fields, so `attachV7(K, w)` leaves `w.v7` unset and incurs zero per-frame cost beyond a null check.

---

## Coordinate Convention

All spatial coordinates in v7 level data (`movers`, `walls`, `clouds`, `startLamp`, and gate helpers `w.v7.clear` / `w.v7.near`) are **local XZ coordinates relative to `def.origin = [OX, OZ]`** (default `[0, 0]`). **`y` is absolute**.

For box-shaped movers (`wall`, `platform`, box `occluder`), `p = [x, y0, z]` specifies the horizontal center `(x, z)` and the **bottom face `y0`** (matching `K.box` and `K.colBox`, so `y1 = y0 + h`).

---

## Level Data Schema

A level definition activates the v7 engine when it declares at least one of: `movers`, `suns`, `walls`, `startLamp`, `drainMul`, or `clouds`.

```js
const myLevel = {
  id: 'my-v7-level',
  name: 'My Level',
  origin: [9000, 0],
  day: 120,
  night: 30,
  startF: 0.1,
  floorY: -12,
  killY: -6,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, evil: 22 },
  drainMul: 1.5,          // multiplies shade, night, dapple on a copy of w.rules
  startLamp: { ... },     // Foto spawns beside this lamp; death respawns here
  suns: { ... },          // good sun override + evil sun
  walls: { ... },         // static merged maze walls
  movers: [ ... ],        // moving walls, platforms, clouds, occluders, suns, meshes
  clouds: [ ... ],        // optional shorthand for cloud movers
  // build(K, w), swInit, reset, apply, tick (defaults supplied if omitted)
};
```

### 1. Motion Specifications (`evalMotion(m, t, sw, ctx)`)

`evalMotion(m, t, sw, ctx)` is a **pure function** of `(t, sw)` with `ctx = { day, cycle }`. It returns `{ p: [x, y, z], yaw, u, ...extraChannels }`.

- `period`: number in seconds, `'day'` (`ctx.day`), or `'cycle'` (`ctx.day + ctx.night`).
- `phase`: fraction in `[0, 1]` added to `t / period` (default `0`).
- `ease`: `'linear'` (default) or `'smooth'` (cubic smoothstep `u²(3 - 2u)`).

#### `'path'` (constant speed by arc length)
```js
motion: {
  type: 'path',
  points: [[0, 0, 20], [9.5, 0, 20]],
  period: 32,          // seconds | 'day' | 'cycle'
  phase: 0.53,
  mode: 'pingpong',    // 'loop' | 'pingpong' | 'once'
  ease: 'smooth',      // 'linear' | 'smooth'
  yaw: 0,              // optional number, or 'along' (or faceAlong: true)
  closed: false,       // optional: append points[0] when true
}
```

#### `'orbit'`
```js
motion: {
  type: 'orbit',
  center: [0, 8, 12],
  radius: 10,
  axis: 'y',           // 'y' (default, XZ) | 'x' (YZ) | 'z' (XY)
  period: 40,
  phase: 0,
  dir: 1,              // 1 | -1
  faceAlong: true,     // optional: orient yaw along tangent
}
```

#### `'keys'` (keyframed numeric / vector channels)
```js
motion: {
  type: 'keys',
  period: 24,
  phase: 0,
  mode: 'loop',        // 'loop' | 'pingpong' | 'clamp'
  ease: 'smooth',      // applied per keyframe segment
  unit: 'f',           // 'f' (fraction of period) | 's' (seconds)
  keys: [
    { at: 0.00, p: [11, -0.5, 50] },
    { at: 0.30, p: [11, -0.5, 50] },
    { at: 0.44, p: [0, -0.5, 50] },
    { at: 0.86, p: [0, -0.5, 50] },
    { at: 0.98, p: [11, -0.5, 50] },
    { at: 1.00, p: [11, -0.5, 50] },
  ],
}
```
Any numeric or numeric-array channel (`p`, `yaw`, `i`, `dir`, custom fields) interpolates componentwise between surrounding keyframes.

#### `'arc'` (sun arc convenience)
```js
motion: {
  type: 'arc',
  az: [180, 0],        // degrees from +x (East=0) toward -z (South=90, West=180)
  el: 50,              // peak elevation in degrees: el * sin(pi * s)
  window: [0.04, 0.96],// fraction of day when above horizon
}
```
Returns normalized `dir` (and `p = dir`, `i = 1` inside window or `0` outside/at night).

#### `'static'`
```js
motion: { type: 'static', p: [4, 0, 10], yaw: 0 }
```

#### Switch Trigger (optional on any motion)
```js
trigger: {
  sw: 0,               // index in switch array w.sw
  on: 1,               // matching value or array of values (default 1)
  rest: 0,             // u in [0, 1] used while inactive (default 0)
  invert: false,       // optional: invert match
}
```
When the trigger is false, the motion is frozen at `u = rest`. When true, it evaluates from `t`. **Pose depends only on `(t, sw)`, never on when the switch flipped.** If any triggered mover occludes light, `attachV7` automatically sets `def.swAffectsLight = true` so the solver separates light caches by switch state.

---

### 2. Movers (`def.movers` & `def.clouds`)

Each entry is `{ id, motion, target }`.

| `target.kind` | Options | Behavior |
|---|---|---|
| `'wall'` | `{ size:[w,h,d], yaw?, color?, collide=true, occlude=true, t=0 }` | Box collider in `w.boxes` + box occluder in `w.occ` + mesh. Mutated in place every `apply`. |
| `'platform'` | `{ size:[w,h,d], yaw?, color?, collide=true, occlude=false, thin=true, surface='stone' }` | Like wall; carries Foto while `P.ground`, within footprint, and `\|P.pos.y - top\| < 0.3`. Uses previous **live tick** pose (immune to solver calls). |
| `'cloud'` | `{ r=4, sy=0.35, t=0.15, puffs=5, color=0xffffff }` | `puffs` deterministic spherical occluders (`type:'sph'`) in `w.occ` + single merged mesh (`castShadow:true, receiveShadow:false`). |
| `'occluder'` | `{ shape:'box'\|'sph', size?, r?, sy?, t=0 }` | Invisible occluder in `w.occ` only. |
| `'sun'` | `{ sun:'good'\|'evil' }` | Drives that sun's direction (`dir` channel or normalized `p - center`) and intensity (`i` channel, default 1). |
| `'mesh'` | `{ shape:'box'\|'sph'\|'cyl', size?, r?, color?, cast?, receive? }` | Visual-only moving mesh. |

Shorthand `def.clouds: [{ id?, motion, r, sy, t, puffs, color }]` is automatically converted to `kind: 'cloud'` movers.

---

### 3. Two Suns (`def.suns`)

```js
suns: {
  good: {
    color: 0xffe8c0,     // optional tint multiplied into main sun light
    intensity: 1,        // default 1
    effect: 'charge',
    motion: null,        // optional; omit to keep the normal east->south->west sun
  },
  evil: {
    color: 0xff3a2a,     // default 0xff3a2a
    intensity: 1,        // default 1
    effect: 'drain',     // 'drain' | 'charge' | 'none'
    rate: 62,            // meter/s at full exposure (default rules.evil ?? 18)
    threshold: 0.26,     // evil exposure threshold
    shadows: true,       // default true on 'high' quality only
    window: [0.04, 0.96],
    motion: { type: 'arc', az: [180, 0], el: 50, window: [0.04, 0.96] },
  },
}
```

#### Two-Sun & Drain Gameplay Rules
1. **Lamp**: within a lamp's radius, luminescence refills at `+40/s` (unchanged; evil sun does not drain Foto inside lamplight).
2. **Good sun base rate** (identical to legacy levels, using `w.rules` after `drainMul`):
   - `g > 0.62` -> `+w.rules.sun`
   - `g > 0.26` -> `-w.rules.dapple`
   - otherwise -> `-w.rules.shade` (day) or `-w.rules.night` (night)
3. **Evil sun modifier** (`w.v7.light.rateExtra(e)`):
   - When `effect === 'drain'` and `e > threshold`: `rate -= evil.rate * e`.
   - If the net rate while in good sunlight becomes negative (`w.rules.sun + rateExtra < 0`), live `status` becomes `'shade'` so the low-light warning cue and HUD reflect danger. Death cause remains `'shade'`.
   - Safe spots are therefore lit by the good sun and **shaded from the evil sun** (e.g., east of a tall north-south wall when the evil sun is in the west).
   - When `effect === 'charge'`: acts as a second good sun (`g = max(good, evil)`).
   - When `effect === 'none'`: visual light and sky disc only.
4. **Drain multiplier (`def.drainMul`)**: replaces `w.rules` with a copy multiplying `shade`, `night`, and `dapple` by `drainMul`. `sun` recharge and lamp refill are unchanged, and `def.rules` is never mutated.

---

### 4. Maze Walls (`def.walls` and `mazeWalls`)

```js
walls: {
  height: 3.2,
  thick: 0.8,
  color: 0xb8aea0,
  occlude: true,
  t: 0,
  segments: [
    [-4, 0, -4, 20],
    [4, 0, 4, 20],
  ],
  rects: [
    [0, 10, 3, 2, 0.4], // [x, z, w, d, yaw?]
  ],
}
```
Each segment or rect creates one oriented `colBox` (collider + occluder) and all geometry in a spec is merged into **one draw call** (`castShadow` + `receiveShadow`). `def.walls` may also be an array of specs (e.g. different wall heights/colors). Levels can also invoke `mazeWalls(K, w, spec, origin)` (or `K.v7.mazeWalls(...)`) directly inside `def.build`.

---

### 5. Start Lamp (`def.startLamp`)

```js
startLamp: {
  x: -2.2,
  z: 0,
  y: 0,
  kind: 'shrine',        // 'shrine' | 'post'
  name: 'Dawn Bastion',
  face: 0,
  offset: [2.2, 0],      // spawn & respawn offset relative to lamp
}
```
`attachV7` builds the lamp via `K.lamp`, records `w.startLamp`, sets `lamp.respawn = offset`, and populates `def.start` if absent. On `enterWorld`, `checkpoint` initializes to `w.startLamp` so death respawns Foto at the start lamp.

---

## Gate Helpers & Solver Integration

`attachV7` wraps `def.apply` once so `def.apply(w, K, t, quiet, sw)` calls `w.v7.apply(t, sw ?? w.sw)`. Because `solver.js` calls `K.setSunAt(tb)` and `def.apply(w, K, tb, true, sw)` on 0.5 s buckets before evaluating light and gates, all movers, clouds, and the evil sun are automatically positioned for every solver query.

Gate helpers (on `w.v7` and exported as `clearMover`/`nearMover` from `game/movers.js`):
- `w.v7.clear(id, ax, az, bx, bz, pad = 0.4)` — `true` if mover `id`'s current footprint (in local XZ) does **not** intersect segment `(ax, az) -> (bx, bz)` padded by `pad`.
- `w.v7.near(id, x, z, r)` — `true` if mover `id`'s current local center is within `r` of `(x, z)`.
- `w.v7.at(id)` — returns `{ p: [lx, ly, lz], world: [wx, wy, wz], yaw, u, kind, ... }`.

Example nav edges:
```js
E('pre_gate', 'post_gate', 'walk', {
  gate: w2 => w2.v7.clear('gateWall', 0, 17, 0, 23, 0.5),
  gateAll: true,
  gateName: 'sliding gate wall',
});

E('pit_s', 'pit_n', 'walk', {
  gate: w2 => w2.v7.near('bridgePlat', 0, 50, 1.0),
  gateAll: true,
  gateName: 'bridging platform',
});
```

---

## Determinism Rules

- Never call `Math.random()` inside `evalMotion` or `apply`. Cloud puff layouts are generated deterministically at build time.
- Never accumulate deltas or velocities across frames for mover poses. Every pose is computed directly from `(t, sw)`.
- Platform carry stores its own `livePrev` pose inside `w.v7.tick` and resets it in `def.reset`, so running the solver or shade-creep lookahead never corrupts live carry deltas.

---

## Performance Notes

- **Clouds**: each cloud adds `puffs` spherical occluders (`type: 'sph'`, default `5`) to `w.occ`, tested on every exposure ray (6 samples/frame on `high`, 2 on `mobile`/`low`, plus evil-sun rays). Keep cloud counts and puff counts modest (e.g. 2–5 clouds × 5 puffs). Each cloud mesh is merged into **1 draw call**.
- **Walls**: each segment/rect adds 1 box occluder to `w.occ`, and each wall spec merges into **1 draw call**.
- **Evil sun shadows**: shadow casting on the evil `DirectionalLight` is enabled only when `K.quality === 'high'` (1024×1024 shadow map) and disabled on `mobile`/`low`.
- Keep total occluders per level reasonable (~30–120) so both live exposure and solver runs stay fast.

---

## Limitations & Open Questions

- **Riding moving platforms in the solver**: `solver.js` models nav edges as walking between static node coordinates; it does not simulate standing on a moving platform while it translates across a gap. Model timed crossings as a bridging slab with keyframed dwell and `gate: w => w.v7.near(...)` + `gateAll: true`.
- **Switch-triggered movers**: a triggered mover freezes at `rest` when off and evaluates at level clock `t` when on — it does not start from `t = 0` at the moment the switch was flipped (required for pure `(t, sw)` determinism in the solver).
- **Telegraphs & shade creep**: `updateTelegraphs` / shade-creep shimmering currently evaluates the good sun only and does not yet preview approaching evil-sun exposure.
