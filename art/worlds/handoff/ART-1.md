# ART-1 Handoff Note (Art <-> Level Design — L1 First Light)

This note confirms alignment with LD's final `/workspace/lumen-worlds-specs/L1.json`, `L1.md`, `ART-L1.md`, `CODER-L1.md`, and `L1-NARRATIVE.md`.

## Confirmed & Built Against `L1.json`
- **Heightfield:** Consumed verbatim (`origin: [-40, -10]` local -> `[20960, -10]` world, `size: [80, 280]`, `res: 2`, `nX: 41`, `nZ: 141`, `5,781` vertices, max delta `< 5e-7 m`). Zero height edits.
- **Walkable Slopes & Cliff Lips:** Walkable ground stays strictly as authored (`≤ 20°`); slope-aware shading holds all the way to `35°` so sunlit ramps never drop into the shade greyscale tier. `0.5 m` cliff/bank lips along `bounds.walkable`, Brook Crossing, Sluice Ditch, and Bloom Knoll are accented with `SURFACE.BANK` splatting and low non-occluding rock-lip dressing.
- **First Bloom Naming & Beacon:** Keeping the design name **`First Bloom`** (no rename to `Dawncrest Bloom` needed — "First Light" -> "First Bloom" reads poetically and pairs cleanly with the goal shrine). Placed a `+3.5 m` golden spire/beacon atop Bloom Knoll `(0, 4.5, 254)` and kept the sight-line corridors from `z = 10`, `z = 82`, and `z = 210` completely unobstructed and framed by the two flanking `Tree_Oak_A` at `(±11, 256)`.
- **Dawn Spawn Sight & Light:** Zero eastern occluders in `z = 0..64, x = 0..+22`; far skirt rise is damped to `0.35×` on the Act 1 east flank so sunrise floods Dawn Shrine cleanly.
- **Counter-Sun Beats (`acts.js`):** Wired directly to `L1.json` / `ART-L1.md` triggers:
  - `b1_dawn` (`f = 0.08`, Dawn Shrine): `hidden`
  - `b2_first_shade` (`z >= 68`, cairnEave): soft cool ordinary shadow
  - `b3_quiet_rise` (`f >= 0.24` OR `z >= 84`, Stile Lamp): quiet unannounced `smudge` low-west over the escarpment
  - `b4_creeping_dark` (`z >= 135`, Spinegate Lamp): deeper violet-slate sky
  - `b5_gaze_opens` (`z >= 206`, Crestwatch Lamp): `full` Counter-Sun disc + active `v7fx.evilTint` red-violet grass burn
  - `b6_relight_resolve` (`First Bloom` reached): golden pulse wave, umbral veils dim/recede, fog clears ~30%, sky warms halfway, Counter-Sun stays parked low-west.

## Art Assumptions Logged
1. **`westEscarpment` wall placement (`L1.md` line 78):** Because `L1.json`'s `westEscarpment` wall (`x = -20, z = 0..196, h = 12`) is an embedded occlusion proxy for the Low preset, it must remain at `y = 1.0` (inside the `y = 12–13 m` ridge) rather than snapped on top of `groundAt(-20, z)` (`y ≈ 12 m`, which would protrude to `y = 24 m`), and its debug box mesh is hidden behind/inside the terrain ridge.
2. **Surface Splatting:** Because `L1.json` ships `terrain.surface: "grass"`, art derives the 5-surface `Uint8Array` splat map deterministically from `L1.json`'s `bounds.walkable`, `lamps`, `acts`, `nav`, slopes, and brook/ditch depressions. Future levels (`L2–L8`) can either ship `surface: Uint8Array` directly or pass area polygons + path splines to `terrainFromSpec`.
3. **Creek & Ditch Visual Read:** Meadow Brook (`z = 36..38`) and Sluice Ditch (`z = 189..191`) are surfaced in cool `moss_clover` with a subtle shallow water/pebble glint ribbon and flanking `Rock_A/B` so the `2.2 m` jump gap reads instantly from 3 seconds away without adding extra colliders.
