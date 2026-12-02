# Orbits: the three-body sky (v7.2 engine)

Every level can describe its sky as three bodies: the **good sun**, the **bad sun** and **Foto's world**. The orbit def
is the single source of truth for where both suns are at level-clock time `t`. The same numbers drive:

- the sky (good-sun disc in the sky shader, the bad sun as an inverse light, also in the sky shader)
- the good sun's light, shadows and `sunExposure` raycasts (shade lanes)
- the bad sun's anti-light, its drain rule, `sector` lanes and lee shadows (`suns.evil`: rate, threshold, window, sector)
- the solver (`K.setSunAt(t)` → `W.v7.sunAt`) and the playtest hooks (`?fast`, `__game.step`, `?norender`)

It is pure and deterministic: a pose is a function of `(t, switches)` only, with no frame-rate dependence.

Code: `game/orbits.js` (math and compile), `game/movers.js` (motion type `sunorbit`, the sky and anti-light hookup),
`game/main.js` (sky-shader uniforms `uAnti` and `uAntiK`). Tests: `tests/orbits.mjs` (node) and `tests/orbit-sky.mjs` (browser).

## Levels without an `orbit`

They behave exactly as before. The good sun follows the legacy day arc (`LEGACY_GOOD_ORBIT`), and `suns.evil.motion` (if any)
and the Counter-Sun prop are unchanged. As of v7.2, only L1 has an orbit def, and L2–L8 are untouched.

## Sky convention

Directions use **compass bearings in degrees**:

- 0 = north (+z, the way Foto travels)
- 90 = east (+x)
- 180 = south (−z)
- 270 = west (−x)

Elevation runs from 0 (horizon) to 90 (zenith).

## Def format

```js
orbit: {
  world: {                       // Foto's world (optional). Turns the WHOLE sky about the vertical.
    yaw: 0,                      //   constant offset, degrees (bearing + yaw)
    precess: {                   //   wobble: amp * sin(2π (t/period + phase)) + drift * (t/period) degrees
      amp: 0, drift: 0,
      period: 'cycle',           //   'cycle' (day + night) | 'day'
      phase: 0,
    },
  },
  good: { /* body */ },          // omit to keep the legacy day arc
  evil: { /* body */ },          // omit to keep suns.evil.motion (or no bad sun)
  eclipse: {                     // optional. A conjunction (the suns closer than sepDeg) becomes an eclipse window,
    sepDeg: 8,                   //   fed to the existing eclipse rule (dim, swell, telegraphs). Ignored if def.eclipse is set.
    swell: 4, dim: 'dapple', lead: 2.75, step: 0.25, minDur: 1,
  },
  look: {
    evil: 'anti',                // 'anti' (default): dark disc and inverse light. Anything else keeps the v7.1 violet sprite.
    dormant: 0.55,               // sky strength of the bad sun while it is not draining (0..1)
    antiLight: 1.25,             // strength of the subtractive (negative) directional light while it drains
  },
}
```

### Body

A body is either an **orbit** or a **keyed sky path**.

**Timing, shared by both forms:**

| field | meaning |
|---|---|
| `period` | seconds, `'day'` or `'cycle'` (good default `'day'`, bad default `'cycle'`) |
| `phase` | 0..1 offset of the progress `u` |
| `mode` | `'loop'` (`u` 0→1 and repeat), `'pingpong'` (0→1→0), `'clamp'` (0→1 and hold) |
| `ease` | `'smooth'` for smoothstep on `u` |
| `trigger` | `{ sw, on, rest }`: a switch freezes the body at `u = rest` while inactive (same as mover motions) |
| `on` | drain windows in `u`, e.g. `[[0.24, 1]]`. Outside them the body is *resting*: visible but no drain. Default: always on. |
| `ramp` | linear ramp (in `u`) at the inner edges of `on` windows |
| `intensity` | multiplier on the body's drain intensity |

**Orbit form:**

| field | meaning |
|---|---|
| `sweep` | `[a0, a1]` degrees of orbit angle covered as `u` goes 0→1 (default `[0, 360]`) |
| `node` | bearing of orbit angle 0 on the horizon (where it rises) |
| `tilt` | the plane's tilt from vertical toward bearing `node + 90`. 0 passes through the zenith, 90 lies flat (circles the horizon). |
| `lat` | lifts the body off its plane toward the pole, which makes a small circle. With `tilt: 90`, `lat` is the constant elevation. |

**Keyed form:** `keys: [{ at: u, az: bearing, el: elevation, i?: 0..1 }, ...]`. The bearing goes the shorter way round and the
elevation is linear.

### What the engine guarantees

- `__game.v7.orbitAt(t?)` returns a pose:
  `{ f, isDay, good, goodAzEl, evil, evilAzEl, evilI, sepDeg, eclipse }`.
  This is what the sky draws and what the rules use, at the same `t`.
- `__game.v7.orbit` returns `{ def, anti: { k, active, act } }`. `k` is the sky strength of the bad sun right now.
- By day, the bad sun is always in the sky. It is a smaller, fainter dark disc while resting, and a full dark disc with a
  dark-violet corona and dark rays while draining. In L1 the act ladder (`acts.js`: hidden → smudge → full) scales it to
  ×0.6 → ×0.8 → ×1.
- Anti-light is a **negative** directional light (colour 0.45, 0.95, 0.4, so green is removed most and the ground darkens
  toward violet). Shadows still work: the lee behind a stone is *not* darkened, which is the same lee the drain rule uses.
  On presets without shadow maps (mobile, low) the whole view dims a little instead. The ground tint cue for exposed cells
  is dark violet (0x3a1466).
- Draw calls: +0. The bad sun is drawn inside the existing sky shader. The fixed Counter-Sun prop is hidden on orbit levels.

## L1 (placeholder, waiting on the Level Designer)

`game/levels-v7.js` → `L1_ORBIT` reproduces the v7.1 timing, so every L1 solver plan is unchanged:

```js
{
  world: { yaw: 0, precess: null },
  good: { ...LEGACY_GOOD_ORBIT },  // period 'day', clamp, sweep [0,180], node 90, tilt 29.39
  evil: { period: 20, mode: 'pingpong', sweep: [-34, 34], node: 270, tilt: 90, lat: 20, on: [[0.24, 1]], ramp: 0.01 },
}
```

The bad sun circles 20° above the western horizon, sweeping bearing 236 → 304 and back every 20 s, and rests for the first
quarter of each sweep. The two suns pass within ~5° near f ≈ 0.85–0.90 (a visual conjunction). No eclipse rule is attached
in L1 yet.

## Recipes for the Level Designer

- **A sun that climbs higher on later levels:** lower the good sun's `tilt` (0 = straight overhead).
- **A sunrise in the north-east:** set the good sun's `node: 45`.
- **A bad sun that orbits the whole sky once a cycle:** `evil: { period: 'cycle', mode: 'loop', sweep: [0, 360], node: 0, tilt: 70, lat: 0 }`.
- **A bad sun that chases the good one:** give both the same `node` and `tilt`, offset the bad sun's `phase`, and add
  `eclipse: { sepDeg: 6 }` to turn each catch-up into an eclipse beat.
- **A world wobble that re-aims every lee once per cycle:** `world: { precess: { amp: 25, period: 'cycle' } }`.
  Re-check the solver: every sector `pivot` and lee is fixed in level space, but the suns move.
- **A hand-drawn path:** `keys` with bearings and elevations (for example, a sun that dips behind a ridge then reappears).

After any change, run `node tests/orbits.mjs`, `node tests/orbit-sky.mjs` and `node tests/levels-v7.mjs <level id>`. The
solver must still find margin plans, and the rush and naive negatives must still fail.

# Art hooks (models for clouds, trees, the gate and props)

`game/art-hooks.js`. Art drops models into a level as data. A model is only a skin: colliders, occluders and shade rules
stay exactly as authored. Names that are not loaded fall back to today's visuals, so data can reference a model before it ships.

```js
art: {
  models: {                          // mover id, or a target kind: 'cloud' | 'wall' | 'platform'
    pastureGate: 'Gate_Pasture',     //   string = AssetLib node name
    sluiceGate: { node: 'Gate_Sluice', fit: 'box' },   // fit: 'box' (default), 'height', 'none'; plus yaw and scale
    cloud: 'Cloud_Cumulus_A',        //   every cloud mover; a cloud's box is [2r, 2r*sy, 2r]
  },
  swap: { Tree_Elder_A: 'Tree_Meadow_A' },   // merged L1 set-dressing: rename trees and props
}
```

A mover can also set `target.model`. New nodes must be in a loaded pack: add the GLB to `game/assets/packs/` and to
`PACK_NAMES` in `game/main.js`, or put them in `assets/v7/lumen-v7.glb`. L1 ships `art: { models: {}, swap: {} }`, empty
until Art's new models land.
