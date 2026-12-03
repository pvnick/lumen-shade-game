# ART-L1 — First Light cues and dressing

Biome: dawn meadow valley. Kit only (`ASSET_TABLE.md`): `Tree_Oak_A/B`, `Grass_Tall/Short`, `Rock_A/B/C`, `Cottage_Small/Long`. `Island_A` and `Island_B` are retired. Every decorative prop snaps to `groundAt(x, z)` and is `cast: false`, `occlude: false` (on Low, only gameplay occluders — Spine, umbral walls, clouds, the two suns — cast shade). Walkable ground ≤ 20°. Cliff lips 0.5 m.

Flag: if the final shrine lamp should be renamed `Dawncrest Bloom`, say so; the design name is **First Bloom**, and it is both the goal and the last lamp.

## Vista and readability
- First Bloom sits on Bloom Knoll at local `(0, 4.5, 254)` with a +3.5 m golden spire, visible from `z = 10`, `z = 82`, and `z = 210`.
- Dawn spawn has no eastern occluders. The east flank stays `y ≤ 1.5 m` out to `x = +22` from `z = 0..64`, so Foto is not born in a wall's shadow.
- Act 1–2 are sheltered by the West Escarpment (`y = 12–13 m`). Act 3 notches that ridge so the Counter-Sun can gaze through.

## Counter-Sun look (quiet, not flashy)
Full three-body treatment, inverse-light rules, and the common-object model list (clouds, trees, gates, fences, logs, hedges, lamps — tri budgets and collision) are in `ORBIT-L1.md`.
- `faint` in Act 1, from the start: a small violet disc, low west, visual only (gameplay intensity 0). The good sun is a regular gold disc, already up in the east.
- `smudge` from `b3_quiet_rise` (`f ≥ 0.24` or `z ≥ 84`): a faint dark-purple inverse disc peeks over the west ridge; the sky cools to bruised rose-slate; shadows lengthen toward Foto. No title card, no bloom, no second key light.
- `full` from `b5_gaze_opens` (`z ≥ 206`): both suns are readable — gold in the southern sky, dark-violet gaze low west; a violet burn tint on the grass; 2.75 s telegraph before a sweep.
- `b6_relight_resolve`: a gold pulse from the shrine, umbral veils recede, fog clears ~30%, the sky warms halfway, the dark-violet disc stays parked low-west.

## Dressing (ground-snapped, no gameplay shade)
- Act 1 (`z = 0..86`): `Cottage_Small` `(-16, 12)`, `Cottage_Long` `(+18, 68)`; `Tree_Oak_A/B` on the ridges (`x = ±18..30`); dense `Grass_Short` / `Grass_Tall` in the meadow and brook; `Rock_A/B` at the creek banks and `cairnEave`.
- Act 2 (`z = 86..206`): `Rock_B/C` along `spineWall` and the West Escarpment; sparse `Tree_Oak_B` on ridge crests, silhouetted against the rising Counter-Sun; grass thinning near the umbral hedges.
- Act 3 (`z = 206..264`): `Rock_C` clusters at `eastRidgeWall`, `leeMonolith`, and the western burn notches; two `Tree_Oak_A` flanking First Bloom at `(±11, 256)`.

See `L1.json` / `L1.md` for polygons, heightfield, and exact placements.

## Water: make "too deep to wade" readable (v7.1.2)
The brook and the ditch are hard collision volumes (`brookWater`, `sluiceWater`). Today they sit behind one flat, pale translucent ribbon, so the wall at the face reads as a bug. Needed, all data in `L1.json` `waterEdges`:
1. **Ditch ribbon at full lane width.** `buildWaterRibbons`: ditch spec `{ x: OX, y: 2.36, z: OZ + 190, w: 29.6, d: 2.1 }` (was `x: OX - 8.5, w: 7.4`). The ditch now spans the whole lane (`x -14.5..14.5`).
2. **Deeper water look** on both ribbons: colour `#2f7d93`, opacity about 0.9 (was `0x9cd0d8` at 0.72), so it reads as deep, not a shallow shimmer. Keep one merged draw call, non-colliding.
3. **Foam band** along both faces of each water: a 0.45 m wide pale strip (`#c8f0f0`) at the water surface, z 35.95 and 38.05 (brook, x ±10) and z 188.95 and 191.05 (ditch, x ±14.5), with a slow UV scroll. This is the "edge of the wall" signal.
4. **Edge stones:** kit `Rock_A` / `Rock_B` only, scale 0.45–0.7, rows at z 35.35 and 38.75 (brook, step 2.4 m, keep x −1.6..1.6 clear) and z 188.3 and 191.7 (ditch, step 2.7 m, keep x −8.9..−6.1 clear for the bell approach). Ground-snapped with `groundAt`, `cast: false`, `occlude: false`, **no collision**.
5. **Reeds:** `Grass_Tall` tufts 14 along the brook edges and 18 along the ditch edges, same flags.
Do not add colliders or `def.walls` for any of this. No new kit assets are needed. Low/Mobile: keep stones and reeds, drop the UV scroll.

## Drift hedge (v7.1.3)
`driftHedgeW` has moved. It is no longer the black rectangle on the north bank by the Sluice Bell.

- **New footprint:** a 6 × 5 m umbral wall at local `(x: -8.0, z: 180.5)` (x −11..−5, z 178..183), on the south-bank plateau west of Hedgewatch and `driftSunPatch`, entirely south of the ditch. Draw it as the **same purple inverse-light umbral veil** used by `hedgeS` / `hedgeN` (`fx.umbralBand`, 1.5 m veil, motes, violet-white rim) — not a flat black slab. The box sits on flat y = 3.0 ground, so Coder's `keepPlateauRuns` will keep the whole rect.
- **Remove the leftover north-bank slab** (the 3.2 × ~3.4 m black rectangle with a pale rim, just east of the bell around z 193–196, x −5..−2). There is no zone there any more; a leftover mesh would still look like a hole.
- Water pass (art@3599137 patch 0005) is unchanged: ditch ribbon at full lane width, deep teal, foam bands, edge stones ≤ 0.7 m, brook ribbon z 37 w 20. Do not put dressing on the new hedge's footprint; kit bushes may dress it the same way as `hedgeS` / `hedgeN` (`cast: false`, `occlude: false`, no second collider).


## v7.1.4
- **`driftCloudFront` is a shorter band:** 16 m long (was 26), sweeping south at 2.0 m/s, one band every 32 s (was 26 s). Nothing to repaint; the veil follows `len`. Check the telegraph edge still reads at the new length.
- **New windowed ink gate `act3RidgeGate`:** box 24 × 9 m centred at local `(0, 241)` (x −12..12, z 236.5..245.5), lethal from the start of the day until `f = 0.52`, then gone. Draw it as the **same purple umbral veil** as `hedgeS` / `hedgeN` (it uses the same `fx.umbralBand` path as `act3LateGate`). It sits just south of the knoll jump and must read as ink, not as a slab; the veil dissolves at the green `Go` tick. No dressing on its footprint.
- **Drift hedge slab (N8):** the flat black slab the playtester saw is on build `985947c`, which does not contain art@7f91693. Coder's `ab3690a` (branch `l1-orbit-v711`) does. Nothing more for Art unless the slab is still there after that is merged.
- New dial tick `Clear` at 0.41 (gold `#ffd98a`, label drawn at the default radius). No art asset.
