# Lumen: integrating the new vines and 3D assets

Status: the assets are ready and nothing has been integrated or deployed. `/workspace/shade-game` was only read, never
edited. Wire these in after the v6.1 update ships.

## 0. What's here
```
web/                      <- copy this into the game as  assets/
  packs/*.glb             6 meshopt-compressed GLBs, WebP textures inside (EXT_meshopt_compression + EXT_texture_webp)
  vines/*.webp            vine_bark(+_n), vine_leaves (alpha atlas 2x2), vine_flowers (alpha atlas 2x2), vine_moss(+_n)
  vendor/meshopt_decoder.module.js   (MIT, ~20 KB; three r170's own decoder. No Draco or Basis WASM is needed)
  assets.js               AssetLib: pack loader + clone() + instanced() + 2-level distance LOD
  vines.js                VineKit: tube stems + leaf/flower cards, wind sway, mossify() overlay for any material
ASSET_TABLE.md            every node name with its real size (m) and triangle count
preview/                  contact_sheet.png + per-pack shots, rendered from these exact GLBs in three.js r170
deploy/                   generator for the 3 asset-Worker payloads (not run against Cloudflare)
blender/build_packs.py    rebuild everything: blender -b --python build_packs.py -- all
tools/post.mjs            gltf-transform post (tints, webp, meshopt):  node post.mjs in.glb out.glb 1024 512
```
| pack | size | triangles | contents |
|---|---|---|---|
| lumen-trees.glb | 719 KB | 23.8k | Tree_Oak_A/B, Tree_Gloom (+ _LOD1 each) |
| lumen-trees-elder.glb | 1.24 MB | 38k | Tree_Elder_A/B/C (+ _LOD1 each, ~2.8k tris) |
| lumen-foliage.glb | 822 KB | 10.5k | bushes, fern, plants, grass, flowers, clover, mushrooms, rocks, pebbles, stepping stones |
| lumen-village.glb | 1.60 MB | 52k | Cottage_Small (4x4 m walls), Cottage_Medium (6x5), Cottage_Long (6x4), Cottage_Wide (6x6), Cottage_Large (8x6), Wagon, Crate, Fence, Barrel, Stall, Bench, Lantern_Wall, Banner, Bucket, Crate_Apples, Vine_Hang_A/B |
| lumen-mystic.glb | 549 KB | 14k | Crystal_Cluster_A/B/C, Prism_Base/Prism_Head, Anchor_Base/Anchor_Crystal, Island_A/B (+LOD1), Lamp_Post, Lamp_Shrine, Bridge_Plank/Post/Rope, Lever_Base(+Lever_Arm) |
| lumen-temple.glb | 217 KB | 3.6k | Column, Column_Broken, Arch, Obelisk, Sundial, Gnomon, Altar, Rubble, Wall_Block |
| vines/*.webp | 216 KB | – | 6 textures, 512² |
| **total** | **≈5.4 MB** | | Each level loads only the packs it needs (see §2). |

Every root node is a clean pivot (an Empty), so meshopt quantisation never moves an origin. Origins sit at the base centre;
trees use the trunk base. Moving parts are child nodes with their own pivot: `Prism_Head` at y=1.45, `Anchor_Crystal` at y=1.4,
`Lever_Base > Lever_Arm` (rotate x), `Lamp_Post > Lamp_Post_Glow`, `Lamp_Shrine > Lamp_Shrine_Crystal` (the game's "spin").
These heights match the game's existing primitives.

## 1. Loader snippet (main.js)
```js
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './assets/vendor/meshopt_decoder.module.js';
import { AssetLib } from './assets/assets.js';
import { VineKit } from './assets/vines.js';

const lib = new AssetLib(THREE, GLTFLoader, MeshoptDecoder, {
  base: 'assets/packs/',
  // optional per-material hook: reuse the game's addWind() on leaves so new trees sway like the old ones
  tweak: (m, assetName) => { if (m.alphaTest > 0) addWind(m, 0.05, assetName); },
});
const vines = new VineKit(THREE, { base: 'assets/vines/' });
// per frame: vines.tick(clock.elapsedTime); and every ~0.5 s: lodGroups.forEach(g => g.userData.updateLOD(camera));

// before building a world (await on the level card / loading screen):
const PACKS = { 0: ['lumen-trees', 'lumen-trees-elder', 'lumen-foliage', 'lumen-village', 'lumen-mystic', 'lumen-temple'],
  'first-light': ['lumen-trees', 'lumen-foliage', 'lumen-mystic'], 'elder-canopy': ['lumen-trees-elder', 'lumen-trees', 'lumen-foliage', 'lumen-mystic'],
  'prism-hollow': ['lumen-mystic', 'lumen-foliage', 'lumen-temple'], 'sundial-temple': ['lumen-temple', 'lumen-foliage', 'lumen-mystic'],
  'drifting-isles': ['lumen-mystic', 'lumen-foliage', 'lumen-trees'] };
await lib.load(PACKS[levelId]);              // packs are cached by the browser; a second load() of a pack is a no-op re-parse, so keep a Set
```
Pass `lib` and `vines` into levels.js through `K` (for example `K.lib`, `K.vines`) so level builders can call `K.lib.clone(...)`.

**Fallback:** if `lib.load` throws (offline, or a Worker is down), keep the current procedural builders. Wrap each swap in
`if (K.lib?.has('Tree_Oak_A')) { ...new... } else { ...old... }`.

## 2. Gameplay rule: change visuals only
Sun exposure (`occ` occluders, `transmit()`), collisions (`colBox`, `colCyl`, `ramps`) and the solver are analytic and
**independent of meshes**. So keep every `colCyl/colBox/occSph/occ.push/ramps.push` call exactly where it is, and swap only the
`mesh()/inst()/new THREE.Mesh` visuals. When a new model's silhouette differs from the old one, adjust its **scale** to fit
the existing occluder rather than editing the occluder, because the solver and the routes were tuned on the occluders. (If you
ever do change an occluder, rerun the solver test bot on all five mazes.)

## 3. Per-level replacement map

### Sunlit Vale (level 0, main.js)
| current (main.js) | replace with | how |
|---|---|---|
| `oakTree()` → `inst(t.w)` + `inst(t.l)` (procedural oak) | `Tree_Oak_A` / `Tree_Oak_B` (+LOD1) | Gather transforms into an array and call `lib.instanced('Tree_Oak_A', list, { lod1: 'Tree_Oak_A_LOD1', lodDist: 60 })` once per variant. **Scale 1.5** so the canopy matches the old occluder: Oak_A canopy is centred at y=4.9, half-extent 2.2 → ×1.5 gives y 7.3, rx 3.3 (old occSph: y 7.2, rx 3.7). Keep `colCyl` and `occSph`. For the ring of far trees (`far=true`, ~70 of them), use only the `_LOD1` names. |
| `birch()` | `Tree_Oak_B` at scale 1.2 (canopy y 7.3, half-height 4) | Same instancing. There is no birch model: Oak_B is the tall, slim one. |
| `cottage(x,z,w,d,h,yaw)` box + cone roof | `Cottage_Small` (4x4), `Cottage_Medium` (6x5), `Cottage_Long` (6x4), `Cottage_Wide` (6x6), `Cottage_Large` (8x6, ridge along x, door on the long +z side). Sizes are **wall footprints**; see the collider vs mesh table below | Fit the **wall footprint** to the collider (`sx = w / wallW`, `sz = d / wallD`, `sy = 1`), not the mesh AABB. The roof should overhang the collider by 0.8–1.1 m a side, like a real eave, and fitting the AABB shrinks every house to about 0.6–0.85 and stretches it unevenly (the overhang differs per axis). Keep the stretch under about 1.2× and add π/2 yaw when the footprint is turned. The walls are 3.12 m tall, which matches the proxy wall height h of 3.2–4.4. The roof occluder (`occ` box y0=h…h+rh*0.55) sits a little low; that's harmless (a bit of extra shade by the eaves), or set y0 = 3.1 and y1 = 5.5 to match. Keep `box()`'s **collider** and drop its mesh: call `colBox` directly. The windows have warm emissive glass, which glows at night. |
| `stall()` posts + awning box | `Stall` | `lib.clone('Stall')`, scale 1.4 to cover the old 3.2 m awning. Keep `colCyl` and the awning `occ` (t 0.45). |
| `fence()` rails + posts | `Fence` (2.1 m segment) | Instance along the segment every 2.05 m, yaw = atan2(dx,dz) + π/2. Keep `colBox`. |
| lamps `lamp(...,'post')` | `Lamp_Post` | `const g = lib.clone('Lamp_Post')`, then put `g` inside the existing lamp group. Keep the PointLight and sprite (the lantern is at (0.7, 2.2, 0), the same as now). Remove the cylinder, box arm and octahedron. Pulse `g.getObjectByName('Lamp_Post_Glow')` with mat.lampGlow (assign `material = mat.lampGlow`). |
| lamps `'shrine'` | `Lamp_Shrine` | As above. Set `name='spin'` on `getObjectByName('Lamp_Shrine_Crystal')` so the existing spin code keeps working. Keep the 5 glow mushroom domes, or swap them for `Mushroom` instances tinted with `shroomCols`. |
| `shrooms()` stem + cap instances | `Mushroom`, `Mushroom_Shelf` | `lib.instanced('Mushroom', list)` with per-instance `color` from `shroomCols`. The mushroom material is emissive, so it glows in shade. |
| `meadow()` grass blades + glow tips | `Grass_Tall`, `Grass_Short`, `Clover`, `Flowers_A/B` | Replace about 1 in 6 `grass` instances with `Grass_Tall`/`Flowers_*` clumps (each clump is roughly 1.5 m wide, about 600–1700 tris), and keep the cheap blade batch for density. Keep the glowtip instances (they're the dreamy sparkle). Budget: 150 clumps ≈ 120k tris on high quality, and halve it on low (`quality==='low'`). |
| `giant()` platform trees (Elder grove, z −20…60) | keep the trunk/platform geometry (colliders and occluders depend on it) and add **VineKit** | The giant trees are gameplay architecture, so don't replace them. Add `vines.spiral(center, 1.75, PLAT+1, 2.6)` per giant (it replaces the current single TubeGeometry vine), plus `vines.drape()` between bridge posts, all in **one** `vines.build([...])` call. Optionally scatter `Tree_Elder_*` at scale 1.6–2.2 as non-walkable background trees beyond the paths, each with a matching `occSph` (canopy: Elder_A centre (4.6, 9.7, −1.0) half (6.8, 7.0, 5.8); Elder_B (1.2, 9.1, −0.8) half (5.7, 7.0, 5.8); Elder_C (1.0, 10.5, −1.6) half (4.7, 5.2, 4.7), all ×scale). |
| `bridge()` deck box + rails + posts | `Bridge_Plank`, `Bridge_Post`, `Bridge_Rope` | Keep the deck `box()` as the collider (`thin:true`) but hide its mesh. Instance `Bridge_Plank` every 0.34 m along the span (yaw = bridge yaw, a little random jitter in yaw and height), `Bridge_Post` where `inst('post')` is now (scale y 0.85), and `Bridge_Rope` scaled z = length (a 1 m rope **centred on its origin**, z −0.5…0.5, so place it at the segment midpoint) for the two hand ropes, with a sag via 3–4 segments. You can also wrap the hand ropes with `vines.drape()` leaves. |
| ruin props near z 60–126 | `Column`, `Column_Broken`, `Arch`, `Rubble`, `Wall_Block`, `Rock_A/B/C` + `vines.mossify(mat)` | Clone them as decoration, and add a `colCyl` (r 0.5) for each column. |
| forest floor / clearing | `Fern`, `Plant_Broad`, `Bush`, `Bush_Flowers`, `Rock_*`, `Stepping_Stones` (on `pathStrip`) | Instance them. These are decoration only, with no occluders, and `cast:false` for the small ones. |

#### Cottages: collider (wall footprint) vs mesh AABB
Origins sit at the centre of the wall footprint, at floor level, so a cottage placed at the collider centre lines up. These values are also in ASSET_TABLE.md (generated by `tools/dims.mjs`).
| node | walls W x D (m) = collider | wall height | mesh AABB W x H x D (m) | overhang per side x / z | ridge |
|---|---|---|---|---|---|
| Cottage_Small | 4 x 4 | 3.12 | 5.5 x 6.9 x 5.6 | 0.76 / 0.79 | along z, door under the +z gable |
| Cottage_Medium | 6 x 5 | 3.12 | 8.2 x 8.0 x 6.7 | 1.12 / 0.85 | along z, door under the +z gable |
| Cottage_Long | 6 x 4 | 3.12 | 8.2 x 8.0 x 5.6 | 1.12 / 0.79 | along z, door under the +z gable |
| Cottage_Wide | 6 x 6 | 3.12 | 8.2 x 8.0 x 8.0 | 1.12 / 1.02 | along z, door under the +z gable |
| Cottage_Large | 8 x 6 | 3.12 | 9.7 x 8.0 x 8.3 | 0.84 / 1.13 | along x, door on the long +z side |

Recommended Vale mapping with wall-footprint fit (proxies from `ART_INTEGRATION_NOTES.md` on `integrate-art-packs`; sy = 1):
| x | z | proxy w×d | model | extra yaw | sx | sz | note |
|---|---|---|---|---|---|---|---|
| -24 | -27 | 6×5 | **Cottage_Medium** | 0 | 1.00 | 1.00 | new variant, exact fit (was Cottage_Large at ~0.62) |
| 15 | -37 | 8×6 | **Cottage_Large** | 0 | 1.00 | 1.00 | exact fit with wall-fit. The 1.14× stretch came from AABB-fit (Large's overhang is 0.84 m in x but 1.13 m in z) |
| 17 | -53 | 6×8 | Cottage_Large | π/2 | 1.00 | 1.00 | exact |
| 11 / -10 / -8 / 21 / -24 / 24 | various | 6×6 | Cottage_Wide | 0 | 1.00 | 1.00 | exact |
| -11 / -19 | -70 / -40 | 7×6 | Cottage_Large | 0 | 0.875 | 1.00 | or Cottage_Medium at 1.167 × 1.2 (less stretch but a bigger house) |
| -15 | -58 | 6×7 | Cottage_Large | π/2 | 1.00 | 0.875 | as above, turned |
| 8 | -59 | 7×5 | Cottage_Medium | 0 | 1.167 | 1.00 | or Cottage_Long at 1.167 × 1.25 |

### First Light (levels.js `LT`)
Use the same Vale replacements for oaks, meadow and lamps. It's the tutorial, so keep it light: add flowers and ferns along
the dawn path and a `Lamp_Shrine` for the lamp. Your note said the sunny floor looks plain, so scatter `Clover`,
`Flowers_A` and `Stepping_Stones` along both paths (decoration only, no occluders).

### The Elder Canopy (levels.js `L1`)
| current | replace with |
|---|---|
| `K.giant()` trees A–H | keep, and add `vines.spiral` plus drapes between bridges (one `build()`). Swap their bark map for `vine_bark`? No: keep the dream bark and let VineKit add the vines. |
| thorn cones on tree H (`thornM`) | keep (gameplay read), and add `Tree_Gloom` behind tree H at scale 1.3 for the sinister note (decoration). |
| Elder "wall" (taperTube trunks + fillCanopy leaves, around WALL.x0…x1) | `Tree_Elder_A/B/C` at **scale 2.6–3.0** in a row along the wall (canopy top ≈ 46 m like now). Keep the wall's occluders. These are big: use the LOD1 when the camera is more than 80 m away. |
| bridges `br()` deck/rails | Bridge kit, as in the Vale |
| lever `lever()` | `Lever_Base` (its `Lever_Arm` child pivots on x at y=0.4, the same as the game's arm) |
| forest-floor dressing (`d` instances, shrooms) | `Fern`, `Mushroom_Shelf` (on trunks), `Bush`, `Rock_*` |

### Prism Hollow (`L2`)
| current | replace with |
|---|---|
| crystal cones `cg` merged mesh | `Crystal_Cluster_A/B/C` instanced (tinted per cell: lilac/aqua/rose materials already). Keep `cm` as a fallback. |
| crystal pedestals `ped` + `cr` octahedron + arrow | `Prism_Base` + `Prism_Head` (the arrow is built in and points +Z. To turn the prism, set `rotation.y` on the `Prism_Head` pivot node, `lib.clone('Prism_Head').children[0]`. Don't rotate the `_geo` mesh under it, because meshopt dequantisation lives on that node). |
| door / beam receivers | keep the gameplay meshes, and ring them with `Crystal_Cluster_B` (scale 0.6). |
| walls / roof `rockM` boxes | keep the geometry (it's the maze), and add `vines.mossify(rockM, 0.35)` plus `Rock_*` at the wall bases. |
| glowing moss discs | keep them (they also drive the dappled-light fix). |

### Temple of the Sundial (`L3`)
| current | replace with |
|---|---|
| gnomon `h.box(gx,0,gz,1,8,1)` + gold cap | `Gnomon` (1×8 m shaft plus a gold pyramid cap; the same footprint as the box). Keep the box collider and occluder and hide its mesh. |
| dial plane (`dial`) | `Sundial` (12.4 m disc, 0.06 m thick, with a gold ring and 12 hour stones; 0.41 m tall overall). Scale it to the dial radius. The three gate hour stones stay the game's coloured ones. |
| crenellations `cg` boxes, keep | Add `Column`, `Column_Broken` and `Arch` at the court edges and gate frames (decoration plus `colCyl`), and `Wall_Block` with `vines.mossify` on the outer walls. |
| altar `alt` cylinder + orb | `Altar` (the orb stays). |
| shrines / lamps | `Lamp_Shrine` |
| slatted roof boxes | keep them (they're gameplay shade) and hang `vines.hang()` strands from the slats for dappled flicker (visual only). |

### The Drifting Isles (`L4`)
| current | replace with |
|---|---|
| island top box + cylinder underside (`grassM`/`rockM`) | `Island_A` / `Island_B` (unit radius, top at y=0, underside to y −2.6, with hanging roots). Use scale `(hs*1.35, hs*0.9, hs*1.35)`, position the top at the island y, and keep the top box as the **collider** (hide its mesh or keep it as the walk surface). Use the LOD1 beyond 90 m. |
| anchor pedestals + crystals | `Anchor_Base` + `Anchor_Crystal` (pivot at y 1.4, same as now). Keep the emissive toggling on the crystal material (clone the material per anchor). |
| light bridges | keep (shader effect, gameplay). |
| cloud puffs, rocks (`IcosahedronGeometry` `sm`) | keep the clouds, and swap the rocks for `Rock_A/B/C` at scale 1.2–2. |
| island dressing | `Grass_Tall`, `Flowers_B`, `Crystal_Cluster_B` on the rims |

## 4. Instancing and performance advice
- **Draw calls:** each `lib.instanced()` costs one draw call per material in the asset (trees: 2, cottages: about 6–8). Use it for anything placed more than about 3 times. Unique props can use `clone()`.
- **Shadows:** set `cast:false` on grass, flowers, clover, pebbles and stepping stones. Trees, cottages, columns and islands cast. `AssetLib` gives alpha-tested leaves a `customDepthMaterial`, so leaf shadows are lacy like now.
- **LOD:** trees and islands have `_LOD1` at about 28–35% of the triangles. Call `group.userData.updateLOD(camera)` every ~0.5 s (it re-buckets instances; no per-frame cost).
- **Triangle budget (high quality):** Vale ≈ 60 oaks LOD-mixed (~250k) + 13 cottages (~95k) + foliage (~120k) ≈ 0.5M tris. That's fine on desktop GPUs. Under `?q=low`: only `_LOD1` trees, half the foliage, and no flower clumps.
- **Memory:** about 35 WebP textures at 512–1024 px, roughly 40 MB of GPU memory with mips, all levels combined. Each level loads only its packs.
- **Load time:** the packs are 0.2–1.35 MB each, cached for a week (`immutable`). Show the level card while `lib.load()` runs (about 1–2 s on broadband for the Vale).
- **Wind:** VineKit sways its leaves itself (`vines.tick(t)`). For tree leaves, reuse the game's `addWind()` through the `tweak` hook.
- **Shade look:** the new materials are standard PBR, so the existing shade tint, bloom and fog apply unchanged. Emissive bits (crystals, window glass, mushrooms, lantern glow, vine flowers) are what bloom picks up in deep shade.
- **Painterly consistency:** the bark, stone, temple, rock and grass textures are the same Neon set the game already uses, and the leaves, roofs and plaster were recoloured to the pastel palette. If something reads too saturated, lower `material.color` (it's a multiplier) instead of re-exporting.

## 5. Deploy plan (Cloudflare Workers, 3 MB per upload)
`python3 deploy/build-asset-workers.py` writes three payloads in the same format as `deploy-asset-foto.js`:

| Worker | serves | raw | payload (base64) | gzip |
|---|---|---|---|---|
| `lumen-asset-forest` | /assets/packs/lumen-trees-elder.glb, lumen-temple.glb, /assets/vines/*.webp | 1.71 MB | 2.28 MB | ~1.5 MB |
| `lumen-asset-nature` | /assets/packs/lumen-trees.glb, lumen-foliage.glb | 1.74 MB | 2.32 MB | ~1.6 MB |
| `lumen-asset-world` | /assets/packs/lumen-village.glb, lumen-mystic.glb | 2.16 MB | 2.88 MB | ~1.8 MB |

Steps (after the user approves, from the deploy-capable session):
1. `user-Cloudflare execute {"code":"$file:/workspace/lumen-assets/deploy/deploy-asset-forest.js"}`, then the same for nature and world.
2. In `shade-game-deploy/build.sh`, add service bindings `ASSET_FOREST/NATURE/WORLD` to the main Worker's metadata, and route them in its fetch:
   ```js
   const AP = { 'lumen-trees-elder.glb': 'ASSET_FOREST', 'lumen-temple.glb': 'ASSET_FOREST', 'lumen-trees.glb': 'ASSET_NATURE',
     'lumen-foliage.glb': 'ASSET_NATURE', 'lumen-village.glb': 'ASSET_WORLD', 'lumen-mystic.glb': 'ASSET_WORLD' };
   if (u.pathname.startsWith('/assets/vines/')) return env.ASSET_FOREST.fetch(request);
   if (u.pathname.startsWith('/assets/packs/')) { const b = AP[u.pathname.slice(14)]; if (b) return env[b].fetch(request); }
   ```
3. Bundle `assets.js`, `vines.js` and the meshopt decoder through esbuild with main.js (they're plain ES modules). The standalone HTML would grow by about 5 MB if the packs were inlined, so keep the standalone build on procedural visuals (the fallback path).

## 6. Rebuild and tweak
- Re-export after editing `blender/build_packs.py`: `blender -b --python build_packs.py -- <trees|foliage|village|mystic|temple|all>`, then `node tools/post.mjs blender/out/X.glb glb/X.glb 1024 512`, copy to `web/packs/`, and re-run `deploy/build-asset-workers.py`.
- Palette tints live in the Blender script (`set_tint`, stored as material extras and applied by post.mjs). Texture recolours are in `tools/restyle_tex.py`.
- Previews: `python3 -m http.server 8799` in /workspace/lumen-assets, then `node tools/shoot.mjs '[["pack=lumen-mystic","preview/x.png"]]'` (`pack=scene` gives the vignette, `pack=vines` the VineKit demo).

## 7. Polish pass (2026-11-30, Lumen Art Bot)
Originals are backed up in `/workspace/lumen-assets-backup-2026-11-30/`. Before/after renders are in `preview/polish/` (JPEG).
- **Foliage too dark** (Bush, Bush_Flowers, Grass_Tall/Short, Fern, Plant_Broad, Flowers_A/B, Clover, Plant_Low). Root cause: the Quaternius cards ship custom "up/outward" normals, and three.js negates the normal on the back face of a `DoubleSide` material, so about half the cards were lit from below and looked nearly black. `build_packs.py` now clears the custom normals on those meshes (`geometric_normals()`) and lifts their AO vertex colours a bit more (0.62 instead of 0.5). `tools/restyle_tex.py` gives `Leaves_Dream`/`Grass_Dream` more lift and desaturation with a mint tilt. Triangle counts are unchanged. Plant_Broad and Fern are still the darkest greens in the set.
- **Temple columns tiled too densely.** `Column`, `Column_Broken` and the two `Arch` columns now use cylindrical UVs (`uv_column()`): 4 tiles around and 1 tile per metre, so a column reads as stacked drums. Caps use a planar map. Gnomon, Wall_Block, Altar and Sundial are unchanged.
- **Crate_Apples: 4,028 → 622 tris** (`slim_apple_crate()`). It drops the hidden apple undersides and the buried apples, adds a single "apple bed" quad, and decimates the apples (0.2), the rope handles and the metal brackets. Planks are unchanged.
- **Cottages were broken from the back and sides, and that's fixed.** The glTF importer puts objects in QUATERNION rotation mode, so `place()`'s `rotation_euler` yaw did nothing. Back walls faced inward, side walls stood as fins, back gables were missing, and `Roof_RoundTiles_6x4` sat 2.35 m off-centre. `place()` now composes the yaw into `matrix_world`, roofs are re-centred on the footprint, and the door sits in its opening for every width (on Cottage_Small it used to overlap the window). All three existing cottages were rebuilt (same tri counts; Cottage_Long is now 5.6 m deep, not 7.2), and **Cottage_Large (8x6)** was added (Roof 6x8 turned 90°, gables on the east and west ends). **Integrator note:** the side and back views of all cottages now look different (correct), and the footprints match §3.
- Rebuild: `blender -b --python build_packs.py -- foliage village mystic temple` (run mystic before temple so the Rubble random state matches), then `post.mjs` for each, as in §6. `tools/contact_sheet.py` rebuilds `preview/contact_sheet.png` from the per-pack shots.

## 8. Polish pass 2 (2026-11-30, after the `integrate-art-packs` review)
- **Footprints:** §3 now says cottage sizes are wall footprints (= collider size) and includes the collider vs mesh AABB table. ASSET_TABLE.md gets the same table from `tools/dims.mjs`.
- **Cottage_Medium (new, 6x5 m walls, 9,134 tris):** this is the 6x6 build with its depth scaled 5/6. The kit walls only come in 2 m modules, so the side windows and the roof tiles along the ridge are about 17% narrower. The front and back walls, the door, the gables, the chimney and the height are all at true scale. It fits the 6×5 Vale proxy at (-24,-27) at 1.0. The (15,-37) 8×6 proxy fits Cottage_Large at 1.0 once you fit the wall footprint instead of the AABB.
- **Fern and Plant_Broad:** they now use their own `Leaves_Bright` material (texture `src/restyled/Leaves_Bright_Dream.png`, from `tools/restyle_tex.py`). It's more lift and desaturation, Plant_Broad's leaf (the slate-blue one in the atlas, u 0.22–0.37) is recoloured to sage-mint, and there's a soft emissive (0.16, 0.18, 0.15) so the shaded side of the tall leaves stays pastel. Triangle counts are unchanged.
- The crate, barrel and bucket saturation is unchanged (on hold).
- Asset Worker payloads: forest 2.28 MB, nature 2.32 MB, world **2.92 MB** (under 3 MB, but that's the headroom; anything more for the village or mystic packs needs a fourth Worker or a regroup).

## 9. Mobile pass (2026-12-01)
- **Bridge_Rope** is centred now: z −0.5…0.5 (it used to run from 0 to −1, with the origin at the +z end). Place each instance at the segment midpoint with `sz = length`. That's what `integrate-art-packs` already does, so its ropes stop being offset by half a length.
- **Cottages draw in 8 calls instead of 42–66.** Every kit piece imported its own copies of the materials. `merge_material_slots()` in `build_packs.py` now remaps each cottage to one slot per material before export: 8 primitives each (Small 42→8, Long 52→8, Wide and Medium 59→8, Large 66→8). The whole village pack went from 299 to 61 primitives. Renders match pixel for pixel (mean difference 0.06/255).
- **Sundial** disc: 0.25 → 0.06 m thick (0.30 → 0.07 m at the game's 15/12.4 scale). The gold ring moved down with the top surface, and the hour stones keep the same visible height above the disc while resting on the ground. The overall height is 0.41 m (was 0.6).
- The village pack is now post-processed with meshopt level `high` (`node tools/post.mjs in out 1024 512 high`). Merging the primitives cost about 65 KB of geometry compression. `high` adds meshopt's lossy attribute filters and more than gets it back: 1.62 MB before the pass, 1.69 MB merged at `medium`, 1.60 MB merged at `high`. The difference isn't visible in renders. The world Worker payload went from 2.92 MB to 2.88 MB.
- **Headroom:** if the world Worker needs more room, regroup to forest = trees-elder + mystic + vines (~2.73 MB) and world = village + temple (~2.3 MB). That means changing the `AP` route map (§5) in the main Worker.
- **Vine redo (polish item 1):** Neon (Gemini via Antigravity) regenerated `vine_leaves`, `vine_flowers` and `vine_moss` at 1024 px. They were processed with `tools/vine_tex_neon.py`, which uses the same key, bleed and normal steps as `vine_tex.py`. Neon's moss already tiled, so it got no cross-fade. Each candidate was rendered in-game next to the current version (`preview/polish/vines_neon_vs_current.jpg`), and a Neon text review (`vine-tex/neon2/review.txt`) chose **KEEP_FALLBACK for all three**:
  - Leaves: magenta fringes and pink stems, and the thin sprigs break up at phone size.
  - Flowers: the palette is softer, but magenta tints the stems and edges, and the blossoms wash out.
  - Moss: visible yellow-clump repetition, and a busy painted-vine pattern that competes with the 3D vines.
  So `web/vines/` is **unchanged** and still matches the `VINE_TEXTURES` hook in `game/assets/vines.js` exactly: `vine_bark.webp`, `vine_bark_n.webp`, `vine_leaves.webp` (2×2 alpha atlas, alphaTest 0.45), `vine_flowers.webp` (2×2 alpha atlas, alphaTest 0.4, also used as the emissive map), `vine_moss.webp` and `vine_moss_n.webp`. All six are 512×512 WebP, 216 KB in total, which suits mobile. The candidates are kept in `vine-tex/neon2/web/` under the same filenames in case a later pass fixes the keying. To try them, point `VineKit`'s `base` at that folder.
- Before/after renders: `preview/polish/mobile_*`.
