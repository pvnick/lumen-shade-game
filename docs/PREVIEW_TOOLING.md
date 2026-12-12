# Preview tooling: `npm run verify`, Feel Tuner, `?variant=`, build stamp

Covers the milestone in `PREVIEW_FEEL_TUNER_SPEC.md`. Everything here is preview-only. `npm run build:release`
and `deploy/build.sh` compile the Feel Tuner and `?variant=` out of the live bundle, and `npm run check:assets`
fails if any of it leaks into a release build.

## Commands

| Command | What it does |
| --- | --- |
| `npm run verify` | Runs the whole gate: branch guard (fails on `main`/`master`/`production`), level-file validation (`npm run check:levels`), `tsc --noEmit`, ESLint, preview build, `test:l1`, the Level 1 3-check solver on default plus every exposed variant, the gate-bypass and phone/touch regressions, and the asset/web budget check. It prints a JSON status block and `verify: PASS` or `verify: FAIL`. Logs go to `/tmp/lumen-verify/`. Runtime is about 10 to 15 minutes, mostly the No Softlocks sweep. |
| `npm run solve:l1` | Runs the 3-check solver on its own (default plus exposed `a`/`b`/`c`). Set `LUMEN_SOLVER_CONC` to change parallelism (default 4 Chromium instances). |
| `npm run solve:l1:variants` | Runs the solver on every `levels/level1_variants/cand-*.json`, prunes failures, and writes the top 3 distinct survivors to `levels/first-light/variants.json` as slots `a`/`b`/`c` (search report: `exposed.json`). |
| `npm run test:gates` | Gate-bypass regression: 621 scripted jump / double-jump / dash runs across the full width of closed Gates I-III must never reach the far side; solved gates must stay walkable. |
| `npm run test:phone` | Phone regression at 390x844 and 844x390 with touch emulation: the Dash button is visible, clear of the other controls, and dashes when tapped; visible copy has no keyboard or mouse wording; in landscape the tutorial objective stays clear of the Graphics label. |
| `npm run check:assets` | Checks GLB triangle, size, and texture ceilings, audio KB ceilings, assets named in code that are missing, bundle sizes, and that preview code is stripped from release. |
| `npm run deploy:preview` | Builds and deploys the current clean commit to the `lumen-shade-game-preview` Worker. The Worker name is fixed in the script, and it never deploys `lumen-shade-game`. |

### Solver invariants (`scripts/solver-l1.mjs`)
- **Beatable**: `solve(1)` finds a plan, and `solve(1, { margin: 25 })` must also succeed.
- **Rushing Fails**: there must be no plan without waiting (at walk speed or at sprint speed 9 m/s), no plan without using the
  trial mechanics (`act: false`), and the naive straight rush must go dark.
- **No Softlocks**: runs from every respawn checkpoint (start plus each Golden Lamp, 9 in total), with every switch state Foto can
  hold there (the arrival state and each later progression state from the plan), at 3 sun-cycle phases. The goal
  must stay reachable within 2 cycles. If the sweep enumerates 0 states, the check fails.

## Feel Tuner (`?tune=1` or backtick)
The tuner opens on load with `?tune=1`, and backtick toggles it. Sliders write to `TUNE` (`src/core/tune.ts`) live, with no reload, and
every default equals the shipped value. Values persist for the browser session (`sessionStorage.lumenFeelTuner`).
Double-click a slider label to reset that slider.
- **Foto Movement**: walk speed (sprint scales with it), acceleration, deceleration, jump impulse (double jump scales with it),
  gravity multiplier, coyote ms, jump buffer ms.
- **Sun & Shade**: sun cycle speed (orbit clock), moving-shade speed (creeping object-shade growth), shade drain
  multiplier (scales every frame's net luminescence loss), Anti-Sun stage 1/2/3 ramp multipliers (local z 84 / 135 / 206),
  lamp safe radius.
- **Atmosphere & Audio**: dawn tint warmth and intensity (extra warm midtone grade, off by default), shade-muffling
  low-pass cutoff (Hz), master, music, ambience, and SFX volume. All of these route through the existing buses, so shade muffling and mute still apply.
- **Buttons**: `Copy Tuned JSON` copies `{ lumenFeelTuner, build, variant, tuned, baseline }` with only the changed keys (the JSON
  also appears in the panel). `Reset to Level Default`. `Quick Respawn` respawns at the current checkpoint. `Stage 1|2|3` respawns at
  the Stile, Spinegate, or Crestwatch Lamp.
- Test hooks: `window.__feelTuner.{open,toggle(),snapshot(),variant}`.

The offline solver keeps its own constants. A tuned feel does not change solver results until someone bakes it into
level or config data and re-runs `npm run verify`.

## `?variant=default|a|b|c`
The dropdown at the top of the tuner reloads with `?variant=` and keeps `tune=1`. Each slot is a solver-verified Level 1
timing/rules override from `levels/first-light/variants.json`. `?variantSpec=<json>` is a preview-only hook the solver
uses to test candidates that are not exposed yet. `__game.variant` reports the active slot. The overrides apply to the running level, not only the
solver: the tuner shows a read-only line with the live Day/Night/Start and drain/refill rates, `__game.variantRuntime()`
returns the same values, and the on-screen stamp gains `· var A|B|C` for a non-default slot. `scripts/variant-runtime.mjs`
(part of `npm run verify`) fails if any exposed slot's runtime values match default or the tuner/stamp don't show them.

## Build stamp
`scripts/build-info.mjs` injects the version, commit, UTC build time, and channel through esbuild `define`. A tree with uncommitted
tracked changes gets a `-dirty` suffix. The preview stamp looks like `v8.0.0 · abc1234 · preview 12-08 04:41Z`. The release stamp stays
`v8.0.0 · abc1234`. `window.__lumenBuild` carries the same fields. The preview Worker also serves `/build-info.json` and an
`x-lumen-build` header. Generated bundles (`game/main.js`, `version.js`, `warn.js`, `orbits.js`) are git-ignored
because each one is stamped with the commit that built it. Run `npm run build` (the `test:l1` and `playtest` scripts do this through their pre-hooks).

## Level 1 Look (Feel Tuner group, overnight polish Slice 1)

Visual-only tunables (never read by the shade/luminescence simulation, so solver results are unchanged):

| Key | What it does |
|---|---|
| `atmoPreset` | Dawn preset select: 0 Canon Dawn, 1 Soft Peach Dawn, 2 Misty Lavender, 3 Golden Dew. The Look layer (`applyLookLayer` in `src/worlds/L1/atmosphere.ts`) composes on top of the act blend each frame (sky uniforms, fog, sun, hemi) and adds a per-preset colour grade via `src/core/look-grade.ts`; presets own Act 1 and fade to 30% as the evil sun escalates (the Anti-Sun also mutes the grade), so stages 2 and 3 stay legible. |
| `fogDepth`, `skyDepth` | Layered aerial haze (nearer fog start leaning to the horizon colour) and a deeper zenith / brighter horizon band. 0 = the pre-polish look. |
| `dawnMotes` | Extra slow, preset-coloured dawn motes in Level 1 daylight. |
| `shadeDrama` | Less ambient fill with a cool lavender shadow cast and a slightly stronger warm key, so shade from both suns reads as cool shapes. |
| `evilStageRead` | Evil-sun stage cues: the `#evilStage` badge under the sun dial (Stage I/II/III pips, pulsing while the Anti-Sun dominates), a violet screen-edge `#evilVig`, and a one-line hint on entering Stage II and III. |
| `lampGlow`, `crystalShimmer`, `sightlines` | `src/worlds/L1/glowfx.ts`: breathing lamp halos, receptor crystal / gate orb shimmer, and fog-piercing light pillars above Gates I-III (fade out once solved) and First Bloom. |

`window.__feelTuner.set(key, value)` sets one tunable from scripts. `node scripts/capture-l1-spots.mjs --out=<dir> [--bundle=<old main.js>] [--prefix=before] [--set=atmoPreset=2] [--only=01,05]` captures the 8 fixed Level 1 camera spots for before/after comparisons.

## Feel & Camera (Feel Tuner, overnight polish Slice 2)

| Key | What it does |
|---|---|
| `airControl`, `airDrag` | Air steering rate with / without input (shipped 10.5 / 3.5). These move Foto, so changing them can affect the solver: re-run `npm run verify`. |
| `squashStretch` | Take-off stretch and landing squash on Foto (landing squash now also shows on smaller drops). |
| `landPuff` | Ring of dust motes on landing, scaled by fall speed. |
| `camSmooth`, `camLookAhead` | Camera follow rate (shipped 10/s) and a smoothed lead toward where Foto is heading (capped at about 2 m; off in `?capture` runs). |
| `feedbackFx` | Micro-feedback: cool violet puff and light-ring pop when Foto starts draining in shade, warm puff when safe again (bigger at lamps), golden sparkle fountain when any crystal / receptor / gate switch solves. |
| `tensionFx` | Evil-sun tension in Stages II-III while the Anti-Sun dominates: faint camera tremor and a slight FOV squeeze (stronger in Stage III). |

All Slice 2 effects are visual except `airControl` / `airDrag`, whose defaults equal the shipped constants. Coyote time and jump buffer keep their shipped 140 ms defaults (sliders in Foto Movement).
