# Lumen Level 1 props — style guide (DIVERGE draft, awaiting Paul's pick)
Draft: awaiting user approval. Base frame: shots/t1-mirror.png (live v8.0.13, Trial I, desktop 1280x800). Paint-overs by Gemini Neon (gemini-4-neon-high), and Neon's refinement review is in style-review.md.
Every direction restyles only the trial kit (mirror, receptor and hood, gate archway, orb cradle, shutter and lever). The footprint, height, colliders and occluders stay the same. The beams, orbs, crystals, sky, the Anti-Sun (black disc, magenta ring), the veined sky temple, the pink-flower bushes and Foto are untouched.

## A: Dawn Reliquary (pale carved stone and gold inlay). paintover-a-v1.png
- Palette: warm ivory #F0E6D2, shaded cream #CBBFA9, satin gold #DFB962, hood interior taupe #594D43. Mirror face emissive gold #FFE27A (eclipse mirror: violet #B88CFF).
- Shapes: a stepped square plinth with a tapered octagonal shaft and recessed gold panels; a carved stone ring yoke with a short gold sunburst crest on the upper rim; a lotus-petal receptor cup under an ivory shrine canopy (same box as the hood occluder); bevelled ivory pillars with flared gold capitals.
- Why: the highest contrast against the dark fence and dusk grade, and the calmest silhouette. It suits the light-temple arc in the narrative (light's own architecture).
- Risk: pale stone can flatten in dusk bounce light, so keep crisp planar bevels.

## B: Meadow Craft (bleached driftwood, woven reed and peach crystal). paintover-b-v1.png
- Palette: bleached birch #E2D7C5, warm reed #C6985C, soft peach crystal #F3B8A2. Mirror faces stay emissive gold or violet (not sky-blue).
- Shapes: twisted driftwood posts with chunky reed lashings; a woven reed hoop mirror; a reed-nest receptor under a timber and thatch canopy; lashed driftwood gate posts with a nest orb cradle.
- Why: the most handmade and meadow-native look; it ties into the fence and village.
- Risks: thin reeds and ribbons alias at 1x (needs chunky geometry), and brown wood can merge with the wooden fence.

## C: Prism Garden (pastel crystal and brushed brass). paintover-c-v1.png
- Palette: pearl-mint #CFEAE3, blush quartz #F2CBD6, brushed brass #D6B26A. Drop the rainbow iridescence and any cool indigo glow.
- Shapes: a crystal-cluster plinth with a slim brass gimbal; a brass-claw geode receptor in an opaque mineral shell under brass arches; brass-banded crystal columns.
- Why: the most magical look; it echoes the light-craft puzzle theme.
- Risks: iridescence reads as noise and breaks the pastel canon (v1 has it, so v2 must remove it), and translucent hoods don't read as sun blockers.

## Shared rules
Use flat-shaded palette materials only (no textures; budget ≤1k tris per prop). The aim cue on the mirror head stays (gameplay readability). It can be restyled as a crest arrow but not removed, which overrides Neon's "remove the arrow" note. Keep the receptor hood volume opaque. Avoid indigo halos.
