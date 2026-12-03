# L1 hedges: darker green + pink azalea blooms (patches 0001 + 0002)

A `git format-patch` stack on `origin/l1-shade-fingers` `3b57ec3` (stamp of preview `6d95468`, which already has the shade recolour and oak/cloud). Apply 0001 then 0002. `git apply --check` of 0001 is clean on 3b57ec3; `git apply --check` of 0002 is clean on 0001. Do **not** push these to `l1-shade-fingers`, `main`, or live — Coder puts them on the preview.

0001 is the same patch as `l1-hedge-bushes-3b57ec3/0001` (the leafy 3D Bush scatter Paul already reviewed, art commit `a4a0e62`). 0002 is this pass.

Paul (Dec 3, 2:11 PM America/New_York): "I like them but would actually like a darker green i think, with flowers. More like blooming pink azaleas or roses."

## Change (0002, 3 files)

- `game/levels-v7.js` `L1_HEDGE_BUSHES`: node is now `Bush_Flowers` (fallback `Bush`). Same grid / scale / jitter / upper mounds as 0001, so the corridor shape is unchanged.
- Foliage: `Bush_Flowers` leaves use the kit `Leaves_Oak_Dream` texture (warmer lime, already closer to L1 grass than the teal `Leaves_Elder_Dream` on `Bush`). Instance tone **[0.55, 0.70, 0.38]** with per-bush tint **[0.88, 1.06]** — a richer, deeper green than the pale mint of 0001, still pastel, not muddy. No pack texture is edited (L2–L8 and other L1 dressing are untouched).
- Flowers: kit `Bush_Flowers` flower cards (468 tris, `Flowers` / `Flowers_Dream` atlas, CC0). The authored UVs sample the lavender 3-lobe in the top-right of that atlas. `pinkAzaleaFlowers` (in `game/art-hooks.js`) remaps each bloom onto the 5-petal peach, mid-pink, or coral-rose in the same atlas (pink dominates: peach / mid-pink / mid-pink / coral), grown 1.22× about its centre so the blooms read from the corridor viewpoint. A **cloned** flower material gets emissive **0xa45d6a** and instance tone **[1.04, 0.80, 0.92]**. Flowers sit on the base bushes only (not the smaller upper mounds), so they do not cover the whole hedge. Mobile keeps 75% of whole blooms, Low 80%, High 100%.
- `game/zones.js` `placeZoneScatter` now accepts a multi-material node and flushes all three L1 hedges into one InstancedMesh per material after the zone loop. Result: 1 leaf draw + 1 flower draw (2 total) instead of the three Bush meshes from 0001 — **−1 draw call**. Cast false, no collider, no occluder.
- Placement, the umbral slab / pale grey-green rim, fingers, drain, shade colours, and L2–L8 are unchanged. No new asset (Bush_Flowers is already in the loaded `lumen-foliage.glb`).

## Asset and license

`Bush_Flowers` in `lumen-foliage.glb` — Quaternius Stylized Nature MegaKit [Standard], **CC0 1.0**. `Flowers_Dream` / `Leaves_Oak_Dream` are project recolours of those CC0 textures (`art/lumen-assets/LICENSES.md`). Courtesy credit only; CC0 does not require it.

## Perf

Draw calls **−1** in every view and tier. Tris: Mobile **+16,054**, Low **+16,698**, High **+32,154** versus the leafy 0001 bushes (the remapped flower cards). Table: `art/worlds/preview/hedge-corridor/flowers/perf_compare.md`.

## Tests

On the patched tree (`695f5d7` on top of `8a19a3d`): `tests/orbit-sky.mjs` RESULT PASS (0 FAIL, zero page/console errors). `tests/movers.mjs` RESULT PASS (0 FAIL; sandbox-movers 74 calls high/mobile, sim4x mobile 3.19 ms, low 2.86 ms). Logs in the shots folder.

## Shots

`art/worlds/preview/hedge-corridor/flowers/{before,after}/` — corridor (Foto local z 146, yaw π, pitch 0.28, dist 8.2, goal 108 m) and close (z 158, dist 4.6), Mobile / High / Low. Before is the 0001 leafy bushes. Contact: `contact_before_after.jpg`.

## Unfixed / honest notes

- The kit blooms are individual 5-petal flower cards, not tight azalea flower-heads, so from the far corridor they read as a scatter of pink / rose blooms on the hedge rather than solid mounds of blossom.
- A minority of blooms are the warmer coral-rose (every fourth bloom) so the hedge is not a single flat pink; a few can look a touch redder than a pure pink azalea.
- The pale grey-green umbral rim is still visible under the front edge at close range (kept on purpose).
