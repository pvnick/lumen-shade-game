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
