# First Light — Narrative (Level 1)

Show, don't tell. Never name a philosophy. Darkness, once only the absence of light, has become a hungry predator. It is wrong and horrifying for darkness to be light's equal.

**Theme:** Darkness is no longer empty shadow—it has become a hungry predator. Light having an equal feels wrong and dreadful, never loud or heroic.

**Act 1 — The Gentle World:** Foto wakes in warm dawn gold beside Dawn Shrine. Birds call, grass sways, and First Bloom shines on the north knoll. Foto walks, jumps a bright meadow brook and fallen oak log, flips a wooden pasture latch, crosses one short cottage shadow, and rests at Stile Lamp.

**Act 2 — Something Is Wrong:** At Stile Lamp (`f = 0.24` or crossing `z = 84`), a red-violet second sun creeps over the western ridge with no title card and no voiceline. Birds stop. The sky cools to bruised rose-slate. Ordinary shadows stretch and crawl toward Foto across the Spine; ink-black umbral hedges bleed out of the grass; dark clouds drift overhead.

**Act 3 — The First Confrontation:** Beyond Crestwatch Lamp (`z = 210`), the western ridge opens in jagged notches. The good sun's climb clears the eastern shadow ridge while the Counter-Sun's low red-violet gaze sweeps through the gaps and burns the grass. Foto times both suns, shelters behind the mid-basin stone monolith, climbs Bloom Knoll, and kindles First Bloom. Gold light blooms outward and pushes the dark back—while the Counter-Sun still hangs silently on the western horizon.

| Beat | Act | Trigger | What Changes | ART cue | SOUND cue |
|---|---|---|---|---|---|
| `b1_dawn` | 1 | `t0` (`f = 0.08`), `Dawn Shrine` | Warm peach sky, bright gold sun, full birdsong, intro card | Golden valley vista; First Bloom beacon visible north | Dawn meadow birds + gentle wind + warm day theme |
| `b2_first_shade` | 1 | `z ≥ 68` (cairn eave) | Mild shadow band across trail; slight meter dip, instant recovery at L1 | Soft cool blue-grey shadow; warm ring on `Stile Lamp` | Subtle low-pass duck in shade; warm lamp chime at L1 |
| `b3_quiet_rise` | 2 | `f ≥ 0.24` OR `z ≥ 84` (`Stile Lamp`) | No HUD/card. Sky shifts cooler violet-rose on west rim; red-violet Counter-Sun peeks over west ridge | `counterSunMode: 'smudge'`, western horizon tint, lengthening Spine shadow | **Birds cut to silence** (1.5 s fade); soft sub-bass **dread motif** enters |
| `b4_creeping_dark` | 2 | `z ≥ 135` (`Spinegate Lamp`) | Shadows creep toward Foto; umbral hedges & clouds appear | Ink-violet umbral rim + slow-drifting cloud shadows + ground creep telegraph | Dread motif deepens; umbral proximity hum + cloud telegraph whoosh |
| `b5_gaze_opens` | 3 | `z ≥ 206` (`Crestwatch Lamp`) | Western ridge breaks open; Counter-Sun fully visible and actively burning in sweeps | `counterSunMode: 'full'`, red-violet burn ground tint, 2.75 s sweep telegraph | Dread motif tightens + directional Counter-Sun gaze bed (`setGaze` / `setBurning`) |
| `b6_relight_resolve` | 3 | `First Bloom` (`z ≥ 250` or E) | Bloom flares gold; umbral veils dim/recede; sky warms halfway; Counter-Sun remains on west horizon | Golden pulse wave from shrine; fog clears 30%; red-violet disc stays parked low-west | **Relight resolve** warm chord + birds faintly return, low drone lingers underneath |

**Why this introduces the Counter-Sun best in Level 1:**
- Act 1 establishes a safe, legible baseline for ordinary shadow (`-21/s`) before breaking the rule.
- Cutting birdsong and shifting the sky without a title card lets the player *notice* the red-violet sun themselves, creating genuine unease instead of tutorial noise.
- Keeping Act 2 sheltered behind the West Escarpment teaches umbral walls and moving clouds under the Counter-Sun's visual presence without unfair off-screen burns.
- Delaying actual `-40/s` burning until Act 3's open basin means every mechanic has already been mastered individually before the two-sun tug-of-war.
- Leaving the Counter-Sun on the horizon after lighting First Bloom resolves the level's tension while setting up Level 2 with zero exposition.

---

## Art and Sound cue list (compact)

| Beat | Art | Sound |
|---|---|---|
| `b1_dawn` | Golden valley vista; First Bloom beacon visible from the shrine, looking north | Dawn meadow birds, gentle wind, warm day theme |
| `b2_first_shade` | Soft cool blue-grey ordinary shadow; Stile Lamp ring visible ahead | Subtle low-pass duck in shade; warm lamp chime on arrival |
| `b3_quiet_rise` | Sky shift to cooler violet-rose on the west rim; `counterSunMode: 'smudge'`; red-violet disc peeks over the west ridge; Spine shadow lengthens. No title card, no voiceline, no HUD sting. | **Birds cut to silence** (1.5 s fade); soft **dread motif** enters over 3 s |
| `b4_creeping_dark` | Ink-violet umbral rims; slow-drifting cloud shadows; 2.75 s ground telegraph | Dread motif deepens; umbral proximity hum; cloud telegraph whoosh |
| `b5_gaze_opens` | `counterSunMode: 'full'`; red-violet burn tint on the grass; 2.75 s gaze telegraph | Dread motif tightens; directional gaze bed (`setGaze` / `setBurning`) |
| `b6_relight_resolve` | Golden pulse from First Bloom; umbral veils recede; fog clears ~30%; sky warms halfway; red-violet disc stays parked low-west | **Relight resolve** warm chord; birds return faintly; low drone lingers as a hook |
