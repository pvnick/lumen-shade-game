# `art/terrain/` — Grounded Terrain Generator & Ground Material

Reusable ES module system for Lumen's grounded heightfield worlds (`L1` vertical slice + reusable for `L2–L8`).

## Files
- [`terrain-gen.js`](terrain-gen.js):
  - `terrainFromSpec(spec, biome, opts)` — ingests LD's JSON level spec (e.g., `L1.json`) with **zero height modification** (exact 5,781 vertices), derives the 5-surface `Uint8Array` splat map (`MEADOW`, `PATH`, `FLAGSTONE`, `BANK`, `MOSS`) from areas, path spline, lamps, slopes, and nav edges, and attaches `terrain.groundAt(x, z)`, `terrain.normalAt(x, z)`, `terrain.surfaceAt(x, z)`.
  - `heightfieldFromGrid(def, biome, opts)` — reusable procedural heightfield generator for grid-based v7 levels (`L2–L8`), with optional `opts.ldSpec` overrides.
  - `normalizeTerrain(raw, levelOrigin)` — unifies Coder's cell-count schema and LD's metre-extent + `nX`/`nZ` schema.
  - `buildTerrainMesh(THREE, terrain, opts)` — builds exact heightfield `terrainMesh` (`v00 -> v11` triangulation, zero Y offset, `castShadow = false`) + seamless low-poly `skirtMesh` out to 440 m (zero horizon voids).
  - `makeGroundMaterial(THREE, textures, biome, quality)` — matte `MeshStandardMaterial` (`roughness: 1, metalness: 0`) with 5-surface splatting, steep-bank triplanar UV fix, slope-aware normal flattening up to 35° (keeps lit slopes in the ~180 greyscale tier), and chained `onBeforeCompile` + `customProgramCacheKey` compatible with `K.v7EvilTint.patch(mat)`.
  - `loadGroundTextures(THREE, baseUrl, quality)` — loads tileable WebP ground textures with instant procedural `DataTexture` fallbacks.
- `web/tex/*.webp` — 5 tileable 512×512 WebP ground textures (`meadow_grass`, `meadow_path`, `path_flagstone`, `bank_earth`, `moss_clover`), 101 KB total (converted from `tex-src/*.png` via `art/worlds/tools/convert_textures.py`).

## Triangulation Convention
Every cell `(ix, iz)` is split along `v00 -> v11` (CCW, Y-up):
- `fz >= fx`: `(v00, v01, v11)`
- `fx >  fz`: `(v00, v11, v10)`

`sampleHeight(terrain, x, z)` and `terrain.groundAt(x, z)` use this exact diagonal, matching `buildTerrainMesh` to Float32 machine epsilon (`< 5e-7 m`).

## Surface IDs
| ID | Name | Texture | Usage |
|---|---|---|---|
| `0` | `meadow_grass` | `meadow_grass.webp` | Sunlit dawn valley meadow & rolling hillsides |
| `1` | `meadow_path` | `meadow_path.webp` | Warm worn footpath guiding the player along LD's route |
| `2` | `path_flagstone` | `path_flagstone.webp` | Shrine plazas, lamp rings, interactable pads, Bloom Knoll terrace |
| `3` | `bank_earth` | `bank_earth.webp` | Steep escarpments (`>20°`), cliff lips (`0.5 m`), rocky Act 3 accents |
| `4` | `moss_clover` | `moss_clover.webp` | Meadow Brook bed, Sluice Ditch bed, sheltered valley hollows |
