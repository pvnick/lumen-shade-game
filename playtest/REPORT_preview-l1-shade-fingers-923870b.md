# Lumen · L1 shade-fingers PREVIEW · 923870b (pass 8b): fun + polish pass

**Not Neon-reviewed.** Neon is still out until about Dec 8. I reviewed every screenshot myself and used no other model.
- Test window: 8:22 to 9:05 AM ET, Thu Dec 3 2026.
- Build: preview https://lumen-shade-game-preview.pvnick.workers.dev/ (branch `l1-shade-fingers` @ `923870b`). Live is still v7.2.3 and was not touched.
- Read-only: the fun rubric came from `origin/design/levels:design/levels/research/fun-level-design.md`, and the source from a separate worktree. No checkout over anyone's work, no git config changes, nothing merged or deployed.
- Constraints honoured:
  - **The finger look stays as Paul approved it ("Actually its looking fabulous").** I flag only clear bugs around the fingers, never taste.
  - **L1 stays the live tutorial.** Same path, same acts, same lessons. Nothing here reroutes or changes a lesson.
- Rig: same as previous passes.
  - Desktop 1280×720 at High quality.
  - Pixel 7 (412×915) and iPhone 14 (390×844), portrait and landscape, Mobile quality, `isMobile` and real CDP touch.
  - The Stile cutscene runs with `?capture&cine`, because harness flags skip it otherwise.

**Stamp.** The preview shows **`v7.2.3 · 13e1a08`** on the title screen and in-game, on desktop and all 4 phones. It does **not** say 923870b, because `game/version.js` on the branch was never restamped. The served bundle *is* pass 8b: it contains the commit's new constants (`splay:.364`, `1.85-1.35`, the pass-8b finger lengths) and `FINGER_TIMING {linger:3, stir:2.4, close:.7, hold:2, retract:1.2, cooldown:3.5}`.

**Headline.**
- The fingers work as a tutorial mechanic. The grab reads clearly, the warning is fair, and it is hard to be caught unless you really stand still.
- L1 is still completable: 2/2 desktop replays and 4/4 touch viewports, 0 deaths, no page errors. Collision is unchanged apart from the new hero-oak stones.
- The biggest problems are around the fingers, not in them:
  1. The Stile cutscene is framed for landscape. On portrait phones it loses Foto and clips the suns.
  2. The lamp lesson and the new shade lesson talk over each other at the Stile.
  3. The HUD and touch controls stay up during the cutscene.
  4. On phones the stir warning is quiet: faint on Mobile quality, and there is no close/grab sound.

---

## 1. Findings ranked by how much they hurt fun or polish

| # | Sev | Tag | Where | Finding | Steps | Expected | Actual | Shot |
|---|---|---|---|---|---|---|---|---|
| 1 | **Medium-High** | **[Coder]** | L1 Stile cutscene, portrait phones | **The cutscene is framed for landscape only** | Pixel 7 or iPhone 14 portrait, walk into the Stile Lamp ring (first time) | Evil sun and golden sun in shot A; Foto, lamp ring and the reaching hand in shot B (as on desktop) | Shot A (0–2.3 s) clips the evil sun at the left edge and the golden sun is off-screen. Shot B (2.3–6.8 s) **never shows Foto**: the hand reaches toward the right edge of the screen. Landscape phones are fine. | `shots-annotated/PREV1_cutscene_portrait_framing_BUG.jpg`, `cine/<device>/cine_*.jpg` |
| 2 | **Medium** | **[Level Designer]** (wording), **[Coder]** (sequencing) | L1 Stile Lamp, all devices | **Tutorial text conflicts at the Stile** | Reach the Stile Lamp for the first time | One message at a time: lamp lesson, then the shade lesson | During the cutscene the lamp hint *"Stile Lamp: Foto will rekindle here. Press E [Tap Rest] to wait…"* shows for about 3.3 s, while **E / Rest skips the cutscene**. The cutscene's own *"Something stirs in the west…"* never appears (overwritten). Right after the cutscene three messages show at once: the card *"Lamps refill your light… Hold E to rest"*, the prompt *"Press E: wait here"*, and the hint *"The shade has woken… Keep moving."* That reads as "wait here" and "keep moving" together. Fix without changing the lesson: suppress lamp hints while `W.cine.active`, queue the "stirs" line, show the shade line after the lamp card, and add "lamps and sun patches are safe". | `shots-annotated/PREV2_stile_tutorial_text_conflict.jpg` |
| 3 | **Medium** | **[Coder]** | L1 Stile cutscene, all devices | **The HUD and touch controls stay on screen during the cutscene** | Watch the cutscene | A clean shot (letterbox or HUD hidden) with only the skip prompt | Meter, sundial and labels, goal pill, "Graphics: High", the distance/controls line, and on phones the stick plus Jump/Rest/Use/Sprint all overlay the scene. It looks unfinished. | `shots-annotated/PREV4_HUD_over_cutscene.jpg` |
| 4 | **Medium** | **[Sound]** (+ [Coder] hook) | L1 linger hands, phones especially | **The grab has no close/release sound, and phones get a faint stir warning** | Idle 3 s near any hero oak | Telegraph in sight *and* sound (rubric F8) on every preset | Only one `creep.mp3` plays, at stir start (and once in the cutscene). The close (0.7 s) and the hold/drain have no cue of their own. The "reaching for Foto" hint shows **only on the first stir**. On Mobile quality the stir hand is drawn lighter (alpha 0.5), so on a phone the warning is a soft blur (`PREV3`, Pixel 7 panel). Suggested fix without touching the finger look: a short close "snap"/drain sting and a release exhale, plus a brief HUD meter pulse at stir start. | `shots-annotated/PREV3_grab_sequence_KEEP.jpg`, `audio/audio_probe.json` |
| 5 | **Medium** | **[Concept Designer]** + **[Art]** | L1 and other levels (G3) | **L1 now has two shade palettes** | Compare finger shade, hedge/wall shadows, Crestwatch, and L3 | One readable rule for shade colour | Fingers are grey-green (mean mid-shade 83,94,63). Ordinary cast shadows of walls and hedges are violet-blue (52,44,68). The Act 3 bad-sun grade and burn tint are violet (103,83,67). L2–L8 umbral bands are still purple-black. **Keep the fingers.** Decide which other shade surfaces follow them, or state the rule (for example "violet = the bad sun only"). | `shots-annotated/PREV5_shade_palette_two_languages_in_L1.jpg` |
| 6 | Low | **[Art]** / [Coder] | L1 lee (B-GR1) | The violet inverse-sun grade still tints the safe lee shadow and wall faces in on windows (main's v7.2.3 grade is in this branch) | Lee, f 0.55 | Lee shadow stays clean | Mild violet on the lee wall faces and shadow | `gfx/desktop/lee_f55.jpg` |
| 7 | Low | **[Coder]** | L1 hero oaks | **The hero-oak stones are walk-through** (no collider on the 2 `Rock_A` per oak) | Walk at the stones beside the Stile oak (10.8, 78.0) or the Intro oak (−13.4, 143.3) | Blocked, like other rocks | Foto walks through the stones or stands inside one. The sweep flags `inside` at (10.5, 79.5) and (−13.5, 143.5). | `shots-annotated/PREV6_hero_oak_stones_walkthrough_BUG.jpg` |
| 8 | Low | [Art] | L1 Hedgewatch (N8) | The drift hedge still reads as green topiary on a dark bed, not an umbral veil | Hedgewatch, f 0.44 | Umbral read | Unchanged | `gfx/desktop/hedge_f44.jpg` |
| 9 | Low | [Art] | L1 HUD dial (N10) | The dial labels (Crossing / East Ridge / Clear / Go) still overlap on desktop | Any L1 frame (also visible during the cutscene) | Readable labels | Unchanged | `cine/desktop/post_3.jpg` (top right) |
| 10 | Low | [Art] / [Level Designer] | L1 ridge gate (N11) | Leftover rim line and dark pool after Go | Lee, f 0.54 | Clean after Go | Unchanged | `gfx/desktop/n11_after_go_f54.jpg` |
| 11 | Low | [Coder] | Preview stamp | The preview stamp says `v7.2.3 · 13e1a08`, not the branch commit | Title or HUD corner | `… · 923870b` (or a "preview" tag) | Not restamped; I confirmed the build from the bundle instead | `shots/title_desktop.jpg` |
| 12 | Low | [Coder] | Stile cutscene | The cutscene replays on every level restart or re-entry. It does not replay after a death, which is good. | Restart L1 (R or the level menu) and walk to the Stile | Once per session, or a shorter replay | It plays again (still skippable) | `cine/desktop/cine.json` (`afterRestart.active: true`) |
| 13 | Info | [Coder] | Hero oaks | The trunk colliders are 6 m tall: 9 new `float` flags at the 5 trunk tops (L1 float 110 → 119). Probably unreachable. | Collision sweep | n/a | n/a | `collision/c7_L1.json` |

## 2. What is good and should be kept

- **The finger look and the grab sequence.** I did not judge the look (Paul approved it). Mechanically it reads well:
  - The stir reaches, then closes on where Foto stood.
  - Foto dims under the hand.
  - The hand retracts and Foto recovers to 100% in sun within about 2.5 s. `PREV3`.
- **The escape is fair and touch-safe** (rubric F13). I stood still 4.3 m from each oak trunk, then walked toward the path, reacting 0.3 / 1.0 / 1.8 / 2.3 / 2.8 s after the stir began, at full speed and at 85% stick:
  - Every attempt escaped with **0 light taken by the fingers**, even 2.8 s in (0.4 s into the close), because the close lands where Foto *was*.
  - Only an idle Foto, or one reacting 3.4 s in (during the hold), is caught.
  - Escape window ≈ 2.4 s stir + about 0.5 s of close ≈ **2.9 s**.
- **The stirring hand never drains Foto** (code safety pass, confirmed). Walking past or zig-zagging near an oak at full or half pace never triggered a stir.
- **One idle grab costs 60–71% light** and is never lethal from a full meter. Deaths only come after other mistakes. That suits a tutorial.
- **The cutscene is short (6.8 s) and skippable:**
  - Space, Enter or E on desktop; tap Jump on phones (measured: ends within 1 frame).
  - It does not replay after a death, and lesson cards wait for it.
- **Completion and collision held:**
  - L1 replay High and Mobile: PASS, 0 deaths, 73.7 s, min meter 43.7 (live v7.2.3: 37.2).
  - Touch, all 4 viewports: PASS, 0 deaths, min meter 27.37.
  - Collision sweep L1 desktop and mobile: route PASS, counts within ±5 of live except the new stones and trunk tops.
  - No page errors anywhere.
- **Audio is light and clean.** No new audio files; the cutscene and each stir reuse the existing `creep.mp3` once, with no doubles and no other cue changes. I saved no mix.wav because there is nothing new to listen to.

## 3. Fun rubric score (L1 on the preview)

| # | Check | Score | Note |
|---|---|---|---|
| F1 | One catch per room | Pass (Act 3 partial) | The linger rule is level-wide. In Act 3 it stacks with the inverse sun and the ridge gate (act3S hand), so 3 systems are in view. |
| F2 | Teach alone, cheaply | **Partial** | It is taught alone, at a lamp, by the cutscene, which is right. But the text conflict (#2) muddies the lesson. |
| F3 | Reinforce, then twist | Pass | Five linger oaks across Acts 1–3, and act3S sits in the combine room. |
| F4 | The catch bites | Partial (by design) | The fingers only bite an idle Foto: the solver route never triggered one, and a grab is 60–71% and not lethal from full. Fine for a tutorial. |
| F5 | Rushing fails, reading wins | Not re-measured | Level logic outside the fingers is unchanged. |
| F6 | Generous margins | Pass | Min meter 43.7 desktop, 27.37 touch (≥ 25%). |
| F7 | Fast, fair failure | Pass | 3 s idle plus 2.4 s stir before any drain; more than 4 s warning before dark from any meter above about 65%. |
| F8 | Warn before danger | **Partial** | Sight plus one sound on desktop. The hint is first-time only, there is no close cue, and the stir is faint on Mobile quality (#4). |
| F9 | Walls read as walls | Pass | The grey-green hands read as shade, distinct from violet walls. The palette question is under #5. |
| F10 | Little world in view | Pass (unchanged) | |
| F11 | Rest beats | Pass | The Stile cutscene adds a beat at a lamp. |
| F12 | No soft-locks | Not audited | Route and touch both complete. |
| F13 | Touch-fair | **Pass** | Escape window about 2.9 s; works at 85% speed; same rules on every preset. |
| F14 | Optional risk, earned reward | n/a (unchanged) | |
| F15 | Story order | Pass | "The shade has woken" gives the story reason, at the right place. |

## 4. Bugs (summary)

| ID | Sev | Tag | Short |
|---|---|---|---|
| P-1 | Medium-High | [Coder] | Portrait cutscene framing loses Foto and clips the suns (#1) |
| P-2 | Medium | [Level Designer]/[Coder] | Stile text conflict: lamp hint during the cutscene, "stirs" line overwritten, wait vs keep-moving (#2) |
| P-3 | Medium | [Coder] | HUD and touch controls during the cutscene (#3) |
| P-4 | Low | [Coder] | Hero-oak stones walk-through (#7) |
| P-5 | Low | [Coder] | Preview stamp not restamped (#11) |
| P-6 | Low | [Coder] | Cutscene replays on every restart (#12) |

Open from earlier passes: G3 (#5), B-GR1 (#6), N8 (#8), N10 (#9), N11 (#10).

## 5. Worth a deeper pass later today

1. **Natural-pace sessions** (real-time, no harness flags) on portrait phones: does a normal player linger near an oak by accident, for example reading a card or looking around? The linger counter runs whether Foto moves or not, as long as he stays within about 7.3 m of a trunk. My zig-zag test never triggered it, but slow camera-look idling might.
2. **Camera occlusion by the hero oaks.** Trunks are `noCam`, and one of my framings had the trunk hiding Foto completely during a grab. Check the follow camera on the Spine and Intro oaks.
3. **The Intro and Meadow oak canopies** rendered pale, almost white, at close camera on desktop and phones. Check whether this is lighting or LOD.
4. **Real touch-stick escape** (I emulated 85% speed with keys) and the Sprint button during a stir.
5. A re-check once Coder restamps the preview, plus a portrait cutscene re-framing check.

## 6. Artifacts
`playtest/preview923/`:
- `shots-annotated/`
- `cine/` (5 devices)
- `gfx/` (5 devices)
- `linger/`, `collision/`, `mobile/`, `shots/`, `audio/`, `logs/`, `scripts/`
