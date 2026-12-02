# Lumen v7 Engine — Movers, Two Suns, Zones, Eclipse, Braziers & Telegraphs

This document specifies the v7 engine features implemented in [`game/movers.js`](../game/movers.js), [`game/zones.js`](../game/zones.js), [`game/warn.js`](../game/warn.js), and [`game/audio-hooks.js`](../game/audio-hooks.js), and demonstrated in [`game/levels-sandbox.js`](../game/levels-sandbox.js) (`?level=sandbox-movers` and `?level=sandbox-zones`).

Every v7 feature is opt-in per level definition. Legacy levels (0..5) declare none of these fields, so `attachV7(K, w)` leaves `w.v7` unset and incurs zero per-frame cost beyond a null check.

---

## Coordinate Convention

All spatial coordinates in v7 level data (`movers`, `walls`, `clouds`, `zones`, `braziers`, `startLamp`, and gate helpers `w.v7.clear` / `w.v7.near`) are **local XZ coordinates relative to `def.origin = [OX, OZ]`** (default `[0, 0]`), in **metres**. **`y` is absolute**.

For box-shaped movers (`wall`, `platform`, box `occluder`), `p = [x, y0, z]` specifies the horizontal center `(x, z)` and the **bottom face `y0`** (matching `K.box` and `K.colBox`, so `y1 = y0 + h`).

---

## Preset Parity (Same Light Rules Everywhere)

All **gameplay light rules** (`sunExposure()`, `evilAt()`, live meter/status, `solver.js`, and v7 queries) always evaluate the full **6-point `SAMPLES` set** on every quality preset (`high`, `mobile`, `low`). Cheap 2-point visual samples (`SAMPLES_LOW`) are restricted strictly to visual-only effects (such as the red-violet evil-sun ground tint grid on mobile/low).

---

## Level Data Schema

A level definition activates the v7 engine when it declares at least one of: `movers`, `suns`, `walls`, `startLamp`, `drainMul`, `clouds`, `zones`, `eclipse`, `braziers`, `rooms`, or `moonpetals`.

```js
const myLevel = {
  id: 'my-v7-level',
  name: 'My Level',
  origin: [9000, 0],
  day: 120,
  night: 30,
  startF: 0.14,
  floorY: -12,
  killY: -6,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40 },
  drainMul: 1.5,          // scales shade, night, dapple on a copy of w.rules (wall stays unscaled)
  startLamp: { ... },     // spawn inside ring (<= 1.5 m); coordinates OR { lamp: 'Existing Lamp Name' }
  suns: { ... },          // good sun override + evil sun
  walls: { ... },         // static merged maze walls (optional umbral: true for eclipse swell)
  movers: [ ... ],        // moving walls, platforms, clouds, occluders, suns, meshes
  clouds: [ ... ],        // shorthand for cloud movers
  zones: [ ... ],         // exact-volume umbral walls & moving shade shapes
  eclipse: { ... },       // eclipse windows, wall swell, dapple cap, auto events & telegraph
  braziers: [ ... ],      // permanent switch interactables (or build via w.v7.brazier)
  rooms: [ ... ],         // room rects with optional role ('rest'|'combine') and Counter-Sun `from` bearing (deg)
  moonpetals: [ ... ],    // moonpetal pools [{ x, z, y?, r: 3.0, openF: 0.93, rate: 12, lightRange <= 1.3*r }]
};
```

---

### 1. Motion Specifications (`evalMotion(m, t, sw, ctx)`)

`evalMotion(m, t, sw, ctx)` is a **pure function** of `(t, sw)` with `ctx = { day, cycle }`. It returns `{ p: [x, y, z], yaw, u, ...extraChannels }`.

- `period`: number in seconds, `'day'` (`ctx.day`), or `'cycle'` (`ctx.day + ctx.night`).
- `phase`: fraction in `[0, 1]` added to `t / period` (default `0`).
- `ease`: `'linear'` (default) or `'smooth'` (cubic smoothstep `u²(3 - 2u)`).

Supported types:
- **`'path'`**: constant speed by arc length (`points`, `period`, `phase`, `mode: 'loop'|'pingpong'|'once'`, `ease`, `yaw: number|'along'`, `closed`).
- **`'orbit'`**: circular orbit (`center`, `radius`, `axis: 'y'|'x'|'z'`, `period`, `phase`, `dir: 1|-1`, `faceAlong`).
- **`'keys'`**: keyframed numeric/vector channels (`keys: [{ at, p, yaw, i, ... }]`, `period`, `unit: 'f'|'s'`, `mode`, `ease`).
- **`'arc'`**: sun arc (`az: [fromDeg, toDeg]`, `el`, `window: [f0, f1]`, `intensity`).
- **`'static'`**: `{ type: 'static', p: [x, y, z], yaw }`.

#### Switch Trigger (`motion.trigger`)
```js
trigger: {
  sw: 0,               // index in switch array w.sw
  on: 1,               // matching value or array of values (default 1)
  rest: 0,             // u in [0, 1] used while inactive (default 0)
  invert: false,       // optional: invert match
}
```
When inactive, pose freezes at `u = rest`; when active, evaluates from `t`.

#### Switch-Driven Base Offset (`motion.swOffset`)
Any motion may declare `swOffset` so a mover shifts cleanly by the number of lit switches (e.g. braziers):
```js
motion: {
  type: 'path',
  points: [[0, 0, 20], [0, 0, 26]],
  period: 24,
  mode: 'pingpong',
  swOffset: {
    sw: [0, 1, 2],     // switch indices to count (or a single index)
    per: [0, 0, -5],   // [dx, dy, dz] added per truthy switch
  },
}
```
`swOffset` may also be an array of `{ sw, per }` entries. If any occluding mover uses `trigger` or `swOffset`, `attachV7` automatically sets `def.swAffectsLight = true`.

---

### 2. Movers (`def.movers` & `def.clouds`)

Each entry is `{ id, motion, target, telegraph? }`.

| `target.kind` | Options | Behavior |
|---|---|---|
| `'wall'` | `{ size:[w,h,d], yaw?, color?, collide=true, occlude=true, t=0 }` | Box collider in `w.boxes` + box occluder in `w.occ` + mesh. |
| `'platform'` | `{ size:[w,h,d], yaw?, color?, collide=true, occlude=false, thin=true, surface='stone', enabledBy? }` | Carries Foto using previous live tick pose (immune to solver calls). Optional `enabledBy: { exposureAt:[x,z], min:0.62, trigger? }` moves collider away and hides mesh when anchor exposure `<= min` (queried via `w.v7.enabled(id)`). |
| `'cloud'` | `{ r=4, sy=0.35, t=0.15, puffs=5, color=0xffffff }` | `puffs` deterministic spherical occluders in `w.occ` + 1 merged mesh. |
| `'occluder'` | `{ shape:'box'\|'sph', size?, r?, sy?, t=0 }` | Invisible occluder in `w.occ` only. |
| `'light'` | `{ shape?:'sph'\|'box', r=3, size?, value=0.75, safe=false, rate?, openF?, sunYMax?, color?, visual=true, pointLight?, lightRange? }` | Data-driven light source read by `w.v7.lightAt(p)` and maxed into exposure live & in solver; when `safe: true`, wins over umbral wall zones and drag. |
| `'drainZone'` | `{ shape?:'box'\|'sph', size?, r?, rate=50, drag?, scaleWithDrainMul=false, swell=true, visual=true }` | Motion-driven umbral wall drain zone read by `w.v7.zoneAt(p)` & `evalRate` (1 translucent slab). |
| `'sun'` | `{ sun:'good'\|'evil' }` | Drives that sun's direction and intensity. |
| `'mesh'` | `{ shape:'box'\|'sph'\|'cyl', size?, r?, color?, cast?, receive? }` | Visual-only moving mesh. |

---

### 3. Exact-Volume Zones (`def.zones`, `game/zones.js`)

Zones perform exact volume tests (not raycasts) in local XZ metres relative to `def.origin`, pure in `(t, sw)`. Each zone renders at most **1 placeholder draw call** (a flat translucent slab or `InstancedMesh` updated each frame).

```js
zones: [
  {
    id: 'staticBand',
    kind: 'wall',            // 'wall' | 'shade' (cloud defaults to 'shade'; mirror is always 'wall')
    mech: 'static',          // or { type: 'sway' | 'rotor' | 'gaze' | 'tide' | 'shutter' | 'front' | 'cloud' | 'mirror', ... }
    shape: { type: 'band', axis: 'x', center: 0, width: 6 },
    rect: [-8, 10, 8, 22],   // optional [x0, z0, x1, z1] bounds
    telegraph: { lead: 2.75, text: 'Optional warning text' }, // optional
  },
]
```

#### Supported Shapes
- `box`: `{ type: 'box', x, z, w, d, yaw? }`
- `band`: `{ type: 'band', axis: 'x'|'z', center, width, rect?: [x0, z0, x1, z1] }`
- `sector`: `{ type: 'sector', cx, cz, r0, r1, arms, armW }` (`armW` in degrees)
- `wedge`: `{ type: 'wedge', cx, cz, r0, r1, armW }` (pivot may be off-map)
- `poly`: `{ type: 'poly', points: [[x, z], ...] }`
- `height`: `{ type: 'height', rect?, elev?: (x, z) => y }` (falls back to `p.y` if `elev` omitted)

#### Supported Mechanics (phase in seconds, formulas match `engine.mjs` in metres)
- **`static`**: stationary shape. Static `'wall'` zones also apply **0.5× speed drag** (live in `updatePlayer`, and `dt / 0.5` in `solver.js`).
- **`cloud`** train: `{ type: 'cloud', axis, from, dir, len, speed, period, phase, count, gap }` (day only; default `kind: 'shade'`).
- **`mirror`**: `{ type: 'mirror', of: zoneId, axis: 'x'|'z', about }` (always `'wall'`; mirrors another zone's footprint).
- **`sway`**: `{ type: 'sway', amp, period, phase }` (oscillates a `band` center sinusoidally).
- **`rotor`**: `{ type: 'rotor', period, phase }` (rotates `sector` arms continuously).
- **`gaze`**: `{ type: 'gaze', center, amp, period, phase, pillars: [[px, pz, pr], ...] }` (triangle-wave wedge sweep; pillars cast an exact perspective lee).
- **`tide`**: `{ type: 'tide', base, amp, period, phase, nightRise }` (`'wall'` where elevation `< level`).
- **`shutter`**: `{ type: 'shutter', segs: [[a, b], ...], axis?, period, open, step, phase }` (segments open sequentially).
- **`front`**: `{ type: 'front', axis, dir, base, push, braziers: [swIdx...], amp, period, phase, nightPush, eclipsePush }` with `reach = base - push * lit + amp * (0.5 + 0.5 * sin(2π(t + phase) / period)) + extras`. Sets `def.swAffectsLight = true` automatically.

#### Zone Gameplay Rules
- **`kind: 'wall'`**: drains `w.rules.wall` (default **50/s**, not scaled by `drainMul`) and replaces the normal sun/dapple/shade rate. Static walls drag Foto to half speed; moving walls have **no drag**.
- **`kind: 'shade'`**: forces open shade (normal shade/night drain) even in direct sunlight (unless overridden by `def.light`, e.g. crystal pool).
- **Lamps are absolute**: inside any lamp ring, status is always `'lamp'` (`+40/s`, no drag), overriding zones, eclipse, and the evil sun.

---

### 4. Eclipse (`def.eclipse`)

```js
eclipse: {
  windows: [[0.40, 0.47]],   // day fractions [f0, f1] (day only)
  swell: 4,                  // metres added to every wall zone & umbral def.walls entry (default 4)
  dim: 'dapple',             // caps good-sun exposure to dapple at best everywhere (default 'dapple')
  lead: 2.75,                // telegraph lead time in seconds (default 2.75)
}
```
- Exposes `w.v7.eclipseAt(t)` and `__game.v7.eclipseAt(t)`.
- Auto-generates `w.events` entries (`{ f: f0, go: false, text: 'Eclipse begins' }` and `{ f: f1, go: true, text: 'Eclipse ends' }`) so the HUD countdown and tick cues work automatically.
- Fires `w.v7.onTelegraph(fn)` with `{ kind: 'eclipse', id, inSec, f0, f1, text }` ~2.75 s before each window starts.
- Darkens and cools the good `DirectionalLight` during the window (placeholder for Art).
- Any `def.walls` spec with `umbral: true` swells outward by `swell` metres as a static umbral wall during the window. Lamps remain unaffected.

---

### 5. Braziers (`def.braziers`, `w.v7.brazier`, `kind: 'set'`)

Braziers are permanent switches (`0 -> 1` only; reset restores `swInit`):
- **Solver nav node**: `{ act: { sw: 0, kind: 'set', label: 'light Terrace Brazier' } }`. Solver only offers `kind: 'set'` when `sw[a.sw] !== (a.v ?? 1)`.
- **Live helper**: declare `def.braziers: [{ id, x, z, y?, sw, name? }]` or call `w.v7.brazier({ id, x, z, y?, sw, name? })`. Builds a simple pedestal + toggleable flame mesh and pushes a standard `w.inter` entry (`pos`, `r`, `label()`, `use()`, `say()`).

---

### 6. Telegraphs & Approaching Evil Light

- **`w.v7.onTelegraph(fn)`**: subscribe to telegraph events (returns unsubscribe function). Event kinds: `'wall'`, `'shade'`, `'evil'`, `'eclipse'`.
- **Moving zones/movers**: declare `telegraph: { lead: 2.75, text? }`. Evaluated at ~4.5 Hz in live play over Foto's position, nearby nav nodes (~10 m), and two rings around Foto (4.5 m and 9 m, skipping lamp rings). When a shape will cover a clear point within `lead` seconds, `w.v7` appends a `w.warns` entry (`key: 'v7_tele_<id>'`) and calls `onTelegraph`.
- **Approaching evil light**: hooked into `updateTelegraphs` to preview evil-sun exposure 2.5 s ahead at Foto's position; sets `creepOwn = true` (feeding the existing creep cue/waver/music dip) and calls `onTelegraph({ kind: 'evil', ... })`.

---

### 7. Two Suns, Evil HUD & Cues (`def.suns`)

```js
suns: {
  good: { color: 0xffe8c0, intensity: 1, effect: 'charge', motion: null },
  evil: {
    color: 0xff3a2a,
    intensity: 1,
    effect: 'drain',         // 'drain' | 'charge' | 'none'
    rate: 40,                // default 40 (threshold 0.26)
    threshold: 0.26,
    shadows: true,           // high quality only
    window: [0.04, 0.96],
    motion: { type: 'arc', az: [180, 0], el: 50, window: [0.04, 0.96] },
    sector: { pivot: [-40, 60], halfAngle: 18, rect: [-16, 0, 16, 120] }, // optional: confines evilAt to a sweeping sector (or array of sectors)
  },
}
```
- **Statuses**: legacy `status` stays in `'sun' | 'dapple' | 'shade' | 'lamp'` so existing HUD/tests stay compatible. Separate `__game.v7.status` reports `'burning'` when evil drain is active and `'umbral'` inside a wall zone.
- **Post-HUD hook**: overwrites `ui.status` (`'🔥 BURNING'` red / `'▮ UMBRAL WALL'` violet) and adds an inline rim to `#meter`.
- **Death lines**: `deathCause` stays `'shade'`, with custom lines `"The Counter-Sun burned away Foto's light."` (burning) and `"The umbral wall swallowed Foto's light."` (umbral wall).
- **Phone-friendly visual + audio cues (all presets)**:
  - Red-violet ground tint where evil exposure > threshold on a 2 m grid around Foto (radius 14 m), updated at ~4.5 Hz in **1 draw call** (`InstancedMesh`, 2-point visual samples on mobile/low).
  - Red rim on Foto's light ring and halo while burning (violet in umbral wall).
  - Synthesized `'burn'` SFX cue logged in `sfxLog` on entering `'burning'`.

---

### 8. Time-Based Low-Light Warning (`game/warn.js`)

```js
import { lowLightWarnDue } from './warn.js';
lowLightWarnDue({ meter, drainPerSec, enteredWall, latched }); // -> boolean
```
Used on v7 levels (`W.v7` present; legacy levels keep `meter < 40`): fires `'warn'` when `meter / totalDrainPerSec <= 4` s (using total drain including evil sun + zones) or immediately upon entering an umbral wall.

---

### 9. Maze Walls (`def.walls`) & Start Lamp (`def.startLamp`)

- **`def.walls`**: `{ height, thick, color, occlude, t, umbral?, segments: [[x1,z1,x2,z2]...], rects: [[x,z,w,d,yaw?]...] }` (or an array of specs). One merged mesh per spec. Setting `umbral: true` marks its boxes to swell by `eclipse.swell` metres during eclipses.
- **`def.startLamp`**:
  - Coordinates form: `{ x, z, y?, kind?, name?, face?, offset?: [0, 1.2] }` (builds lamp).
  - Reference form: `{ lamp: 'Existing Lamp Name', face?, offset?: [0, 1.2] }` (attaches to a lamp built in `def.build`).
  - If `face` is omitted, faces toward the first nav room automatically. Sets `checkpoint = w.startLamp`.
  - **Dev assert**: logs `console.warn` (never `console.error`) if start-to-lamp distance exceeds `1.5 m`, and exposes `__game.v7.startCheck` (`{ ok, dist, maxDist: 1.5, lamp, inRing, warned }`).

---

### 10. Audio Hooks (`game/audio-hooks.js`)

`game/audio-hooks.js` exports `hooks` (no-op defaults for every hook), `setAudioHooks(impl)` (merges `impl` into `hooks` via `Object.assign`), `resetAudioHooks()`, `hookLog` (rolling log of the last 200 calls, exposed on `__game.v7.hookLog` and `window.__lumenAudioHooks`), and `clearHookLog()`. The engine calls hooks strictly from the live update loop — **never from `solver.js`** — and runs cleanly with the no-op defaults.

#### Official Hooks

| Hook | Signature | Behavior & Throttling |
|---|---|---|
| `onMoverTelegraph` | `(type, dir, eta, kind?)` | Fires once per approach. `type` is `'wall' \| 'platform' \| 'cloud' \| 'evil' \| 'eclipse'`; `dir` is a unit vec3 `[x, y, z]` from Foto toward the mover (or `null` for `'eclipse'`); `eta` is seconds until arrival/event. Optional 4th arg `kind` selects a character cue. |
| `setUmbral` | `(proximity, inside)` | ~10 Hz (immediate on `inside` flip). `proximity` in `0..1` (`1` at/inside nearest umbral wall, `0` at `>= 6 m`); `inside` is `false` inside any lamp ring. |
| `setBurning` | `(on)` | Discrete (on change). `true` while evil-sun drain is active on Foto. |
| `onLampArrive` | `()` | Fires when Foto walks into a lamp ring (debounced ~2 s; suppressed on initial spawn inside `startLamp`). |
| `setFastForward` | `(on)` | Discrete (on change). `true` while lamp `waiting` or `sunSkip` is active (not 45× `resting`). |
| `setRoomRole` | `('rest' \| 'combine' \| 'default')` | Discrete (on change). `'rest'` while at a lamp or waiting; otherwise the matching room's `role` from `def.rooms: [{ rect:[x0,z0,x1,z1], role }]` or zone `role`; `'default'` for ordinary rooms. |
| `setEclipse` | `(t)` | ~10 Hz. `0` outside; ramps up (`0 -> 0.65`) during the 3 s approach, reaches `1` inside the window (crossing `0.7` going up), and ramps back to `0` after the window (crossing `0.3` going down). |
| `setBrazierChord` | `(n)` | Discrete (on change). Number of currently lit braziers across `def.braziers` / `front` zones. |
| `setGaze` | `(near, inLee)` | ~10 Hz (immediate on `inLee` flip). `near` in `0..1` proximity to the sweeping gaze wedge; `inLee` boolean when shielded behind a pillar. |
| `onRimeLanternRelight` | `()` | Triggered by `w.v7.relightRimeLantern()` (L8 finale). Suppresses `onLevelResolved()` on `levelDone()`. |
| `setTimeToDark` | `(seconds)` | ~10 Hz (immediate on entering/leaving drain or crossing `<= 4 s`). Seconds of light left at total drain (evil + zones included), or `Infinity` when not draining. |

#### Optional Extra Helpers (No-Op Defaults Included)

- `onLampRest()` — called when pressing E to rest/wait at a lamp (fades a recent `onLampArrive` settle).
- `onLevelResolved()` — called from `levelDone()` alongside `sfx('chime')` on v7 levels that did not trigger `onRimeLanternRelight()`.
- `setSurgeTension(amount)` — manual `0..1` tension helper (`w.v7.setSurgeTension(x)`).
- `setGazePan(pan)` — stereo pan `-1..1` toward the active gaze pivot (~10 Hz while `near > 0`).

#### Optional 4th Argument `kind` (`VALID_TELEGRAPH_KINDS`)

Movers and zones may declare `audioKind: '<kind>'` (or `telegraph: { kind: '<kind>' }`, or `kind: '<kind>'` on movers). Exact valid values (matching `audio/v7/INTEGRATION.md`):

- Clouds & mirrors: `'cloud'`, `'train'`, `'blacktwin'`
- Swaying boughs: `'bough'`, `'bough-creak'` (end of each swing), `'bough-hiss'` (crossing walkway)
- Tides: `'tide'`, `'tide-swell'` (3 s before swell), `'tide-ebb'` (at crest/ebb)
- Moonpetals, orrery & louvres: `'moonpetal'`, `'orrery'`, `'louvre'` (**1.00 s** before a shutter span opens)
- Hour-gates & light-bridges: `'hourgate'`, `'hourgate-open'`, `'hourgate-close'` (**3 s** before close), `'bridge'`, `'bridge-appear'`, `'bridge-fade'` (**1.5 s** before fade)
- Fronts, islets, pools & sun-swing: `'front'`, `'islet'`, `'pool'`, `'pool-leave'` (2.5–3 s before leaving), `'sunswing'`
- Plain `'evil'` and `'eclipse'` omit the 4th argument.

Levels with scripted events can also call `w.v7.emitMoverTelegraph(type, dir, eta, kind)` directly.

---

### 11. Art-Readiness Surface (`w.v7.expAt`, `makeExpAt`, `w.v7.fx`, Moonpetals)

#### Future-Time Pure Exposure Query (`w.v7.expAt` & `makeExpAt`)
```js
import { makeExpAt } from './movers.js';

const expAt = makeExpAt(w);              // closure bound to w.v7.expAt
const { good, evil } = w.v7.expAt(x, z, clockT + 2.75);
```
- Evaluates world `(x, z)` at ground `y` (via `K.findGround(x, z, P.pos.y + 2)` or `w.floorY`) at any level time `t` (wrapped into `day + night`, e.g. `clockT + 2.75` for `v7fx.js`'s `evilTint` 2.75 s pre-warn edge).
- Uses the exact **6-sample rule** (`SAMPLES` / `SAMPLES_HIGH`) on every quality preset (`high`, `mobile`, `low`).
- **Pure / non-disturbing**: saves and restores `curT`, `curSw`, `K.sunDir`, good/evil sun states, and mover poses/colliders/occluders in a `finally` block without touching visual meshes or scene transforms.
- Honours lamps (absolute: `{ good: 2, evil: 0 }`), eclipses, zones, moonpetal pools, `def.light`, moving occluders, and both suns.
- Also exposed for tests on `__game.v7.expAtTime(x, z, t)` and `__game.v7.makeExpAt(w)`.

#### Level Data for Art (`w.v7.fx` & `__game.v7.fx`)

| Field | Shape & Notes |
|---|---|
| `origin` | `[OX, OZ]` level world origin in metres. |
| `lamps` | Live getter returning `w.lamps` (`K.lamps`) entries with `{ pos, r, name }` (feed directly to `fx.setLamps(w.v7.fx.lamps, Foto.x, Foto.z)`). |
| `rooms` | Normalized array from `def.rooms`: `[{ id, rect, worldRect, role, from, travel, counterSunMode }]`. `from` is the per-room Counter-Sun bearing in degrees (`atan2(dz, dx)`, e.g. L8 R2–R3), or `null` when using the default beside-sun home. |
| `roomAt(xOrP, zOpt)` | Returns the room entry matching world `(x, z)` (or `Vector3`), or `null`. |
| `shutters` | `[{ id, axis, rect, origin, mech: { segs, period, open, step, phase }, opens: [[tOpen, tClose], ...] }]` where each `[tOpen, tClose]` is that span's open window within `[0, period)`. Every frame in `tick()`, each closed span fires `hooks.onMoverTelegraph('wall', dir, 1.0, 'louvre')` (and `onTelegraph({ kind: 'louvre', ... })`) **1.00 s** before opening. |
| `gazes` / `gaze` | `gazes`: `[{ id, origin, rect, from, lead, mech: { cx, cz, r0, r1, arms, armW, center, amp, period, phase, pillars } }]` (ready to pass directly into `fx.gaze(g)`). `from` (deg, `atan2(dz, dx)`) resolves from zone `from` -> `mech.from` -> matching room `from` -> bearing from rect center to pivot. `gaze` is `gazes[0] \|\| null`. |
| `eclipse` / `eclipseWindows` | `eclipse`: `{ windows: [[t0, t1], ...], windowsF: [[f0, f1], ...], swell, dim, lead }` (or `null` if no eclipse), with `windows` converted to **seconds** on the level clock (`f * w.day`). `eclipseWindows` is `[[t0, t1], ...]` (or `[]`). |
| `moonpetals` | Live array of `[{ id, x, z, y, local: [lx, lz], r, lightRange, openF, rate, pointLight }]` (default `r = 3.0`, `openF = 0.93`, `rate = +12/s`). At dusk/night (`tw >= openF * day`), the `+12/s` safe zone applies strictly inside `r` and wins over tide/wall zones; any attached `THREE.PointLight` has `distance` capped at `<= 1.3 * r` (`<= 3.9 m` for `r = 3.0`). |
| `evil` | `{ threshold, rate, effect, window, windowSec }` (or `null` when no evil sun). |
| `expAt` | Reference to `w.v7.expAt(x, z, t)`. |

---

## Gate Helpers & Solver Integration

- `w.v7.clear(id, ax, az, bx, bz, pad = 0.4)` — `true` if mover `id`'s footprint does not intersect the padded 2D segment.
- `w.v7.near(id, x, z, r, opts?)` — `true` if mover `id`'s local center is within `r` of `(x, z)`, optionally filtered by height (`opts: { y: [lo, hi] }` or `{ y: targetY, yTol: 1.0 }`).
- `w.v7.enabled(id)` — `true` if mover `id`'s `enabledBy` exposure check is currently satisfied (always `true` when `enabledBy` is not declared).
- `w.v7.lightAt(p, t?)` — max active exposure value (`0..1`) from `kind: 'light'` movers and active moonpetals at world point `p`.
- `w.v7.at(id)` — `{ p, world, yaw, u, kind }` (`at(id).p[1]` gives the mover's local `y`).
- `w.v7.zoneAt(p, t, sw)` — `{ hit: 'wall'|'shade', staticWall, zoneId, rate?, drag? } | null`.
- `w.v7.evalRate(p, t, sw)` — `{ rate, drag, zone, evil, evilExtra, good, eclipse }` (shared rule kernel for `solver.js`).

`solver.js` samples `w.v7.evalRate` on 0.5 s buckets, divides edge step `dt` by `drag` (`0.5` inside static walls), and supports `kind: 'set'` nav acts.

---

## Determinism & Performance Notes

- Never call `Math.random()` inside `evalMotion`, `evalZoneHit`, or `apply`.
- Every mover and zone state is a pure function of `(t, sw)`.
- Each zone renders in at most 1 draw call; the evil ground tint grid is 1 `InstancedMesh` draw call; each wall spec is 1 merged mesh.
- Both sandboxes (`sandbox-movers` and `sandbox-zones`) stay well under 100 draw calls and well under 16 ms/frame at 4× CPU throttle on mobile/low.

## Level List, Prologue Removal, Save Keys, and `?legacy`

- **Default v7 list**: `LEVELS[0]` stays the hidden Sunlit Vale (`W0`, used as the start-screen backdrop so world indexing is unchanged). `LEVELS[1..8]` are `V7_LEVELS` (`v7-first-light` through `v7-rimeglass-crevasse`).
- **Prologue removal**: the level-select menu (`MENU_ORDER`) and Play entry point (`firstUnsolved()`) hide `LEVELS[0]` and start at `1. First Light` (with a `Tutorial` subtitle) through `8. The Rimeglass Crevasse`.
- **Save keys (`'v7-'` prefix)**: every redesigned level id is prefixed `'v7-'` (e.g. `'v7-first-light'`), stored in `lumenSolved2` / `lumenBadges2`, so legacy v6 progress (`'first-light'`, `'elder-canopy'`, etc.) never marks redesigned v7 levels solved.
- **URL params**:
  - `?level=N` (`1..8`) or `?level=v7-<slug>` opens v7 level `N` directly (and `?level=sandbox-movers` / `?level=sandbox-zones` loads the URL-only sandboxes without adding them to the level menu).
  - `?legacy` restores the original v6 level list `[vale, first-light, elder-canopy, prism-hollow, sundial-temple, drifting-isles]` and legacy menu ordering so legacy regression tests can run with `&legacy`.
