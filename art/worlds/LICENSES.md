# Licenses & Asset Provenance (`art/terrain/`, `art/worlds/`)

All newly generated assets in `art/terrain/` and `art/worlds/` are original project work or reuse existing CC0 / project-owned kit meshes from `art/lumen-assets/`.

## Ground Textures (`art/terrain/web/tex/` & `art/terrain/tex-src/`)
- `meadow_grass.webp` (30 KB) — Original Neon-generated tileable texture for Lumen (CC0 / project-owned).
- `meadow_path.webp` (7 KB) — Original Neon-generated tileable texture for Lumen (CC0 / project-owned).
- `path_flagstone.webp` (16 KB) — Original Neon-generated tileable texture for Lumen (CC0 / project-owned).
- `bank_earth.webp` (25 KB) — Original Neon-generated tileable texture for Lumen (CC0 / project-owned).
- `moss_clover.webp` (26 KB) — Original Neon-generated tileable texture for Lumen (CC0 / project-owned).

## Reused Kit Meshes (`game/assets/packs/*.glb`)
All set-dressing and instanced groundcover reuse existing pack nodes listed in `art/lumen-assets/ASSET_TABLE.md` (`Tree_Oak_A/B`, `Tree_Oak_A/B_LOD1`, `Grass_Short`, `Grass_Tall`, `Clover`, `Flowers_A`, `Rock_A/B/C`, `Pebble_A/B`, `Cottage_Small`, `Cottage_Long`, `Bush`, `Fence`, `Column_Broken`, `Bench`, `Barrel`). `Island_A` and `Island_B` are retired and never referenced.

## Shaders, Procedural Geometry & Code
- `terrain-gen.js`, `groundcover.js`, `skyline.js`, `dressing.js`, `acts.js`, `first-light.world.js`, and verification tools are original project code (no third-party runtime dependencies beyond bundled Three.js r170).
- Zero ElevenLabs assets. Zero non-CC0 third-party sources.

## L1 props pack (`packs/L1/*.glb`, 2026-12-02)
`Gate_Pasture`, `Gate_Sluice`, `Cloud_Puff`, `Cloud_Bank`, `Fence_Meadow`, `Log_Oak` and `Hedge_Row` are generated in code by `props.js` and exported by `tools/export_l1_props.mjs`. They use vertex colours only, no textures and no third-party sources, and are project-owned. The sun discs (`suns.js`), water (`buildWater`), and burn-tint wash and shader tweak are original code too.
