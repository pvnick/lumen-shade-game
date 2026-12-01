**Premise: the Sun-Road relay.** Long ago, a chain of sun-shrines carried the light from the summit of the world down to
the Vale. One by one the shrines went dark. The Sun Beacon in the Vale now flickers at its last ember. Foto was kindled at
the Dawn Shrine, on the lowest step of the Road. He climbs the Sun-Road upward, relighting each shrine's heart (each
level's goal). His aim is the **Rime Lantern** on the summit glacier, the source. When it is lit, the whole chain blazes
back down to the Vale. Every goal is a relay node, so every level ends by sending a beam *up* toward the next.

Every level's goal is already a "heart" or "bloom" (Heartbloom, Heart Prism, Sun Altar, Zenith Bloom), and the lamps are
the Road's waystations, so the premise fits the shipped levels without rewriting them.

**Geography:** one continuous climb. Hillside cradle → village vale → giant forest canopy → down through the roots into the
sinkhole → under the mesa → onto the mesa top → up its amber cliff → above the cloud sea → the summit glacier.

**Time arc:** one great day and night across the journey. Dawn (First Light), morning (Vale, Canopy), dusk and night
(Gloamcap), the next dawn underground (Prism), the full day on the mesa (Temple), the afternoon climb (Hourpipe), the high
morning above the clouds (Isles), and the cold afternoon at the summit (Rimeglass). The mechanics follow the same arc:
first *read* the sun, then *wait* for it, *use* the dark, *steer* the light, *schedule* it, *pace* it, *stand on* it, and
finally *plan around* it.

| # | Level | Story beat: why here | Mechanic beat: why after the last | Entry (what Foto sees or carries) | Exit lure (what draws him on) |
|---|---|---|---|---|---|
| 1 | **First Light** (tutorial) | Foto is kindled at the Dawn Shrine, the Road's first step | Light good, shade bad; the sun moves; wait at a lamp (E) | Dawn; a newborn glow in a vine-roofed hillside walk | The First Bloom opens. Below, the Vale's Sun Beacon flickers weakly |
| 2 | **The Sunlit Vale** (prologue) | He goes down to the village to reach the failing Beacon | Free roam: lamps, climbing, the moving sun at scale | Morning; cottages, giant trees, the dim Beacon | The Beacon flares just enough to throw a thin beam into the Elder forest. The Road begins there |
| 3 | **Elder Canopy** | The Road climbs into the canopy toward the Heartwood | The first lever. The whole forest's shadow swings at noon | Morning; rope bridges, and the Beacon-beam ending in the Heartwood | The Heartbloom opens at dusk. Its petals point *down*: a moon-pale glow under the roots |
| 4 | **Gloamcap Hollow** (NEW) | The next shrine is under the forest, in the sinkhole the roots hold up | Night becomes a resource. Only lamp-waiting is reused | Late afternoon; the canopy's roots overhead; a Heartbloom petal drifts down with him | The Moon Chalice fills at night. At dawn its light runs into a crystal fissure in the mesa wall |
| 5 | **Prism Hollow** | The fissure leads under the mesa to the Heart Prism | Steering light: a sun-eye, prisms, a beam lock. A beam is walkable light, like the petals' | Dawn; a cave mouth lit by the Chalice's blue glow, then the first skylight well | The Heart Prism fires a beam up through the mesa roof. A sun is engraved where it lands, on the temple floor above |
| 6 | **Temple of the Sundial** | The beam marks the temple on the mesa top | Scheduling: hour-gates and louvres. Plan a whole day | Morning; Foto climbs out of a floor-shaft into the Court of Hours | The Sun Altar lights. The gnomon's shadow points at a stair cut into the amber cliff behind the temple |
| 7 | **Hourpipe Gallery** (NEW) | The temple's back stair climbs the cliff through the old pipe-gallery | Pacing: hours as a moving path. A breather after Temple | Morning; the gnomon-shadow arrow on the gallery mouth; cloud islands visible far above through the pipes | The Amber Heart catches the last pool and lights a skyward ray. At the cliff top, the first floating isle is moored by a light-bridge |
| 8 | **Drifting Isles** | Above the cliff, the Road crosses the cloud sea | Standing on light: light-bridges and clouds. A falling death | Morning; the Amber ray ending at the Skyhearth; the glacier peak behind the clouds | The Zenith Bloom opens. Its beam strikes the summit glacier, and an ice ridge glints with a sleeping sun-eye |
| 9 | **The Rimeglass Crevasse** (NEW) | The summit glacier and the source, the Rime Lantern | Planning around light: L5's beams feed L8's bridges | Late morning; the Zenith beam frozen into the ridge ice | Lighting the Rime Lantern sends the relay back down through every shrine. The ending shows the Vale Beacon blazing |

**Why the inserts sit where they do:**
- **Gloamcap at 4:** it's the simplest new idea (only waiting is reused), so it belongs early. Geographically it's the only
  sensible way down from the canopy into the mesa caves. Its night gives a natural "next dawn" start for Prism Hollow.
- **Hourpipe at 7:** it keeps Temple's hour-reading but removes gates, which eases the curve after the hardest level.
  It's also the physical climb from the mesa top to the clouds.
- **Rimeglass at 9:** it combines Prism's beams with the Isles' bridges, so it has to come after both. As the summit, it
  is the natural ending.

There's no reorder of existing levels: the menu becomes `[1, 0, 2, G, 3, 4, H, 5, R]`, with the new indices wherever
Coder appends them.

**Make the flow felt: connecting props and vistas.**

1. **Relic motes** (Art + Coder): each solved goal adds a small mote that orbits Foto in later levels, and he carries them
   into the next level:
   - leaf-green (Heartbloom)
   - moon-cyan (Chalice)
   - prism-white (Heart Prism)
   - gold (Sun Altar)
   - amber (Amber Heart)
   - zenith-pink (Zenith Bloom)

   Code: a per-save list from `lumenSolved2` adds sprites to Foto.
2. **Relay beams on the skybox** (Coder): each solved level adds a thin vertical beam far off in its direction, visible
   from later levels. The `theme` could take a `relayBeams` list.
3. **Next-level vista** (Art + Coder):
   - Each maze places the next level's landmark on its horizon: the Isles silhouette from Hourpipe's cliff, the Elder wall
     from the Vale.
   - Cheapest version: one billboard or low-poly landmark per level, placed beyond `bounds` in the exit direction.
4. **Exit lures** (Coder): `outro` card text plus a short camera tilt toward the exit vista on `levelDone`. For example,
   on Temple's outro the camera follows the gnomon shadow to the cliff stair.
5. **Sun-Road waystones** (Art): a shared carved sun-and-flower disc at every maze entrance, dressed per biome (moss,
   quartz, sandstone, amber, ice), so the player recognizes "the Road" everywhere.
6. **Shared lamp silhouette** (Art): one lamp design (the existing `Lamp_Shrine`) with a per-biome trim: vines, a cap,
   quartz, a sandstone collar, amber, frost.
7. **Start times that carry over** (Coder, data only):
   - Gloamcap startF 0.60 (already in the draft).
   - Prism stays 0.12, which reads as the dawn after Gloamcap's night.
   - Rimeglass 0.10, after the Zenith morning.

   No timing changes are needed for existing levels.
8. **Sound** (Sound): a relay "beam-up" stinger on every level completion, pitched one step higher per shrine, so the
   climb is heard too.
