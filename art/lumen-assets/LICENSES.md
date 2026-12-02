# Lumen assets: sources and licenses

Every shipped file is either CC0 (public domain) or original work made for this project. Nothing in `web/` has a
non-free, attribution-required, or unclear license. Credits below are voluntary courtesy credits (CC0 does not require them).

## Third-party (CC0 1.0 Universal)
| Shipped in | Asset(s) | Source pack / author | URL | License |
|---|---|---|---|---|
| lumen-trees.glb, lumen-trees-elder.glb | Tree_Oak_A/B (CommonTree_1/3), Tree_Elder_A/B/C (TwistedTree_1/3/5), Tree_Gloom (DeadTree_2) + LOD1s; bark normal maps, leaf alpha masks | Stylized Nature MegaKit [Standard], Quaternius | https://quaternius.com/packs/stylizednaturemegakit.html · https://quaternius.itch.io/stylized-nature-megakit | CC0 1.0 |
| lumen-foliage.glb | Bush, Bush_Flowers, Fern, Plant_Broad, Plant_Low, Grass_Tall, Grass_Short, Flowers_A/B, Clover, Mushroom, Mushroom_Shelf, Rock_A/B/C, Pebble_A/B, Stepping_Stones | Stylized Nature MegaKit [Standard], Quaternius | same as above | CC0 1.0 |
| lumen-village.glb | Cottage_Small/Medium/Long/Wide/Large (assembled in Blender from the modular wall/roof/door/window/chimney/vine pieces), Wagon, Crate, Fence, Vine_Hang_A/B | Medieval Village MegaKit [Standard], Quaternius | https://quaternius.itch.io/medieval-village-megakit | CC0 1.0 |
| lumen-village.glb | Barrel, Stall, Bench, Lantern_Wall, Banner, Crate_Apples, Bucket | Fantasy Props MegaKit [Standard], Quaternius | https://quaternius.itch.io/fantasy-props-megakit | CC0 1.0 |

The license was confirmed on each itch.io page ("Creative Commons Zero v1.0 Universal") on 2026-11-30.
The original zips are in `src/` for provenance (kept out of git on the `art` branch; the license texts are copied to `licenses/`).

Also downloaded for evaluation but **not shipped**: Kenney Nature Kit and Fantasy Town Kit (CC0,
https://kenney.nl/assets/nature-kit, https://kenney.nl/assets/fantasy-town-kit). Their flat-colour low-poly style was a weaker
match, so the temple pieces were modelled in Blender instead.

## Original work for Lumen (project-owned)
| Asset(s) | Made with |
|---|---|
| lumen-mystic.glb: Crystal_Cluster_A/B/C, Prism_Base + Prism_Head, Anchor_Base + Anchor_Crystal, Island_A/B (+LOD1), Lamp_Post (+Lamp_Post_Glow), Lamp_Shrine (+Lamp_Shrine_Crystal), Bridge_Plank/Post/Rope, Lever_Base (+Lever_Arm) | Procedural Blender 4.2 bpy (`blender/build_packs.py`) |
| lumen-temple.glb: Column, Column_Broken, Arch, Obelisk, Sundial, Gnomon, Altar, Rubble, Wall_Block | Procedural Blender 4.2 bpy (`blender/build_packs.py`) |
| Painterly textures used across packs (bark, grass, stone, temple_tile, cloud_rock) | Gemini Neon in Antigravity (`/workspace/dream-tex/`, earlier session) |
| `vine_bark` (seamless vine bark) | Gemini Neon in Antigravity (`vine-tex/agy-out.txt`) |
| `vine_leaves`, `vine_flowers` (alpha atlases), `vine_moss` (seamless overlay) | Grok Bot's built-in image generator, used because Neon hit its image quota (HTTP 429, resets after about 4.5 h); keyed, made seamless and given normal maps by `tools/vine_tex.py` |
| `vine-tex/neon2/web/*` (rejected candidates, not shipped) | Neon (Gemini via Antigravity) regenerations of leaves, flowers and moss, from 2026-12-01. A Neon text review and an in-game comparison both preferred the current versions, so `web/vines/` is unchanged (see INTEGRATION.md §9). | Our own work; same terms as the rest of the pack |
| Dreamy recolours (Leaves_Oak/Elder_Dream, Roof/Plaster/WoodTrim_Dream, Leaves/Leaves_Bright/Grass/Flowers_Dream) | Derived from the CC0 Quaternius textures by `tools/restyle_tex.py` (CC0 lets us modify them) |
| `code/vines.js`, `code/assets.js`, the preview viewer and the tools/ scripts | Written for Lumen |

## Code dependencies
| File | License |
|---|---|
| `web/vendor/meshopt_decoder.module.js` (from three.js r170 examples, by Arseny Kapoulkine / meshoptimizer) | MIT |
| three.js r170 (already in the game) | MIT |

## Polish pass 2026-11-30
No new third-party content. Cottage_Large is assembled from the same CC0 Medieval Village MegaKit pieces. The Crate_Apples decimation and the foliage, column and texture edits are modifications of CC0 sources and of project-owned work.
Polish pass 2: Cottage_Medium is assembled from the same CC0 Medieval Village MegaKit pieces, and Leaves_Bright_Dream is a recolour of the CC0 Quaternius `Leaves.png`. No new third-party content.
