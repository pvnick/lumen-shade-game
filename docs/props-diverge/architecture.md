# Props diverge — model architecture (phase 1 decision)

## URL switch: `?props=a|b|c` (NOT ?variant)
- `?variant=a|b|c` is already taken by the solver-verified Level 1 layout variants (src/core/preview.ts, levels/level1_variants/exposed.json, Feel Tuner select in src/ui/feel-tuner.ts:269). check-assets.mjs also asserts that the release bundle has no `?variant=` code.
- New: `?props=a|b|c`, read in a new src/v7/prop-skins.ts, gated on `__LUMEN_PREVIEW__` exactly like preview.ts, so release builds fold it away and live always renders the current primitives. No param or an unknown value = default = today's meshes, byte-for-byte identical behaviour.
- It composes with ?variant (?variant=b&props=c is valid): one is layout, the other is skin.

## What gets swapped (visual only)
The hook runs once, after createPuzzleSystem() (src/v7/puzzles.ts) has built a trial. It works per runtime node:
| Prop | Primitive meshes hidden (isVisible=false, removed from shadow casters) | glb node | Parent |
|---|---|---|---|
| Mirror | MirrorBase_<id> | Mirror_Base | Mirror_<id> (static) |
| | MirrorYoke_, MirrorPtr_ | Mirror_Head | MirrorGimbal_<id> (so yaw/aim animation is inherited) |
| | MirrorFace_ stays (or its faceMat is assigned to the glb's Mirror_Face) | Mirror_Face | head |
| Receptor | RecPed_, RecRim_, RecHoodTop_, RecHoodBack_ | Receptor_Base / Receptor_Hood | receptor group; the hood glb must fill the SAME box (it is a real sun occluder + collider) |
| | RecCrystal_ stays (charge/latch material animation) | — | — |
| Gate arch | ArchPillar_, ArchCap_, ArchLintel_, OrbCradle_ | Arch_Pillar (×2, mirrored), Arch_Lintel, Orb_Cradle | TrialArch_<gate>; the Pip_ lock pips and Orb_ stay |
| Shutter | ShutterSlab_, ShutterTrim_, ShutterMid_, ShutterRail_ | Shutter_Slab (scaled to spec w×h×d), Shutter_Rail | the slab's moving group (colBox/occBox follow curPos as today) |
| Lever | ShutterLeverBase_, ShutterLeverCollar_ | Lever_Base | the lever group; ShutterLeverHandle_ stays (it is animated) or gets a glb child |

Invariants: colliders (w.cyls, w.boxes), occluders (w.occ), beam origin (mWy + 1.52), ray-hit boxes, switch indices, interaction ids, conduit data and the solver are untouched. **No level data changes, so the 3-check solver result cannot change**, but verify still runs it. Primitives are hidden, not disposed, so tests that query mesh names (gate-bypass, the probes, Sentinel's census) still find them.

## Orientation contract (Blender → glTF → Babylon)
- Prop pivot is bottom-centre. Mirror_Head has its origin at the gimbal centre (Blender z 1.52), and the face looks along Blender -Y, which is glTF +Z, which is the gimbal's beam direction (+Z at yaw 0).
- The loader keeps the glTF __root__ handedness transform. It clones __root__ per part and parents that root (position zeroed) under the target node.

## Where the .glb files live
- Source scripts: art_src/props/<prop>_<variant>.py (headless Blender 4.2.23 at /workspace/tools-blender/).
- Exports: game/assets/props/<variant>/<Prop>.glb in the repo. Under ~40 KB each, flat material colours, no textures (palette-only, matching the pastel low-poly look). check-assets "other" ceiling: 120k tris / 1 MB; our own budget is ≤ 1k tris per prop (the 2 m mirror is 588 tris in v1).
- Preview serving: the preview Worker (scripts/deploy-preview.mjs) only serves inlined HTML, foto.glb and the asset service bindings; any other path redirects to /. So phase 2 adds a `/assets/props/` route that inlines the small props glbs into the preview worker (same pattern as FOTO_GLB). **No change to lumen-asset-v7 or the live Worker while diverging.** Once Paul picks one style, its glbs can move into a pack on lumen-asset-v7 (/assets/packs/) as a normal feature release (Paul's go).
- Loading: LoadAssetContainerAsync (with ensureOfflineMeshopt) of /assets/props/<v>/<Prop>.glb, once per prop type, then instantiateModelsToScene per instance. On failure it falls back silently to the primitives (they were never removed).
