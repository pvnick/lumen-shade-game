# Level 1 placeholder-prop audit (phase 1) — base main 384a872 (v8.0.13)

Method: grep of every procedural mesh builder (vdToMesh / boxGeo / cylVD / octaVD / torusVD / discVD / MeshBuilder.Create*) in src/, cross-checked against a live scene census at 1280x800 (shots.mjs -> shots/info.json, which lists the meshes actually active in each frame). World origin OX = 21000, OZ = 0; positions are level-local (lx, lz) from src/worlds/levels-v7.ts.
Screen size = approximate height in px at 1280x800 from the default chase camera, about 7–9 m back (shots/t1-mirror.png).

Note: the lamp posts (kit.ts lpPost/lpArm/lpLan), shrines (shrineBase/spin), brazier (movers.ts brazierPed_), the Sluice Bell (SluiceBellFrame/Mesh), fences and gate leaves already load .glb art from game/assets/packs (Lamp_Post, Lamp_Shrine, Gate_Pasture/Gate_Sluice, Fence_Meadow...). Their primitive paths are fallbacks only. The census shows **no lpPost, shrineBase or brazierPed** in the scene. So the real placeholder set is the **Optical-Trial kit in src/v7/puzzles.ts (createPuzzleSystem)**, built entirely from primitives with flat StandardMaterial/K.M colours: stone 0x7c7b74, darkStone 0x4d4e56, bronze 0x9a7d48, obsidian 0x2d2142.

## Priority list (all in src/v7/puzzles.ts)

| # | Prop (count) | Mesh names | Where (lx, lz) | Geometry / material now | Collider and behaviour hooks (MUST NOT change) | On screen |
|---|---|---|---|---|---|---|
| 1 | **Sun-Prism Mirror** (4) | node `Mirror_<id>` → `MirrorBase_<id>` (static); child `MirrorGimbal_<id>` (y = 1.52, rotation.y = yaw) → `MirrorYoke_`, `MirrorFace_`, `MirrorPtr_` | t1_mirror (3.6, 57.5); t2_mirror (5.6, 182.2); t3_sun_mirror (-5.4, 221.5); t3_ecl_mirror (4.0, 221.5, eclipse) | base cylVD(0.44 → 0.62, h 0.96, 8 sides), stone or obsidian; yoke torus r 0.54; face discVD r 0.46, emissive gold (sun) or violet (eclipse), unlit; pointer box 0.1×0.1×0.56, bronze. About 2.1 m tall | w.cyls {r 0.62, y0..y0 + 1.9, surface stone}; gimbal.rotation.y animated by rotateMirror/tick; beam starts at mWy + 1.52 along the gimbal yaw; interaction id in levels-v7.ts ACT table (`t1_mirror` etc.) | ~90–130 px |
| 2 | **Gate archway** (3) | `TrialArch_<gate>` → `ArchPillar_<gate>_±1`, `ArchCap_…`, `Pip_…` (lock pips), `ArchLintel_<gate>` | pastureGate (0, 62) w 4.2; sluiceGate (0, 198) w 4.4; sanctumGate (0, 244) w 4.6 | pillars boxGeo(0.72, archH + 0.5 ≈ 3.95, 0.92) stone; caps 0.94×0.26×1.1 bronze; lintel box (halfW·2 + 1.1)×0.46×0.96 darkStone; pips 0.08×0.42×0.06 | Gate blocking = GATE_LINES/barrier() in levels-v7.ts plus Gate_* leaf .glb movers (already art); pips change material colour per orb | ~250–330 px (the biggest placeholder) |
| 3 | **Lock-orb cradle** (5) | `OrbCradle_<orb>`, `Orb_<orb>` (octa 0.46), `OrbRing_<orb>` (torus 0.58) | on each lintel | cylVD(0.32 → 0.42, h 0.26) bronze; orb StandardMaterial lit on latch | orb material/emissive animated on latch | ~40 px |
| 4 | **Solar/Eclipse Receptor** (4) | `RecPed_`, `RecRim_`, `RecHoodTop_`, `RecHoodBack_`, `RecCrystal_` | t1_rec (-4.8, 57.5, hood +x); t2_rec (5.6, 194, -z); t3_sun_rec (-5.4, 238.5, -z); t3_ecl_rec (4.0, 238.5, -z, eclipse) | ped cylVD(0.46 → 0.62, h 1.05); rim torus; hood roof box 1.75×0.28×1.75 stone plus back wall box (backW × 2.35 × backD) darkStone; crystal octa 0.42 | hood boxes are **sun occluders and colliders** (explain the shade); crystal material charge and latch; ray-hit target position | ~150–200 px (hood reads as a black box) |
| 5 | **Shadow-Shutter** (2) | `ShutterRail_`, `ShutterSlab_`, `ShutterTrim_`, `ShutterMid_` | t2_shutter (5.6, 186.6); t3_shutter (4.0, 230) | slab boxGeo(w, h, d) darkStone; bronze trim bars; rail merged boxes | **dynamic BoxCollider + BoxOccluder + beam blocker** move with the slab (tick step 1); the visual must stay exactly w×h×d | ~150–220 px |
| 6 | **Shutter Lever** (2) | `ShutterLeverBase_`, `ShutterLeverCollar_`, `ShutterLeverHandle_` | beside each shutter | base cylVD(0.22 → 0.30, h 1.05) stone; collar; handle box 0.13×0.78×0.13, emissive gold | leverHandle rotation animated (ShutterRuntime.leverHandle); interact id | ~60–80 px |
| 7 | Ground conduits | `Conduit_<id>` | trial floors | instanced tile strips, vertex colours animated | progress animation; flat, so a skin is low value | strips |
| 8 | Beams (not a skin target) | `BeamCore_`, `BeamGlow_`, `BeamImpact_` | — | additive cylinders, rg 1 | gameplay readability; leave as is | — |

## Other primitive or fallback meshes (lower priority)
- src/worlds/L1/l1-fence.ts L1FencePost / L1FenceRail: merged procedural fence (the shipped fence; Fence_Meadow_Cast shadow work is settled, so don't touch it).
- src/worlds/levels-v7.ts SluiceBellFrame / SluiceBellMesh: fallback only (the census shows 10 "Bell" meshes from the glb path).
- src/v7/v7fx.ts CounterSun_*: canon (black disc, magenta ring). DO NOT TOUCH.
- temple-horizon.ts L1TempleHorizonCard: canon sprite with veins. DO NOT TOUCH.
- first-light.world.ts FirstBloomSpire / FirstBloomPulse: goal VFX (stylised already).
- engine/tutorial-guide.ts tutGuideGhost spheres: UI guide FX.

## Non-object aesthetic opportunities (no new features or objects)
1. Retint the trial kit's flat greys (0x7c7b74 / 0x4d4e56 read as near-black under the dusk grade) to pastel stone; even with no models, this is the single biggest lift.
2. The receptor hood back wall is a black slab. A carved, bevelled hood with the same collider box would fix the strongest "placeholder" read in the t1 shot.
3. Bevel and normal-soften the arch pillars, and make the caps capitals.
4. Mirror face: add a fresnel rim (emissive stays for beam readability).
5. Ground conduits: soften the tile edges.
