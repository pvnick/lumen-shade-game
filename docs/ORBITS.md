# Orbits: the three-body sky (v7.2 engine)

Each level has three bodies: the **good sun**, the **counter-sun** (the bad, dark-violet sun) and **Foto's world**. The
Level Designer specs a unique pattern per level (see `design/levels/v7/grounded/ORBIT-L1.md`, design/levels `de6e298`, and
`TEMPLATE.md`). The pattern is **data on the level def**, and one direction per body at level-clock `t` drives everything:

- the sky (the good-sun disc and the inverse counter-sun, both in the sky shader)
- the lights, shadows and `sunExposure` raycasts (shade lanes)
- the counter-sun's drain (`suns.evil`: rate, threshold, window, sector)
- the solver (`K.setSunAt(t)` → `W.v7.sunAt`) and the playtest hooks (`?fast`, `__game.step`, `?norender`)

It is pure and deterministic: a pose is a function of `(t, switches)` only.

Code: `game/orbits.js` (math), `game/movers.js` (motion type `sunorbit`, the inverse look, the anti-light),
`game/main.js` (sky-shader uniforms `uAnti*` and the visibility ladder). Tests: Level 1's orbit, sky and anti-light checks run in
`scripts/test-l1-regression.mjs`.

## Azimuth convention

This is the engine and LD convention, the same as `v7fx.bearingDir` and `rooms[].from`:

- `0°` = east (+X)
- `90°` = north (+Z, the way Foto travels)
- `180°` = west (−X)
- `270°` = south (−Z)

Elevation is measured in degrees above the horizon.

## Where the pattern lives (LD ORBIT-L1.md)

| body | data | notes |
|---|---|---|
| good sun | `suns.good` `{ intensity, effect: 'charge', motion }` | `motion: null` → the built-in day arc in `setSunAt` (east → south → west; `LEGACY_GOOD_ORBIT`). L1 keeps it null. |
| counter-sun | `suns.evil` `{ color, intensity, effect: 'drain', rate, threshold, window, motion, sector, telegraph, look }` | `motion` is any mover motion: `keys` (L1's EVIL_MOTION), `arc`, `orbit`, or the new `sunorbit`. |
| Foto's world | rooms / events / marks / zone `windows` | The visibility ladder (`rooms[].counterSunMode`, `events[].fx.counterSunMode`) and the shutters that the orbit explains. For a spinning or wobbling sky, use `world` in a `sunorbit` motion (below). |

Drain suns **default** to the inverse look (LD ORBIT-L1.md, design/levels `431aace`). L1 does not set `suns.evil.look`.
The old additive disc is opt-out: `look: { kind: 'legacy' }` (also `'additive'`). Paul's L1-only scope: L2–L8 currently
opt out, so they still look like v7.1. The one-line switch is `V72_INVERSE_DRAIN_ON_L2_L8` in `game/levels-v7.js`
(flip it to `true`, and you can drop the explicit `legacy` look on later levels).

### `suns.evil.look`

```js
look: {
  kind: 'inverse',   // default for effect: 'drain'. Dark-violet hole in the sky, thin purple rim (colour = suns.evil.color, 0xb828ff on L1)
  // kind: 'legacy', // opt out: keep the v7.1 additive disc + warm core sprites (also 'additive')
  bloom: false,      // no additive glow (the v7.1 additive disc and warm core sprites are hidden)
  rest: 0.55,        // optional: sky strength while the pendulum rests (motion key i = 0)
  antiLight: 1.25,   // optional: strength of the subtractive light while it drains
}
```

What `inverse` does:

- **Sky.** The disc sits at the counter-sun's live direction inside the sky shader. It adds 0 draw calls and needs no
  billboard. It shows a near-black disc, a dark-violet corona with slow dark rays, and a thin rim in `color`.
- **Visibility ladder (visual only).** `hidden` → not drawn, `faint` → about ×0.2 with a smaller disc (Act 1 from t0,
  and the post-win park), `smudge` → ×0.45, `full` → ×1. `faint` is drawn by day even **outside** the drain window;
  gameplay intensity stays 0 (Act 1 light samples match v7.1). Inside the window the resting part of a leg (key `i = 0`)
  is drawn at `rest`. After the win (`keepCounterSunHorizon` + `counterSunMode: 'faint'`), the disc parks at azimuth
  180° / elevation 20°, faint, and drain + anti-light stay off even if the clock is still inside `[0.24, 0.96]`.
  `setOrbit` sends `faint`, not `hidden`. The fixed v7fx Counter-Sun prop is hidden on these levels.
- **Light.** The DirectionalLight has **negative** intensity. It subtracts (0.45, 0.95, 0.4), so the lit ground darkens
  toward violet instead of being filled with purple key light. Its shadow (the lee of a stone) is not darkened.
  On presets without shadow maps the effect is a mild overall dim. The light is off in `faint` / `hidden` and after the win.
- **Unchanged.** Drain windows, threshold, sector, telegraphs, audio hooks and the violet burn tint (0xb82460) all work as before.

### Motion type `sunorbit` (for later levels)

This is the compact orbit form of a sun path. It is used as `suns.good.motion` or `suns.evil.motion`, or written once
as a top-level `orbit: { world, good, evil, eclipse }` that the engine copies into `suns.*.motion`.

| field | meaning |
|---|---|
| `period` | seconds, `'day'` or `'cycle'` |
| `phase` | 0..1 offset of the progress `u` |
| `mode` | `'loop'`, `'pingpong'` (one period = there and back), or `'clamp'` |
| `ease` | `'smooth'` for smoothstep on `u` |
| `trigger` | `{ sw, on, rest }`, as for mover motions |
| `sweep` | `[a0, a1]` degrees of orbit angle covered as `u` goes 0→1 |
| `node` | azimuth where orbit angle 0 sits on the horizon |
| `tilt` | tilt of the plane from vertical toward azimuth `node − 90` (0 = through the zenith, 90 = flat, circling the horizon) |
| `lat` | constant offset toward the pole, which makes a small circle (with `tilt: 90`, the elevation) |
| `on`, `ramp` | drain windows in `u` (outside = the pendulum rests, `i = 0`), with a linear ramp at inner edges |
| `keys` | alternative keyed sky path: `[{ at: u, az, el, i? }]`, shortest-arc azimuth |
| `world` | Foto's world, which turns the whole sky: `{ yaw, precess: { amp, drift, period: 'cycle' or 'day', phase } }` (azimuth + yaw) |

The top-level `orbit.eclipse: { sepDeg, swell, dim, lead }` turns each conjunction (the suns closer than `sepDeg`, good
sun up) into a window of the existing eclipse rule.

Equivalences (the old node unit check, `tests/orbits.mjs`, was retired because it could not start):

- The built-in day arc is `LEGACY_GOOD_ORBIT = { period: 'day', mode: 'clamp', sweep: [0, 180], node: 0, tilt: 29.39 }`.
- L1's Western Gaze (EVIL_MOTION keys) is `{ period: 20, mode: 'pingpong', sweep: [-34, 34], node: 180, tilt: 90, lat: 20,
  on: [[0.24, 1]], ramp: 0.01 }`, to within 0.7° of azimuth with the same drain gate. L1 keeps LD's keys as written.

## L1 (as specified in LD ORBIT-L1.md)

- **Good sun (Dawn Hearth):** `motion` null, so it follows the built-in arc.
- **Counter-sun (Western Gaze):** `EVIL_MOTION` keys unchanged (elevation 20°, azimuth 180 ± 34), `window [0.24, 0.96]`,
  sector unchanged. L1 does not set `suns.evil.look` (inverse is the drain default).
- **Ladder:** Act 1 `faint` (visual only, intensity 0, `setOrbit` sends `faint`). It grows to smudge at
  `b3_quiet_rise` and full at `b5_gaze_opens`. After `b6_relight_resolve` (`keepCounterSunHorizon` + `faint`), it
  parks low-west at el 20°, faint, with drain and anti-light forced off inside the window.

The two suns pass within ~5° around f ≈ 0.85–0.90 (a visual conjunction). No eclipse rule is attached.

The motion keys are canonical: `period: 20` is the full ping-pong round trip (~10 s per leg, including ~2.4 s of rest
at the start of each leg, `u < 0.24`). LD is correcting the '5 s per swing' line in ORBIT-L1.md.

# Art hooks (models for clouds, trees, the gate, fences, logs and props)

`game/art-hooks.js`. A model is only a skin: colliders, occluders and shade rules stay as authored. A name that is not in
a loaded pack falls back to today's visual. Models are dress only (`cast: false` unless `cast: true` is set).

```js
art: {
  models: {                                   // mover id, or target kind 'cloud' | 'wall' | 'platform'
    pastureGate: 'Gate_Pasture',              //   AssetLib node; skins the box, keeps the mover collider and motion
    sluiceGate: { node: 'Gate_Sluice', fit: 'box' },   // fit: 'box' (default) | 'height' | 'none'; yaw, scale, cast
    cloud: 'Cloud_Puff',                      //   every cloud mover (slot [2r, 2r*sy, 2r]); the analytic puffs stay the occluders
  },
  walls: {                                    // def.walls by id: tile a section model along each segment
    fences: { node: 'Fence_Meadow', section: 2.1 },
    jumpLogs: { node: 'Log_Oak' },            //   no section = one piece stretched over the segment
  },
  zones: {                                    // def.zones by id: tile a section model over the zone box (rules + umbral stay)
    hedgeS: { node: 'Hedge_Row', section: 4.2 },
    hedgeN: { node: 'Hedge_Row', section: 4.2 },
    driftHedgeW: { node: 'Hedge_Row', section: 4.2 },
  },
  sky: {                                      // sky dressing, placed only when the node is in a loaded pack
    cloudBank: { node: 'Cloud_Bank', fit: 'none', slots: [[lx, y, lz, yaw?, scale?], ...] },
  },
  swap: { Tree_Oak_A: 'Tree_Oak_A2' },        // merged L1 set-dressing: rename trees and props
}
```

L1 is pre-wired to LD's model list: `Gate_Pasture`, `Gate_Sluice`, `Cloud_Puff`, `Fence_Meadow`, `Log_Oak`, `Hedge_Row`
and `Cloud_Bank`. None is in a pack yet, so L1 renders as v7.1 (procedural fallback). Art will deliver GLBs on the `art`
branch later, with pack/file names, axes/yaw and scale. To ship them, add the GLB to `game/assets/packs/` and to
`PACK_NAMES` in `game/main.js` (or put them in `assets/v7/lumen-v7.glb`).

Slot axes: a wall slot is `[thick, height, segment length]`, with the length along the model's Z. Set `yaw: Math.PI / 2`
for a fence authored along X. A zone slot uses the box's shorter side as width and tiles along the longer side.

## Audio (Sound patches 0007 + 0008, audio branch a940330)

The orbit drives Sound's L1 orbit-phase cues through two hooks in `game/audio-hooks.js` (no-op by default, implemented in
`game/audio/v7/v7audio.js`). Both are called from `updateAudio` in `game/movers.js`, which runs at about 10 Hz:

| Hook | When | Arguments |
| --- | --- | --- |
| `setOrbit(mode, intensity, az, u)` | When the mode flips, or when something moved (intensity ≥0.02, az ≥2°, u ≥0.02) | `mode`: on inverse-look levels this is the same ladder the sky is showing (`antiSun.mode`: event override, else room `counterSunMode`). `intensity`: live `curIntensity`. `az`: `dirToBearingEl(evil dir)` in this file's convention (0 E, 90 N, 180 W). `u`: motion leg position. |
| `onMoverTelegraph('evil', dir, 2.75, 'gaze-pulse')` | Once, `suns.evil.telegraph.lead` (2.75 s) before an intensity rise 0→1, `full` only | Direction of the bad sun at the rise |
| `onSundialMark(label, f)` | Once per crossing of each `def.marks[].f` | v7audio ticks (orrery-tick) only for `/ridge/i`. On L1 today that is East Ridge at f 0.52; it moves with LD's f 0.47 once v7.1.1 lands that data |

The last values sent are on `__game.v7.orbit.anti.audio`. `scripts/test-l1-regression.mjs` checks the following (it replaced `tests/orbit-sky.mjs`):
- Act 1 sends only `faint`.
- Act 2 sends only `smudge` and no gaze-pulse.
- Act 3 sends `full`, with az inside 146–214 and at least one gaze-pulse.
- East Ridge fires exactly once.

Patch 0007 (bell toll and gate-open cues, plus `audio/sfx/bell.mp3`) is applied as-is. v7.1.1 takes the same patch, so a rebase should resolve trivially.
