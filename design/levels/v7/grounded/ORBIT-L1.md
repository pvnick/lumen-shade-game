# ORBIT-L1 — Dawn Hearth and the Western Gaze

Level 1's three-body pattern: the good sun, the counter-sun (the dark-violet sun), and Foto's dawn-meadow world. The pattern is unique to First Light. It is what opens and closes light and shade in the three puzzles. Encode it as data on the level def. Do not reuse it on a later level. Never name a philosophy.

Today's tuned windows stay as they are (`act3RidgeShade` `[[0, 0.52], [0.62, 0.84]]`, `act3LateGate` `[[0.86, 0.925]]`, always-on `act3WestShade`, `leeSunPatch` at `(0, 3.56, 229)`). The orbit explains those windows; it does not retune them.

**Azimuth convention** (local): `0°` = east (`+X`), `90°` = north (`+Z`), `180°` = west (`−X`), `270°` = south (`−Z`). Elevation is degrees above the horizon. Cycle: `day` 160 s, `night` 40 s, `startF` 0.08. Sundial `f` and zone windows use day-fraction `t / day` (night continues past `f = 1`).

---

## The pattern

### Good sun — Dawn Hearth

A regular gold sun. It is already up at spawn and is the body that drives Act 1 gameplay. The counter-sun is also in the sky from the start, but only as a faint, small violet disc (visual, no drain).

The path is the engine's built-in day arc in `setSunAt` (leave `suns.good.motion` **null** on L1 so this arc is used unchanged; later levels set `suns.good.motion` to deviate):

```
a = π * clamp(t / day, 0, 1)
dir = normalize(cos(a), sin(a) * 0.87, −sin(a) * 0.49)
night (t ≥ day): dir = normalize(−1, −0.25, 0)   // parked below the west horizon
```

| f (day fraction) | Azimuth | Elevation | What Foto sees |
|---|---|---|---|
| 0.00 | 0° (due east) | 0° | Rise. Not played; the level starts later. |
| **0.08** (start) | ≈ 353° / 7° south of east | ≈ 12.5° | `sunDir ≈ (0.969, 0.216, −0.122)`. Charge is already on. Dawn Shrine sits in full sun. The counter-sun is already a faint small disc low west (visual only). |
| 0.24 | ≈ 338° | ≈ 34° | Mid-morning, climbing the south-eastern sky. The counter-sun's drain `window` opens; if Foto has reached Stile (`z ≥ 84`) or lingered to this `f`, the disc grows from `faint` to `smudge`. |
| **0.47** | ≈ 272° (just west of south) | ≈ 60° | East Ridge mark. High day. This is when the basin first becomes traversable (see Two Suns). |
| 0.50 | 270° (due south) | ≈ 60.6° | Noon peak, slightly short of zenith, south of the valley axis. |
| 0.52–0.62 | 270° → ~256° | ~60° → ~58° | First official ridge-clear window. Good sun still high and slightly west of south. |
| 0.84 | ≈ 196° | ≈ 27° | Second ridge-clear begins. Good sun is low in the south-west, throwing long shadows east. |
| 1.00 | 180° (due west) | 0° | Set due west. Night parks the disc below the west horizon. |

Effect: `charge`. Intensity 1. Period: one day (160 s). Phase: locked to `startF`. No extra motion keys on L1.

### Counter-sun — Western Gaze

A visible dark-purple inverse light (`color` `0xb828ff`) that casts darkness (`effect: 'drain'`, `rate` 40, `threshold` 0.26). It is not a second key light.

It stays **low in the west** for the whole window, elevation locked at **20°**, and swings as a pendulum about due west:

- Azimuth: **180° ± 34°** (146° west-north to 214° west-south).
- Formula (already `EVIL_MOTION` in `CODER-L1.md` / `L1.json`):
  ```
  el = 20°,  A = 34°,  uo = 0.25
  dir(a) = (−cos(a) * cos(el), sin(el), sin(a) * cos(el))
  type: 'keys', period: 20, unit: 'f', mode: 'pingpong'
  keys: at 0 / (uo−0.01) intensity 0; at uo / 1 intensity 1
  ```
- Period: **`period: 20`, `mode: 'pingpong'` is the full round trip** (the tested `EVIL_MOTION` keys; same meaning as in `docs/ORBITS.md` / `game/orbits.js`). Each leg is about **10 s**, including a **~2.4 s rest** at the start of the leg (key `i = 0` for `u < 0.24`, then a 0.1 s ramp to `i = 1` at `u = 0.25`). `unit: 'f'` means key `at` values are fractions of that 0..1 `u`. Do not describe this as 5 s per swing or as a 40 s round trip.
- Gameplay intensity is **0** during that rest, then **1** for the rest of the leg. That beat is how the gaze reads as a sweep, not a steady fill.
- Drain window: **`[0.24, 0.96]`**. Outside it, and during a rest, gameplay intensity stays 0 and light samples do not change. The disc can still show in `faint` (Act 1, and the post-win park).
- Sector (Act 3 burn): pivot `[-38, 229]`, `halfAngle` 20, `rect` `[-16, 206, 16, 256]`, `from` 180, telegraph 2.75 s.

### Visibility ladder (tutorial-gentle)

| Act | Rooms / events | What is visible | Gameplay |
|---|---|---|---|
| Act 1 (from `t0` / `startF` 0.08) | `act1_meadow` `counterSunMode: 'faint'`; `b1_dawn` | The counter-sun is already visible: a faint, small violet disc low on the west horizon (sky disc, not a world billboard). The good sun is the readable day body. | Visual only. Gameplay intensity 0. Drain window still closed until `f = 0.24`, so light samples do not change. Move, jump, Use, first lamps. No two-sun read. |
| Act 2 (from `b3_quiet_rise`: `f ≥ 0.24` or `z ≥ 84`) | `act2_spine` / `act2_hedges` `smudge` (×0.45); event sets smudge, no announcement | The disc grows to the smudge over the west ridge. Sky cools to bruised rose-slate. | Inked Crossing and Bell in the Drift still run on good-sun charge, umbral walls, the hedge veil, and the drift front. The smudge is flavor and a promise, not the solve. Drain follows the existing `window` + motion keys. |
| Act 3 (from `b5_gaze_opens`: `z ≥ 206`) | `act3_basin` `full` (×1) | Both bodies are readable at once: gold sun in the southern sky, dark-violet gaze low west. | Two Suns. |

After `b6_relight_resolve` (`keepCounterSunHorizon: true`, `counterSunMode: 'faint'`): the good sun warms the knoll; the counter-sun **parks low on the west horizon, faint and non-draining**, even if the clock is still inside `[0.24, 0.96]`.

### How the orbit drives each L1 puzzle

1. **Inked Crossing** (z ≈ 138–178). Morning good sun (f ≈ 0.25–0.33 on the careful path) charges the open lane. The hedge veil and umbral walls close the center until the Crossing mark (`f = 0.31`). The western gaze is only a smudge; it does not own this solve. Careful play waits; rush does not.

2. **Bell in the Drift** (z ≈ 178–210). The good sun is climbing toward the south. Cloud fronts and `driftCloudFront` throw moving shade down the sluice. `driftSunPatch` is a pocket of good-sun charge the fronts cannot take. The Sluice Bell opens the gate. The counter-sun is still a smudge. Careful play waits in the lit patch; “Hold Rest” is **not** required (and does not work off-lamp — see the Coder note).

3. **Two Suns** (Crestwatch z = 210 → First Bloom z = 254). This is the first true three-body read.
   - The **east ridge** (`eastRidgeWall` + `act3RidgeShade`) stands in for the high southern good sun being blocked from the basin floor. Official shade-off windows are `0.52–0.62` and after `0.84`. `leeSunPatch` in the lee of `leeMonolith` lets a careful player enter at the **East Ridge mark `f = 0.47`**, which is why the mark matches 0.47, not 0.52.
   - The **western gaze** owns the open floor once the mode is `full`. Shelter is the lee of the standing stone (and its sun patch). The west apron (local x ≈ −10 to −5) is the evening *good-sun* side — as the good sun sinks west, that lane looks inviting and stays closed by `act3WestShade` (and by ridge shade at `0.74 / 0.78 / 0.82`).
   - The late gap after `0.84` is the low south-west good sun. `act3LateGate` (`0.86–0.925`) still forces a short timing read so no arrival in `0.62–0.90` can walk through without waiting. Late careful waits stay ≤ 40 s.

---

## Coder — sky and orbit system

Keep the orbit as **data in the level def**. Use hooks that already exist. Do not add a general three-body integrator.

### Existing hooks (use these)

- `def.suns.good` — `{ intensity, effect: 'charge' }`. On L1, **do not set `motion`**. `W.v7.sunAt` already defers to `setSunAt`'s east → south → west arc when `good.motion` is null, and that arc *is* L1's Dawn Hearth path. Charge, cloud-shadow projection, and `sunExposure` depend on it. Changing it would invalidate the tuned windows.
- `def.suns.evil` — color, intensity, effect, rate, threshold, `window`, `motion` (keys / period / unit / mode), `sector`, `telegraph`. Already wired in `movers.js` (`evalMotion`, `dirFromPose`, `evalSunsAt`) and in v7.2 `game/orbits.js`. L1's Western Gaze is the `EVIL_MOTION` keys in `CODER-L1.md` (equivalent `sunorbit`: `{ period: 20, mode: 'pingpong', sweep: [-34, 34], node: 180, tilt: 90, lat: 20, on: [[0.24, 1]], ramp: 0.01 }`). Leave the keys, window, and sector as they are. A drain sun defaults to the inverse look; L1 does not set `suns.evil.look`.
- `def.rooms[].counterSunMode` — `'faint' | 'smudge' | 'full'` (and `'hidden'` if a later level truly wants no disc), plus `from` (180 for L1).
- `def.events[].fx.counterSunMode` — one-shot overrides (`b1_dawn` **`faint`**, `b3_quiet_rise` `smudge`, `b5_gaze_opens` `full`, `b6_relight_resolve` `faint` + `keepCounterSunHorizon`).
- `def.marks` — sundial. East Ridge is **`f = 0.47`** (was 0.52) so the prompt and the first real opening agree. v7.1.2 adds two unlabeled ticks: violet `0.49` (be in the lee) and green `0.52` (go). East Ridge's label is unchanged.
- Zone `windows` on `act3RidgeShade` / `act3LateGate` — already the puzzle shutters for this orbit.

### Look default, `faint`, and the post-win park

Drain suns (`effect: 'drain'`) **default to the inverse look** — a dark-violet hole in the sky with a thin purple rim (`color`), no bloom, a subtractive anti-light, not a second key. L1 does not set `suns.evil.look`. Optional overrides (`bloom`, `rest`, `antiLight`) stay as in `docs/ORBITS.md`. The old v7.1 additive disc and warm core are **opt-out**:

```js
suns.evil.look = { kind: 'legacy' }   // opt out; also accept 'additive'
```

`counterSunMode: 'faint'` (new ladder step, used on L1 from `t0` and again after the win):

- Visual only: a small violet disc, low west, sky-shader (same path as the inverse disc). Suggested ladder: well below `smudge` (×0.45), about ×0.2, and a smaller disc.
- Gameplay intensity 0. No drain, no anti-light, no tint, no light-sample change.
- Drawn even **outside** `suns.evil.window`. (Today `hidden` is “not drawn”, and `antiSun.k` is 0 outside the window — those two rules would hide Act 1. `faint` has to bypass both.)
- `setOrbit` should send `faint`, not `hidden`. No gaze-pulse in Act 1.

`keepCounterSunHorizon` + `counterSunMode: 'faint'` on `b6_relight_resolve` / `onLevelDone`: park the disc low on the west horizon (el 20°, az 180°), faint, and **force drain and anti-light off** even if `t` is still inside `[0.24, 0.96]`.

Do not invent a second good-sun disc API if a regular sun disc already exists in the sky. If the good sun is currently only a directional light with no disc, add a single ordinary gold disc (mild bloom is fine) driven by `K.sunDir`.

Later levels set their own `suns.good.motion` and `suns.evil.motion` (same keys schema) plus their own rooms / events / windows. No engine change is required for a new path, period, or phase.

### Data Coder must apply from this pass (also in `L1.json` / `CHANGES-L1.md`)

1. `startLamp.offset`: `[1.4, 0.4]` (spawn local `(1.4, 10.4)`, face 0, dist 1.456 ≤ 1.5). Fixes the Dawn Shrine camera collapse in data.
2. Water `colBoxes` (existing `K.colBox`, `occlude: false`, `noCam: true`) so the brook and sluice cannot be waded. Do **not** also add meshed `def.walls` for these, or collision doubles and a blockout slab appears.
3. East Ridge mark `f = 0.47`, and the Ridge / Safe Light / violet-sun prompt strings in `def.triggers`.
4. Orbit / window values: no change from the late-arrival tune.
5. Visibility: `act1_meadow` and `b1_dawn` use `counterSunMode: 'faint'` (visible from the start, visual only). `b6_relight_resolve` keeps `keepCounterSunHorizon` and sets `counterSunMode: 'faint'` (park low west, faint, non-draining). Do not add `suns.evil.look` on L1; inverse is the drain default.

### Engine notes (not data)

**A. Camera — ignore lamp and shrine colliders (top-priority playtester leftover).**

Diagnosis: `startLamp.offset [0, 1.2]` placed Foto 1.2 m due north of Dawn Shrine, exactly on the default camera axis (`camYaw = Math.PI`, camera south of Foto, `camDist` 7). The shrine sat on the look ray.

- Live camera (`main.js` ~3254) ray-tests `colBoxes` only (skips `thin` / `noCam`). It does **not** test `colCyls`, so the camera stays at 7 m and can sit inside or behind the shrine mesh. Foto is hidden after spawn / respawn. That is the collapse the playtester saw.
- `?capture` also runs `captureCamDist`, which ray-tests every `colCyl` (shrine `r = 0.85` → pull-in ≈ 1.64 m; post `r = 0.18` → ≈ 1.94 m) and mesh-raycasts `Lamp_Shrine` / `Lamp_Post` (tris ≤ 2000).

Data fix: offset `[1.4, 0.4]` puts Foto east and slightly north of the shrine, still in the ring, facing up the valley. Lab `?capture` / live: `camDist` want 7, `camToFoto` 7.00, `camToShrine` 7.20. The Dawn Shrine spawn collapse is fixed in data.

Remaining engine work: **ignore lamp and shrine colliders** — the `colCyl` on `Lamp_Post` (`r = 0.18`) and `Lamp_Shrine` (`r = 0.85`), and those art meshes — in **both** the live box ray and `captureCamDist`. `noCam` already exists for boxes; extend it to these cyls / meshes (or a small lamp-ignore list). Do not ignore gameplay walls. Crestwatch and every other x=0 post can still pull a capture camera to ~1.94 m, and the live camera can clip through the post mesh.

**B. Rest at safe light patches.**

`scanSpotStaysSun` consults `sunExposure` + `def.light` only (threshold 0.62). It ignores `W.v7.lightInfoAt` and `target.kind === 'light'` / `safe: true` patches (`driftSunPatch`, `leeSunPatch`). `nextGoGap()` is sundial “go” events, not the drift front. `waiting && !lampNear` clears an off-lamp wait unless `sunSkip` is set. That is why “Hold Rest in this light” does nothing on touch at the drift patch — not a broken binding.

Data fix: the Safe Light prompt no longer says “Hold Rest”.

Engine fix: include `lightInfoAt` / `safe: true` lights in `scanSpotStaysSun` (value > 0.62), and do not cancel a safe-patch wait with `waiting && !lampNear`.

---

## Art — both suns, inverse light, and common 3D models

### Good sun

A regular sun: a gold / warm-white disc in the sky, mild bloom, ordinary lens feeling. It is the morning hearth. Do not stylize it as a second mystic body. Drive it from `K.sunDir`. Same disc language at dawn, noon, and dusk (color may warm at the horizon; shape stays “just a sun”).

### Counter-sun (inverse light)

Dark purple, like an inverse of the good sun — a hole in the sky with a violet rim, not a glowing second key.

- Disc color `0xb828ff` (already the data color). No bloom. No additive core (`movers.js` currently uses `AdditiveBlending` and a warm `0xffb8a8` core — replace that).
- Subtractive / custom blend that *darkens* what it covers; a thin purple rim is enough to read the disc against dusk.
- Ground treatment: keep the existing violet burn tint (`0xb82460` tint mesh) where exposure is above threshold. Do not flood the basin with purple fill light.
- Ladder: visible from the start as a faint, small violet disc low west (`faint`, visual only); grows to the smudge over the west ridge in Act 2 (`smudge`, ×0.45); fully readable, low west, in the Two Suns finale (`full`), clearly opposite the gold sun. After the win it parks low west, faint and non-draining. Inverse is the default for drain suns; do not ship the additive core.
- Prefer “violet sun” / “counter-sun” in any on-screen label. Do not call it a red sun.

### 3D model list (kit, ground-snapped)

Decorative props: snap to `groundAt(x, z)`, `cast: false`, `occlude: false`. Gameplay shade and collision stay on the existing analytic walls, zones, movers, and water `colBoxes`. Do not let a new mesh become a second occluder or a second collider on a tuned volume. On Low, only gameplay occluders and the two suns cast shade. Walkable ground stays ≤ 20°. Cliff lips 0.5 m.

Reuse kit nodes where they already fit (`ASSET_TABLE.md`). New meshes only where the kit is missing or the wrong size.

| Asset | Tris (high) | LOD1 | Collision / occlusion | Notes |
|---|---|---|---|---|
| `Cloud_Puff` | ≤ 600 | ≤ 200 | None on the mesh. Gameplay occluders stay the analytic cloud puffs already on the movers. | Visual body for `meadowCloudIntro`, `hedgeCloud`, `driftCloud*`, `act3Cloud`. Soft volume, readable silhouette, no player collision. |
| `Cloud_Bank` | ≤ 1 200 | ≤ 400 | `cast: false`, `occlude: false` | Distant sky dressing only. Not a puzzle occluder. |
| `Tree_Oak_A` / `Tree_Oak_B` | existing 6 265 / 3 505 | existing 2 004 / 1 226 (use past ~60 m) | L1 ridge trees: no `colCyl` in the walk corridor; `cast: false`, `occlude: false`. | Already specified in `ART-L1.md` at `x = ±18..30` and flanking First Bloom at `(±11, 256)`. |
| `Gate_Pasture` | ≤ 1 200 | ≤ 400 | Keep the `pastureGate` mover collider. Mesh is dress only, `occlude: false`. | Wooden latch gate at z ≈ 62. Must match the open/close motion (sinks on `sw[0]`). |
| `Gate_Sluice` | ≤ 1 200 | ≤ 400 | Keep the `sluiceGate` mover collider. Mesh dress only, `occlude: false`. | Heavier sluice door at z ≈ 198, opens when the bell is rung. |
| `Fence_Meadow` | ≤ 400 / section, height 2.4 m, length ~2.1 m | ≤ 150 | Collision is already `def.walls` `fences` (`occlude: false`, height 2.4, thick 0.7). Do not add a second box. | Kit `Fence` is only 0.8 m tall / 40 tris — too short. New section for the Stile and Sluice fence runs. |
| `Log_Oak` | ≤ 800 | ≤ 250 | Collision is `jumpLogs` (`height` 0.8, `thick` 1.2, `occlude: false`). Mesh dress only. | Brook log at z = 47 and hedge log at z = 167. Jump clearance must stay 0.8 m. |
| `Hedge_Row` (or kit `Bush` / `Bush_Flowers`, 900 / 1 368 tris) | new row ≤ 1 500 | ≤ 500 | Gameplay ink / shade is the zone boxes (`hedgeS`, `hedgeN`, `driftHedgeW`, umbrals). Mesh `cast: false`, `occlude: false`. | Dress the Inked Crossing and drift hedges. Do not wrap a second occluder. |
| `Lamp_Post` / `Lamp_Shrine` | existing 784 / 378 | — | Engine `colCyl` (post `r = 0.18`, shrine `r = 0.85`). Camera must ignore these cyls and meshes (Coder note A). | Dawn Shrine and First Bloom are shrines; Stile, Spinegate, Hedgewatch, Crestwatch are posts. Keep the ground ring visible. |

Sky discs are sprites or billboards, not triangle-budget meshes. Paint textures: good = gold disc with a soft corona; evil = dark-violet inverse disc, no corona bloom.

---

## Sound — orbit-phase cues

Mystical, dreamy, instrumental. Must read on phone speakers (nothing informational only below 150 Hz). No vocals. Never name a philosophy. Reuse `SOUND-L1.md` hooks; add only orbit-phase layers below.

| Phase / beat | Cue | Notes |
|---|---|---|
| `b1_dawn` / good sun already up, Act 1 `faint` | Existing dawn meadow birds, warm day theme | No sunrise stinger. `setOrbit` may send `faint`; no gaze-pulse. The disc is visual only. |
| Ordinary good-sun charge in open ground | No extra cue | Light refill stays silent except lamp arrives. |
| `b3_quiet_rise` (drain window opens, disc grows to smudge) | Birds cut (1.5 s); dread motif fades in (3 s) | Already specified. This is the first western-gaze sound. No voiceline, no announcement. |
| Evil intensity flip (`i` 0 → 1 at `u = 0.25` of each ~10 s leg), once mode is `smudge` or `full` | Soft directional whoosh / gaze pulse, spatialized west, 2.75 s lead if a sector telegraph is also running | Quiet in Act 2; clearer in Act 3. Do not stinger every flip in Act 2 or it will nag during Inked Crossing / Bell. |
| Pendulum extremes (az 146° and 214°) in Act 3 | Slight bed shift, still west | Helps the Two Suns read feel like a sweep. |
| East Ridge mark (`f = 0.47`) | Existing sundial tick | The prompt points at this mark. Keep keying off the label (`/ridge/i`). The violet `0.49` and green `0.52` ticks have no label; an optional softer second chime on the green tick is welcome, key it off colour or index. |
| Two Suns open floor vs lee | Warm good-sun air vs a violet drain bed from the west | Lee of the stone ducks the drain bed. |
| `b5_gaze_opens` | Existing dread tighten + `setGaze` / `setBurning` | Both suns are now readable. |
| `b6_relight_resolve` | Existing `onRelightResolve`; birds 0.35; dread lingers 0.20 | Counter-sun bed stays faintly parked west; drain is off. |

Trigger points match `def.events`, `def.marks`, and `suns.evil.motion` in `L1.json`.
