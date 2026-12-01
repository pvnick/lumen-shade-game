# v7 Art work list (from Level Designer)

Spec: `design/levels/v7/proposal.md` (§3 walls, §4 mechanics table, §5 levels and props). Supersedes the unsent v6 lists
(87c1569). The Art lead decides how; these are the readability requirements and the asset needs. Nothing merges or deploys
without Paul's explicit go-ahead.

## A1 Umbral walls must read as walls (rubric F9)
- A distinct material for wall shade: near-black, hard-edged and slightly raised off the ground (0.1–0.3 m), with a cold rim
  (a thin violet-grey edge glow) and slow inward-drifting motes. Ordinary shade stays as it is today.
- **Greyscale test:** on a phone-size screenshot in greyscale, a player can tell wall from open shade from sun at a glance.
  Please attach before/after screenshots at the mobile preset.
- Static walls (hedges, bands) wrap real geometry where possible: Bush/Bush_Flowers in L1–L3, Wall_Block in L5/L8.
  Moving walls use the same material.
- Wall edges are exact: what you see is what drains (the rule reads authored volumes, not shadow maps).

## A2 The Counter-Sun
- A black sun with a thin bright corona, opposite the good sun, visible from L5 on (hinted earlier as a dark smudge low on the
  horizon in L3–L4). It never gives light. Imply its nature by what it does (blocking, copying, taking); no text names it.
- **Eclipse:** the black disc edges onto the sun over ≥ 3 s before the window. The world cools and dims to dapple; walls swell
  outward by 4 m with a visible "inhale"; then it releases. It must hold 60 fps on phones.

## A3 Telegraphs for every mover (2.5–3 s ahead; F8)
| Mover | Visual telegraph |
|---|---|
| Cloud / train | cloud visible in the sky; crisp shadow edge on the ground |
| Swaying bough (L2) | bough creaks and leans before each swing; falling leaves where its shadow will land |
| Tide of dark (L3) | ripples and wet glints rise 3 s before the swell; tide-stones have a bright rim |
| Moonpetals (L3) | petals open at dusk; silver glow (+12) clearly unlike sun |
| Orrery ribs (L4) | the crown overhead visibly turning; a rib's sector darkens ahead of it on the floor |
| Louvres (L5–L6) | the next span rattles and leaks thin light 1 s before opening |
| Hour-gates (L5) | the obelisk's shadow points at the gate's mark |
| Tug-of-war front (L6, L8) | a boiling edge that leans forward before a surge; each lit brazier blasts a ring of light that visibly shoves it back |
| Light-bridge (L7) | the anchor crystal dims and the planks flicker 1.5 s before fading |
| Drifting islets (L7) | moss lights up when the islet is in reach |
| Black twin (L7) | trails smoke; moves in exact mirror of the white cloud above |
| Gaze (L8) | a violet glare line slides ahead of the wedge; pillars cast a crisp lee |

## A4 Lamps
- One lamp per room (see proposal §5 lamp names). The start lamp is a Lamp_Shrine; others are Lamp_Post or Lantern_Wall (Canopy).
- A lamp's ring of safety must be visible on the ground (it's an absolute ward).
- **Art decisions, 10:25 AM (applied in the harness and the engine port):**
  (a) Inside a moonpetal's safe radius, the petal wins over the tide of dark (no tide drain there).
  (b) Where a lamp ring overlaps a wall band, the lamp wins and the wall is cut at the ring (no current v7 map has a static
  overlap; moving bands that cross a ring drain nothing inside it).
  (c) The petal safe radius stays 3 m. The petal light visual is capped at about 1.3x that (~3.9 m), with the crisp edge at
  the real 3 m radius, so the gameplay edge reads exactly.
- Light ring under Foto (from the v6.1 list) stays: it answers the foreshortened-shade problem on tilted cameras.

## A5 Props per level (all from ASSET_TABLE.md unless marked NEW)
- **L1 First Light:** Tree_Oak_A/B, Cottage_Small (silhouettes), Fence, Grass_Tall, Flowers_A/B, Bush/Bush_Flowers
  (hedges), Stepping_Stones, Rock_A/B, Rock_C stack + Vine_Hang_A (Sun-Ledge climb), Lamp_Shrine, Lamp_Post.
- **L2 Elder Canopy:** Tree_Elder_A/B/C, Mushroom_Shelf, Lantern_Wall, Lever_Base (root-bell, NEW bell dressing),
  Bridge_Plank/Post/Rope, Fern, Vine_Hang_B. Keep Rock_A collider radius 1.45 (Tree D climb).
- **L3 Gloamcap:** Tree_Gloom, Mushroom, Mushroom_Shelf, Stepping_Stones (tide-stones), Flowers_B (NEW emissive moonpetal
  variant), Rock_B, Lamp_Shrine.
- **L4 Prism Hollow:** Crystal_Cluster_A/B/C, Prism_Base/Head, Anchor_Base/Crystal (sun-eye), Column/Column_Broken (crown
  supports), NEW crown with two ribs, Arch (doors), Wall_Block.
- **L5 Temple:** Sundial, Gnomon, Column, Arch, NEW louvre slats, Obelisk (hour-gates), Altar, Rubble, Wall_Block, Banner.
- **L6 Hourpipe:** Wall_Block + Arch (pipe gallery), NEW sun-pipe mouths, Crystal_Cluster_B (amber pools), Altar as NEW
  sun-brazier, Barrel/Crate.
- **L7 Isles:** Island_A/B (+LOD1), Bridge_Plank/Post/Rope, Anchor_Base/Crystal, Lamp_Shrine. Keep Rock_A collider radius
  1.15 (Island B bridge mouth).
- **L8 Rimeglass:** Crystal_Cluster_C (ice pillars), Rock_C, Prism_Base/Head, Anchor_Base/Crystal, Obelisk, sun-braziers
  as L6, Lamp_Shrine as the Rime Lantern (NEW larger variant).

## A6 Little world in view (F10)
From each lamp you can see the next lamp, the whole rhythm of the room's hazard and the exit with ≤ 45° of camera turn. Keep
tall props out of that sightline. Fronts and clouds should enter from the top or sides of the frame on phones, not from under
the thumbs.

## A7 Optional sun-motes (F14)
One per level, on a riskier line (positions in proposal §5). A small warm light worth a glance; never on the main path.
