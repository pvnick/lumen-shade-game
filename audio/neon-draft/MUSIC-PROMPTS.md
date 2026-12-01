# Lumen — Batch 2 Day-Music Prompts (`eleven_music_v2_5`)

*Draft prepared in `/workspace/lumen-audio/neon-draft/MUSIC-PROMPTS.md` (does not overwrite `PLAN.md`, `MANIFEST.md`, or `manifest.json`).*  
*Target model: ElevenLabs Music (`eleven_music_v2_5`). One-line parameter note for all six tracks: `lyrics_type=instrumental`.*

These six day-music loops replace the shared global `day.mp3` on a per-world basis (`night.mp3`, `shade.mp3`, and the 55 Hz shade synth drone remain global). Every track shares the music bus with its world's Batch 1A ambience bed, so all prompts emphasize midrange acoustic warmth, clean low end, sparse phrasing, and gentle 75-second arcs that return cleanly to their opening texture and dynamic level for seamless looping.

---

## 1. `vale` — The Sunlit Vale

- **World id:** `vale`
- **Mode / motif reminder:** Warm major with a spare Lydian lift; rising four-note "sun" figure (step, fifth, settle) on nylon harp/soft guitar, felt-piano harmonics, muted viola/cello, and rare kalimba flecks.
- **Final prompt:**
```text
Purely instrumental pastoral acoustic ambient and intimate chamber minimalism with warm, dreamy, luminous mood and gentle understated energy. Written in a warm major mode with a spare, bright Lydian raised-fourth lift over open fifths and ninths, centered on a tender rising four-note melodic motif (an upward step, a gentle fifth leap, and a soft settling tone) played by nylon-string harp, soft fingerpicked acoustic guitar, felt-piano harmonics, muted viola and cello sustains, and rare delicate kalimba flecks. Flowing at an unhurried 76 BPM with soft organic phrasing, generous open space between notes, midrange-focused warm close acoustics, a light clean low end, and gentle stereo air. Over about 75 seconds, it enters softly already in delicate harp and felt-piano motion, gradually blooms through the middle with warm muted string sustains and occasional kalimba tones, then thins smoothly back to the opening harp figure at the same soft dynamic level on an open harmonic cushion so the end meets the start seamlessly.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Warm midrange nylon harp, felt piano, and muted strings sit comfortably beneath the `400 Hz–5 kHz` meadow breeze and leaf rustle while keeping the low end clear of subtle valley wind and the global 55 Hz shade drone.

---

## 2. `first-light` — First Light

- **World id:** `first-light`
- **Mode / motif reminder:** Vale idea as a lullaby in pure major pentatonic—two or three notes with generous silence, at most two voices (felt piano + soft harp/celesta) for teaching-safe headroom.
- **Final prompt:**
```text
Purely instrumental minimalist acoustic lullaby and ultra-sparse meditative ambient chamber music with a hushed, serene, fragile, luminous mood and very low, calm energy. Set in pure major pentatonic harmony with an intimate two- and three-note rising lullaby motif separated by generous silences, performed by at most two delicate instruments at once—close-miked felt piano with soft damper resonance paired with gentle plucked harp harmonics and occasional soft celesta tones. Moving in a very slow, floating 62 BPM unpulsed flow with transparent midrange-focused production, minimal low end, clean wide headroom, and soft natural acoustic decay. Over about 75 seconds, it begins quietly on solitary felt-piano notes and open space, softly weaves in delicate harp harmonics and sparse celesta answers in the middle without raising intensity, then settles gently back to the opening sparse felt-piano hush and unresolved pentatonic openness for an effortless seamless loop.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Restricting the arrangement to at most two soft midrange instruments separated by wide silences preserves ample headroom for the sparse `600 Hz–7 kHz` dawn clearing breeze and keeps tutorial SFX and danger cues instantly clear.

---

## 3. `elder-canopy` — The Elder Canopy

- **World id:** `elder-canopy`
- **Mode / motif reminder:** Swaying Dorian / minor in a slow 6/8, heavier and older than the Vale; controlled low trunk drones (clear below ~100 Hz), woody pulses, and glassy high harmonics.
- **Final prompt:**
```text
Purely instrumental solemn woody chamber ambient and organic acoustic minimalism with an ancient, grounded, tranquil, quietly wondrous mood and gentle, weighty poise. Composed in a swaying Dorian minor mode anchored on open fifths with warm major-sixth inflections, pairing steady low-mid bowed cello drones (kept clean and controlled above 100 Hz) and sparse resonant wooden marimba and muted bass-kalimba pulses against delicate high bowed-violin harmonics and glassy glass-harp overtones. Moving in a slow, gently swaying 6/8 pendulum meter around 56 dotted-quarter BPM with warm woody midrange focus, a tightly controlled lean bottom end clear of sub-bass weight, wide organic acoustics, and luminous upper-register separation. Over about 75 seconds, it enters softly on a calm low-mid cello fifth and slow swaying wooden pulse, gradually layers glowing high string and glass-harp harmonics through the middle arc, then recedes smoothly back to the opening steady cello drone and gentle 6/8 sway at matching soft volume so the ending joins the beginning cleanly.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Anchoring the woody cello drones and sparse marimba pulses cleanly above 100 Hz keeps the sub-bass floor open for the global 55 Hz shade drone and prevents low-mid buildup against the `150–600 Hz` canopy wind resonance, while high harmonics gleam softly above the `2–6 kHz` foliage rustle.

---

## 4. `prism-hollow` — Prism Hollow

- **World id:** `prism-hollow`
- **Mode / motif reminder:** Refractive Aeolian / minor; crystal bells, controlled dry cave air, and subtle microtonal pitch drifts.
- **Final prompt:**
```text
Purely instrumental crystalline ambient minimalism and intimate acoustic chamber music with a cool, hushed, mystical, jewel-like mood and delicate, poised energy. Built in a refractive Aeolian minor mode with suspended seconds and shimmering upper partials, featuring sparse fragile arpeggios and sustained tones with subtle, gentle microtonal pitch drifts played on softly struck crystal bells, resonant quartz glass bowls, muted celesta, damped vibraphone harmonics, dry plucked harp harmonics, and delicate bowed glass. Unfolding at a slow, floating 68 BPM with light asymmetrical phrasing and wide quiet gaps between notes, produced with tight, controlled dry room acoustics, short refined reflections, transparent midrange clarity, and minimal low end. Over about 75 seconds, it opens softly on dry plucked harp harmonics and a quiet bowed-glass tone, gradually blossoms in the middle with shimmering crystal-bell intervals, celesta figures, and subtly drifting harmonic overtones, then tapers smoothly back to the sparse opening harmonics on a suspended minor cushion for a clean seamless loop.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Tight dry acoustics and sparse bell/harp transients leave the `200–500 Hz` hollow mineral room tone unclouded and preserve open upper-register space for the `3–8 kHz` subterranean quartz shimmer and directional crystal-turn and beam-hit cues.

---

## 5. `sundial-temple` — Temple of the Sundial

- **World id:** `sundial-temple`
- **Mode / motif reminder:** Solar Mixolydian with a calm descending fifth; ceremonial soft instrumental pads (muted horn, cello, harmonium) over a slow measured pulse.
- **Final prompt:**
```text
Purely instrumental ceremonial acoustic ambient and serene neoclassical minimalism with a golden, timeless, stately, contemplative mood and calm, understated energy. Written in a warm solar Mixolydian mode centered on a recurring calm descending-fifth melodic figure, blending soft sustained instrumental pads of muted French horn harmonics, warm low-mid bowed cello, and gentle reed harmonium with dry plucked harp fifths and a very sparse, soft measured pulse on muted woodblock and warm marimba. Paced at a slow, patient 64 BPM steady pulse with generous space between soft wooden ticks, featuring dry warm midrange-focused production, clean restrained low end, open uncluttered stereo depth, and smooth organic sustain. Over about 75 seconds, it begins gently on a soft harmonium and muted-cello fifth with a quiet measured pulse, gradually warms through the middle with sustained muted-horn harmonics and clear descending-fifth harp phrases, then eases back into the opening soft pad and sparse measured pulse at matching dynamics so the end loops seamlessly into the start.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Smooth lower-midrange harmonium, cello, and muted-horn sustain paired with sparse wooden ticks leaves the `250 Hz–3 kHz` dry sandstone courtyard breeze and distant cloth flutter uncluttered so sundial `tick` and `open` timing cues remain sharp.

---

## 6. `drifting-isles` — The Drifting Isles

- **World id:** `drifting-isles`
- **Mode / motif reminder:** Unresolved Lydian / suspended ninths with the least bass of all six worlds; high airy pads and thin luminous shimmer.
- **Final prompt:**
```text
Purely instrumental ethereal ambient minimalism and floating airy chamber music with a weightless, luminous, dreamy, expansive mood and delicate, buoyant energy. Composed in an unresolved Lydian mode with hovering major-seventh and suspended-ninth harmonies and a drifting high three-note rising figure, orchestrated with airy high divisi violin harmonics, shimmering celesta and soft glockenspiel overtones, thin luminous bowed-glass pads, and sparse light harp arpeggio wisps. Drifting at an unhurried, weightless 66 BPM with seamless overlapping swells and spacious open phrasing, produced with the lightest, leanest bass profile—almost all tone living in the upper midrange and airy highs—inside a wide, silky, translucent stereo field. Over about 75 seconds, it enters delicately on a hovering high string-harmonic pad and soft celesta tone, gently expands mid-track with thin glass shimmer and ascending harp wisps over suspended ninths, then dissolves smoothly back into the same airy high harmonic swell at matching soft volume so the ending flows effortlessly into the beginning.
```
- **Suggested `duration_seconds`:** `75`
- **Parameter note:** `lyrics_type=instrumental`
- **Batch 1A ambience pairing:** Carrying the leanest low-end footprint of all six tracks, its translucent upper-mid and high harmonic swells glide naturally alongside the `800 Hz–8 kHz` high-altitude laminar breeze and soft cloud-hush without congesting the open sky soundstage.
