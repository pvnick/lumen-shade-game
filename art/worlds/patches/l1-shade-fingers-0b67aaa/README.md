# L1 shade recolour + soft Cloud_Puff patches for `origin/l1-shade-fingers` @ 0b67aaa

A `git format-patch --binary` stack. Base is `origin/l1-shade-fingers` `0b67aaa` (stamp of preview `f7b6a71`). The same two patches also `git apply --check` cleanly on the earlier stamp `3ed5c02` (ae537b4), because that tip only differs in `audio/v7/v7audio.js` and `game/version.js`.

Verified: `git am 0001 0002` on a clean checkout of `0b67aaa` applies cleanly (trees identical to the authored commits). Do **not** push these to `l1-shade-fingers`, `main`, or live — Coder puts them on the preview.

Checks on the patched tree (`fingers-art` with these changes): `tests/orbit-sky.mjs` PASS, `tests/movers.mjs` PASS (sandbox-movers Mobile 74 calls, under 150; sim 3.62 ms mobile / 3.75 ms low). L1 drain and the fingers look are unchanged. L2–L8 are untouched: GradeShader defaults stay the shared purple look, `umbralLook` / `shadeLook.lift` are L1-only, the leaf emissive is a runtime clone on the L1 world group, and `softCloudMat` is gated to `Cloud_Puff`.

| # | Patch | Files | What it does |
|---|-------|-------|--------------|
| 0001 | L1 shade recolour: lighter grey-green hedges, walls, lee and umbral shadows | `game/main.js`, `game/levels-v7.js`, `game/zones.js`, `game/assets/worlds/L1/acts.js` | Paul's Dec 3 call: keep the lighter shade in the first level. Real cast shadows (hedges, walls, clouds, lee, trunks) are lit only by the L1 hemi fill, which is lerped to a warm grey-green (`sky [0.84,0.80,0.70]`, `ground [0.36,0.35,0.29]`, lift ×1.7, sun ×0.8 Mobile/High / ×0.7 Low so sunlit grass stays put). GradeShader `uShLift` / `uAntiMul` / `uAntiAdd` are per-level (`def.shadeLook`); defaults remain `[0.07,0.03,0.13]` / `[0.58,0.36,0.95]` / `[0.03,0,0.08]` (the shared purple look). L1 `umbralLook` ink `0x3c5441`, pale grey-green rim `0xa4bc98` (kept for Mobile/Low edge readability), cloud-shade decal `0x52755a` at opacity 0.3, fallback wall `0x2f4233`. The fingers decal, L1 drain, the bad sun's disc/rim/rays, and the evil-tint burn are not changed. |
| 0002 | L1 oak undersides and soft Cloud_Puff (no extra draw calls) | `game/art-hooks.js`, `game/movers.js`, `game/assets/worlds/props.js`, `game/assets/worlds/L1/first-light.world.js`, `game/assets/packs/Cloud_Puff.glb` | Playtest 56a7053: intro-oak canopies read dark navy from underneath, and the meadow `Cloud_Puff` was a hard-edged pale slab over the follow camera. `liftL1LeafUndersides` clones `Leaves_*` materials under the L1 world group and sets emissive `[0.06,0.09,0.055]` (one clone per source material, same draw-call count). The shared `lumen-trees.glb` pack is **not** edited, so L2–L8 keep the shipped leaf emissive. `Cloud_Puff` is re-exported as a UV-sphere cumulus (LOD0 888 tris, LOD1 400 tris, 187,936 B, emissive `[0.07,0.08,0.075]`) with `softCloudMat`: a cloned standard material, transparent, `depthWrite` false, fresnel silhouette fade + camera-distance fade. The shadow pass still uses the depth material, so the gameplay shadow matches the puffs. `softCloudMat` is applied only when the art node is `Cloud_Puff` (or `soft: true`). Fallback procedural `cloudGeo` in `props.js` uses the same rounder layout (L1-only consumer). |

## Perf (Low / Mobile / High; before = 3ed5c02 / 0b67aaa equivalent game files, after = +0001+0002)

Draw calls are identical in every view and tier. Tris: Mobile/High **+4,080** (Cloud_Puff 5 instances of 888 vs 480), Low **+2,200** (LOD1 400 vs 180). `Cloud_Puff.glb` 97,488 B → 187,936 B (under the 2.5 MB cap). Full table: `art/worlds/preview/shade-recolour/perf_compare.md`.

Start / hedge / meadow examples:

| view | tier | calls before → after | tris before → after |
|---|---|---|---|
| stile | low | 83 → 83 | 201,711 → 203,911 |
| stile | mobile | 99 → 99 | 217,584 → 221,664 |
| stile | high | 112 → 112 | 353,692 → 357,772 |
| hedge | mobile | 95 → 95 | 203,264 → 207,344 |
| meadow-cloud | mobile | 96 → 96 | 204,810 → 208,890 |

## Shots

`art/worlds/preview/shade-recolour/before/` and `after/` (stile, hedge, drift, ridge, intro-under, canopy-top, meadow-cloud, meadow-cloud-wide, plus fing-stile / fing-intro), all of Low / Mobile / High. Contact: `art/worlds/preview/shade-recolour/contact_before_after.jpg`.

Measured hedge-corridor shadow (Mobile): before `(23,27,37)` → after `(56,81,45)`; sunlit grass `(149,165,100)` → `(152,169,101)`. Fingers (intro, Mobile mid-finger pixels): before `(107,130,74)` → after `(109,134,73)` — look unchanged. Intro-oak underside dark-pixel fraction (Mobile): `0.473` → `0.135`.

## Unfixed / left as designed

- The bad sun's evil-tint violet burn on the ground is kept (Low ridge residual violet is this, not the shade fill).
- HUD "DEEP SHADE" / "UMBRAL WALL" violet text and meter rim are unchanged.
- `Cloud_Bank` lavender belly (distant sky dressing) is unchanged.
- `Cloud_Puff` tri counts 888 / 400 are above the original LD budget ≤600 / ≤200 (needed for a round silhouette instead of a 10-sided slab). No draw-call increase. The nearest follow-camera puff can still look large and slightly faceted, but it no longer reads as a flat hard-edged pale slab.
- Pre-existing `tests/l1-v721.mjs` N9 sprint-from-Crestwatch-at-f=0.42 failure is identical on baseline 3ed5c02; not a regression of these patches.
