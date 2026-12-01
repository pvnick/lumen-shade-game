# Sound work list: Lumen Sound and Music (design/levels, approved story: the Counter-Sun)

Source: `design/levels/maze-proposals-v1.md` (section 7). Existing synthesized cues in `game/sfx.js` stay in use: `use`,
`chime`, `open`, `warn`, `tick`, `creep`, `rekindle`, `land`, `die`. The existing shade music layer (`audio.js`:
low-pass, ducking, drone) becomes **the hungry dark's voice**.

## Binding fairness rules (these apply to every item below)
1. **Warn before danger.** Every hazard has a readable warning first:
   - shade-creep 2.5 s ahead
   - bridge and gate flicker about 2.3–3 s ahead
   - sundial event countdowns, with E-waiting stopping by itself
   - pre-glow before a light source turns on

   Nothing hurts Foto without one of these.
2. **Fast, fair failure.** Respawn at the last lamp in about 1.1 s, with switches and the clock kept. Every maze has a lamp
   at its start and one at its midpoint.
3. **Teach alone before combining.** Hourpipe and Gloamcap each add one new light source and nothing else. Rimeglass only
   combines mechanics that Prism Hollow and Drifting Isles already taught.
4. **One clear catch per puzzle:**
   - Hourpipe: *march with the light.*
   - Gloamcap: *even at night, the light is still the sun's.*
   - Rimeglass: *aim the sun-eye now; when it wakes you'll be on the other side.*
5. **False light is always readable as false**, before it can matter.
   - Violet-black is never safe. Warm gold or white is always safe.
   - Shadow-lamps, mock-petals, counter-pipes and black twins are decor only. No E prompt, no checkpoint, no light, and
     never on the critical path under time pressure.
   - The predator look (stalking creep, feeding threads, breathing, eyes) only **confirms** what the light meter already
     says. It never changes where shade is or how fast it drains.

*Story frame (approved by Paul at 11:57 PM ET): the Counter-Sun. Darkness used to be only the absence of light. Now a
black Counter-Sun stands opposite the sun, claiming to be its equal, and under it the dark has become a hungry predator
that feeds on life. That feeding is the drain. Foto relights the sun-hearts of the Sun-Road, the Counter-Sun shrinks with
each one, and the dark falls back into plain, harmless absence. The full doc is `design/levels/maze-proposals-v1.md`,
section 7.*


**The sound fairness rule:** every danger cue must be **honest**. It fires only when the real danger is real, scales with
the real drain or timer, and stops when the danger stops. No fake-outs, no jump-scares, no cue that suggests safety where
there isn't any.

## Story cues (all levels)

| # | Cue | Trigger | Mood | Length | Fairness role |
|---|---|---|---|---|---|
| S1 | **Breathing** | Loops while Foto's meter is falling (shade or night). Rate and volume follow the actual drain: faster in deeper shade and at night (rate = drain/s mapped to about 0.2–0.6 breaths/s). It stops the instant Foto is in sun or inside a ward ring | A slow, low, wet inhale/exhale inside the drone. Patient, predatory, close | Loop (a 2–4 s breath cycle) | An honest, continuous meter readout by ear. It never plays while Foto is safe |
| S2 | **Feeding gnaw** | Meter below about 30% and still falling | A faint chewing or tearing grain on top of the existing ducking | Loop, about 1 s grains | Last-chance warning. It matches the visual feeding threads |
| S3 | **Ward recoil** | Foto crosses into a lamp's warm ring while the dark was feeding (meter was falling) | A hiss and retreat, like a beast flinching from fire | About 0.6–0.8 s | Confirms "you're safe now" |
| S4 | **Mimicry echo** | Mixed into the shade drone in deep shade: a *reversed*, detuned copy of Foto's own glow chime (`chime` / `rekindle`) | Uncanny: the dark imitating him | Sparse (one every 6–10 s), 1–1.5 s | Flavour only. It plays only where the meter is already falling, so it never contradicts the meter |
| S5 | **Relit-heart chord** | On `levelDone` (goal reached) | A clean major chord that **resolves** the drone. One step higher per shrine along the Road, so the climb is heard | 3–4 s | Payoff. From then on, S1, S2 and S4 are silent in that level, because the dark there is only absence again |
| S6 | **Counter-Sun presence** (optional) | Faint sub-bass on maze entry, quieter with each relit heart | Wrongness in the sky | Loop, very low | Ambient only |

## Maze cues

| # | Cue | Trigger | Mood | Length | Fairness role |
|---|---|---|---|---|---|
| H-1 | **Pipe pour** | A sun-pipe starts pouring (event `Sun-pipe N pours`, `go: true`) | A warm swell, sunlight arriving | About 0.6 s | Says "next pool is safe now". Preceded by the 3 s visual pre-glow plus the existing `tick` countdown |
| H-2 | **Pipe dry** | A pool stops pouring (event `runs dry`) | A falling glass tone; a hush as the dark rushes in | About 0.8 s | It follows the existing `warn` cue, which fires 2.5 s earlier when Foto is in that pool |
| G-1 | **Bloom open** | Moonpetals open at f 0.93 | A soft glass-bell chord, silver | About 1.2 s | Stops E-waiting (the event has `go: true`) |
| G-2 | **Bloom close** | Moonpetals close at dawn (f 0.03) | A reverse swell | About 1 s | It follows the existing `warn`, which fires 3 s before |
| G-3 | Night ambience | Night in Gloamcap | Crickets and a low hum; the breathing (S1) prowls under it | Loop | Ambient |
| R-1 | **Bridge crystallize** | A light-bridge forms (`open` today) | An icy rising shimmer | About 0.8 s | "Safe to cross" |
| R-2 | **Bridge thaw** | A light-bridge fades (with the 2.3 s `warn` before) | A falling crackle | About 0.8 s | Comes after the warning, never instead of it |
| R-3 | Beam hum | While the sun-eye beam is live | A thin sustained tone | Loop | Tells the player by ear that the beam is on |
| R-4 | Shelf wind | Ambient on the shelves | Cold, open | Loop | Ambient |

**Delivery:** WAV/OGG plus loop points, or `sfx.js` synth recipes, to match the existing pipeline. Name files after the
cue IDs above.

---

## Readability cues (v6.1 playtest). These take priority over the predator cues above

Rule: **predator cues (S1–S4) duck under these. They never mask them.** A readability cue is always audible over the
breathing and gnaw. Every cue is honest: it plays only when its event is real and is driven by the game timer, never
faked.

| # | Cue | Trigger | Mood | Length | Fairness role |
|---|---|---|---|---|---|
| P1 | **Bridge hum** | Loops while a light-bridge is solid, positional at the bridge (and its anchor). Volume grows near it | A warm crystal hum (Isles); an icy shimmer hum (Rimeglass) | Loop | Says "this bridge is live" by ear. Silence on a bridge deck means do not step |
| P2 | **Fade chime** | Exactly **3 s** before a light-bridge fades (from the same scan as the visual flicker and the HUD warning) | A falling three-note glass chime, distinct from every other chime | About 1 s, then the hum thins over the 3 s | The bridge's honest countdown. It always fires before R-2 thaw or a fade, never instead of the visual warning |
| P3 | **Rising goal chime** | As the goal opens (heart or bloom burst), before S5 | An ascending arpeggio that resolves into the relit-heart chord S5 | About 1.5 s | The payoff. It lands with the art burst (R5) |
| P4 | **Beam ignite** | The sun-eye beam lights (Prism, Rimeglass) | A harmonic chime (a "delight" beat, report item 8) | About 0.8 s | Says "the beam is live". Pairs with R-3 beam hum |
| P5 | **Fall sting** | Foto falls to the Canopy floor (before the 1.5 s fade and rekindle) | A low-pass "engulfed" sting | About 1 s | Fast, fair failure |
| P6 | **Low-light heartbeat and relief** | The heartbeat speeds up below 30% (it may merge with S2); a relief chime plays on reaching light | Tense, then release | Loop / about 0.6 s | An honest meter readout, alongside S1–S3 |
