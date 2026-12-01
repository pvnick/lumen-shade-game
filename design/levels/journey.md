*Revised 11:37 and 11:41 PM ET to follow Paul's direction. Darkness has risen to stand as light's equal, and that is wrong:
light is rightfully supreme. "Darkness was always understood to be the absence of light. But the corruption has infected
the realm, turning darkness into a hungry predator." Foto restores the true order.*

### Premise: the Counter-Sun

**Darkness used to be nothing.** It was only the place where light wasn't: a pause, a resting place, never a thing with a
will. Light rules, and the dark was its absence.

Then something rose that should not be. Opposite the sun, a **Counter-Sun** climbed into the sky: a black disc with a
violet rim, the dark crowned as the sun's *equal*. Under that false balance the absence became a **presence**, and the
presence is **hungry**. The dark now hunts, imitates light to lure, and **feeds** on life and glow. That is the drain
mechanic: **when shade drains Foto, the dark is feeding on him.** Lamps are wards it fears like a beast fears fire.

The **Sun-Road** was the true order's spine: a chain of sun-shrines from the summit down to the Vale, each holding a
sun-heart. Under the Counter-Sun the shrines went dark one by one. Where each one failed, the dark set up a mock shrine,
and its hunger spread through the land around it. The Vale's Beacon is down to its last ember.

Foto is kindled at the lowest shrine. He climbs the Road and relights each sun-heart (each level's goal). A relit heart
**tips the false balance back**:
- the Counter-Sun shrinks in that level's sky;
- the mock shrines go out;
- the shade there falls still and **becomes mere absence again**. It stops hunting.

At the summit, the **Rime Lantern** is the Road's source. When it burns, the Counter-Sun is gone: one sun again, and a
night that is only night, empty and harmless.

The premise is never spoken in labels. It's carried by imagery: a **false balance**, a dark that **copies** light, a dark
that **hunts**, and **things that should not be**.

### The imagery of the false equal

Every item below is dressing and presentation. None of it adds a hidden hazard.

- **The Counter-Sun** on the skybox, opposite the real sun's arc. It's largest in early levels and shrinks with each relit
  heart. It casts nothing: Foto's light is ruled by the real sun only.
- **Shadow-lamps:** mock wards the dark builds beside dead shrines. Black iron, a violet-black flame that burns
  *downward*, and an **inverted** sun-glyph on the base.
- **Inverted sun-glyphs:** the Road's sun-and-flower crest carved upside-down, rays pointing inward, on walls the dark has
  claimed.
- **Mirror-shade:** in deep shade, a dim violet silhouette of Foto walks a step behind him, copying his glow as a dark
  outline. It's a cosmetic reflection only, and it fades instantly in sunlight.
- **Scales out of true:** balance-scales and twin pillars, one gold and one black, set level. Purified, the gold pan sinks
  and the black pillar cracks.
- **The dark as a predator.** All of this is presentation layered on the real, unchanged rules:
  - **Stalking creep:** the violet shade-creep motes lean and stretch *toward* Foto like reaching claws, and drift a
    little in his direction while he stands still nearby.
  - **Drained husks:** grey, hollowed plants and moth-wings left where the shade has fed. They're placed only in
    **permanent** shade, the areas that are dark all day (Elder fern gloom, the Gloam by day, the Hourpipe gaps, the
    crevasse rims), so a husk always means "this is shade" and never sits on a timed sunny path.
  - **Recoil from wards:** at each lamp's warm ring the dark visibly pulls back. Violet tendrils curl away from the edge
    and smoke off, like a beast from fire.
  - **Feeding feedback on Foto:** while the meter falls, thin violet threads draw glow off his fur toward the shade, and
    their density follows the actual drain rate. In sun they snap off.
  - **Eyes in the gloom (rare, decor only):** a pair of faint violet glints deep in permanent shade, which blink out
    when light touches them. They're never on or near the critical path.
- **Things that should not be:** flowers that face *away* from the sun; ferns that grow toward shade; shadows that point
  the wrong way for a beat before snapping true. That last one is decor only, away from any route.

### Fairness rules for the dark's mimicry

These rules are binding for every level.

1. **A false light never helps or hurts by itself.** Shadow-lamps are **not** lamps in code. They aren't in `w.lamps`,
   give no E prompt, and set no checkpoint. Standing near one is exactly as dark as the shade around it, so the meter
   tells the truth instantly.
2. **False is readable before it can matter.** Three cues that can't be confused:
   - Colour: **violet-black is never safe, warm gold or white is always safe**.
   - Shape: the flame burns down and the glyph is inverted.
   - Behaviour: no warm ring on the ground, and the meter doesn't rise.

   Shadow-lamps are never placed where the player has to choose a ward under time pressure. They stand only by dead
   shrines, in the open, and away from the critical path.
3. **The real telegraphs stay exactly as in v6:**
   - Shade-creep motes 2.5 s ahead. Now drawn as violet tendrils, same timing and sound.
   - Bridge and gate flicker ~2.3–3 s ahead.
   - Event countdowns and E-wait auto-stop.

   The mimicry never imitates a telegraph. Nothing flickers like a fading bridge unless a bridge is fading.
4. **Mirror-shade only ever appears where Foto is already losing light.** It confirms the meter and never contradicts it.
5. **The hunter look never changes the hunter's rules.** Where the shade is still comes only from the sun raycast, and the
   drain still comes only from `rules`. The stalking creep is purely cosmetic:
   - it's still spawned exactly at the true future-shade points, with the same 2.5 s lead;
   - "leaning toward Foto" is an animation of each mote in place, capped at about 0.5 m, so it never marks a cell as dark
     that won't be dark.

   Feeding threads, breathing and eyes only ever *confirm* what the meter already says. There's no chase AI and no
   hidden damage.

**Sound:** the existing shade layer (low-pass, ducking, drone) becomes the hungry dark's voice.
- **Breathing:** a slow, low, wet inhale/exhale inside the drone whose rate follows the actual drain. It quickens with
  deeper shade and night, and stops the moment Foto is in sun or at a ward. It's honest feedback, not a jump-scare.
- **Feeding:** a faint gnawing grain while the meter falls below about 30%, a second cue on top of the existing warning
  ducking.
- **Recoil:** a hiss-and-retreat when Foto reaches a ward ring.
- **Mimicry:** a *reversed* echo of Foto's own glow chime inside the drone.
- **Relit heart:** a clean major chord that resolves the drone. In that level the breathing and the echo fall silent for
  good, because the dark there is only absence again.

### Gloamcap Hollow: the last true light in the dark

Moonlight is **sunlight held in the night**, the sun's own light still ruling after it sets. That's the proof that the
dark was never light's equal. Under the Elder Canopy, the **moonpetals** are the last flowers that still drink it. The
Counter-Sun's shade owns the hollow by day (the Gloam drains 18/s), and at night it expects the hollow to be its own. But
at dusk the moonpetals open and shine with the sun's borrowed light, which is **true light** holding out in the dark.

- The catch, *"the dark is the key"*, now reads: *"even at night, the light is still the sun's."*
- Foto doesn't walk "with" the dark. He walks the moonpetals' path *through* it.
- The **Moon Chalice** at the end gathers that held sunlight, and its silver beam joins the Road.

At night the dark prowls the Gloam and **recoils** from every open moonpetal's ring, so the safe path reads as a trail of
light the hunter can't enter. Fairness: the moonpetals glow **silver-white with a gold core**, never violet. Around them the dark has planted
**mock-petals**: black, closed, and turned away. They stand off the trail and give no light, and the meter shows that
at once.

The mechanics don't change. Intro card:

> *"By day the shade under the caps is the deepest Foto has seen. But at dusk the moonpetals open, and they shine with
> the sun's light, held through the night. Wait at the Threshold ward; go when they open; stay petal to petal. Trust only
> the silver."*

### The journey, level by level

| # | Level | Story beat | Mechanic beat: why after the last | Entry (what Foto sees or carries) | Exit lure (what draws him on) |
|---|---|---|---|---|---|
| 1 | **First Light** (tutorial) | Foto is kindled at the Dawn Shrine. A small Counter-Sun hangs low opposite the dawn | Light heals, shade drains; the sun moves; wait at a ward (E) | Dawn; a newborn glow; one inverted glyph under the west path's roof | The First Bloom flares and the glyph cracks. Below, the Vale's Beacon gutters beside a black twin, a shadow-lamp |
| 2 | **The Sunlit Vale** (prologue) | A village living by the false balance: cottages with one gold shutter and one black, shadow-lamps on half the posts | Free roam at scale: wards, climbing, the sun | Morning; the dimming Beacon and its black twin | The Beacon flares and its twin goes out. A beam strikes into the Elder forest, where the Counter-Sun's shade is deepest |
| 3 | **Elder Canopy** | The Elders' great shadow-wall has been taught to move like a second sun's shade | First lever; the shadow-wall swings at noon | Morning; rope bridges; ferns growing *toward* the gloom; the Beacon-beam at the Heartwood | The Heartbloom opens and the ferns turn back to the light. Below the roots, a silver glow holds out |
| 4 | **Gloamcap Hollow** (NEW) | The last true light in the night: the moonpetals | Night crossing; only ward-waiting is reused | Late afternoon; a Heartbloom petal drifts down with Foto; mock-petals turned away | The Moon Chalice fills. At dawn its silver runs into a crystal fissure where the mesa's crystals have been turned to black glass |
| 5 | **Prism Hollow** | Crystals that should bend sunlight have been mirrored dark: half the prisms are black twins | Steering light: sun-eye, prisms, beam lock | Dawn; the Chalice's silver at the cave mouth | The Heart Prism fires up through the mesa and burns a true, upright sun-glyph into the temple floor |
| 6 | **Temple of the Sundial** | The temple keeps two gnomons now, one gold and one black, and the black one casts no shadow. The hours have been made "equal" | Scheduling: hour-gates and louvres | Morning; Foto rises into the Court of Hours | The Sun Altar lights, the black gnomon falls, and the true shadow points at a stair in the amber cliff |
| 7 | **Hourpipe Gallery** (NEW) | Every sun-pipe has a black counter-pipe beside it that pours nothing | Pacing: hours as a moving path. A breather after Temple | Morning; the true shadow's arrow on the gallery mouth | The Amber Heart drinks the last pool and the counter-pipes shatter. Above the cliff, the first sky-isle hangs moored by a light-bridge |
| 8 | **Drifting Isles** | The storm bank is the Counter-Sun's court. Black clouds drift in perfect step with the white ones | Standing on light: light-bridges, clouds, falling | Morning; the Amber ray ending at the Skyhearth; the Counter-Sun huge over the summit | The Zenith Bloom splits the storm bank. Its beam strikes the summit glacier, where a sun-eye sleeps in the ice |
| 9 | **The Rimeglass Crevasse** (NEW) | The source. The Counter-Sun stands at its zenith over the glacier, and the ice mirrors it everywhere | Planning around light: L5's beams feed L8's bridges | Late morning; the Zenith beam frozen into the ridge | The Rime Lantern burns and the Counter-Sun goes out. The ending runs down the Road, each shrine flaring and each black twin falling. One sun; night is only night |

**Why the inserts sit where they do:** unchanged from v1.
- **Gloamcap at 4:** night is taught early and alone, it's the way down from the canopy, and it gives Prism its next-dawn
  start.
- **Hourpipe at 7:** a gentler pacing level after the hardest one, and the climb to the clouds.
- **Rimeglass at 9:** it combines beams and bridges, so it comes after both, and it's the summit.

The order of existing levels doesn't change.

### Dressing, telegraphs and sound per level

These are proposals only. Nothing has been sent to Art, Coder or Sound.

Predator dressing runs everywhere: stalking creep, husks in permanent shade, recoil at wards, feeding threads. The table adds the
per-level touches.

| Level | Imagery of the false equal and the hungry dark (Art) | Telegraph tie-in (Coder, timing unchanged) | Sound |
|---|---|---|---|
| First Light | Inverted glyph under the west roof; flowers facing away from the sun; a few husked vines under the west roof | Creep motes as violet tendrils | Reversed-chime echo in the shade drone |
| Vale | Gold/black shutters; shadow-lamps on posts; the Beacon's black twin | None new. Shadow-lamps have no E prompt and no ring | Same |
| Elder Canopy | Ferns leaning toward shade; husked ferns and eyes in the gloom far below; ash bark on the shadow sides | Unchanged | Gloom drone below the bridges |
| Gloamcap | Silver-gold moonpetals vs black, turned-away mock-petals off the trail; husked caps; at night the dark recoils from each petal's ring | Petal close: strobe, 3 s, unchanged | Clean bell for petals; drone for the Gloam |
| Prism Hollow | Black twin crystals beside the true ones (decor, not interactable) | Interactables keep their gold arrow; black twins have none | Crystal ring when cleansed |
| Temple | The black gnomon (no shadow); scales set level | Gate flicker unchanged; the hour stones stay gold | Stone grind |
| Hourpipe | Black counter-pipes that never pour; husks in the gaps between pools; the dark lunges in after each dry pool | Only true pipes pre-glow (gold); counter-pipes never glow | Pipe pour vs a hollow silence |
| Drifting Isles | Black clouds mirroring the white | Bridge-fade flicker unchanged (orange) | Storm with reversed echoes |
| Rimeglass | Mirror-ice reflecting the Counter-Sun; frost veins; eyes deep in the crevasses | Bridge flicker unchanged; the socket glows gold when fed | Ice crackle |

**Connecting props and vistas:**
1. **The shrinking Counter-Sun:** one skybox element whose size is driven by the number of solved hearts. It's the
   game's whole progress bar, written in the sky.
2. **Sun-heart motes:** a gold mote per relit heart orbits Foto in later levels.
3. **Black twins fall:** every goal has a dark mock-twin nearby that collapses on `levelDone`.
4. **Next-shrine vista:** each maze shows the next level's landmark in the exit direction.
5. **Wards vs shadow-lamps:** one shared true-ward silhouette (`Lamp_Shrine`), always gold with a warm ground ring, next
   to its readable counterfeit.
6. **Waystones:** an upright sun-glyph where the order holds, an inverted one where the dark has claimed. Each flips
   upright when its heart is relit.
