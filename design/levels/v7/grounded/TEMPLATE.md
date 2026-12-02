# Lumen v7 Grounded Level Spec Template
1. **Header:** `id`, `name`, `goalName`, 1-line spoiler-free `intro`, `origin [OX, OZ]`, `day`/`night`, `startF`, `drainMul`, `rules`.
2. **Narrative (≤ 400 words):** 3-act show-don't-tell summary + beat table (`eventId`, act, trigger `f`/pos/lamp, sky/light/audio/HUD delta, ART cue, SOUND cue).
3. **Terrain:** `{ origin:[x0,z0], size:[w,d], res:2, heights, surface }` with deterministic generator; all walkable slopes ≤ 20° (state rise/run), 0.5 m edge lips, 0 soft-locks.
4. **Areas & Spline:** Table of named footprints (polygon, height `y`, biome, act, taught/tested mechanic) + ordered path spline `(x,z,y)` marking every wait point.
5. **Lamps & Travel Budget:** Start lamp (`offset` ≤ 1.5 m, full sun at `t0`) + intermediate lamps + goal shrine; verify active walk travel ≤ 35 s (`5.6 m/s`) between consecutive lamps.
6. **Mechanics:** Exact local coords for `acts` (`sw`), gameplay `walls` (`occlude:true`), non-occluding jumps (`> 0.5 m` STEP or `2.0–2.4 m` gap), `zones` (`wall`/`shade`), `movers` (clouds/gates, `2.5–3 s` telegraph), and `suns`.
7. **Puzzles (2–3 combos):** Name each puzzle, list combined mechanics, prove rushing fails (`light -> 0`) and careful play passes (`minLight ≥ 31`) on High, Mobile, and Low.
8. **Dressing & Low Parity:** Kit assets only, ground-snapped, `cast:false, occlude:false` on decorative props; identical `w.occ` and 6-point light samples across all presets.
9. **Engine Delta & Nav:** List any new hooks (`def.events`, audio hooks, solver edge kinds), `rooms`, `marks`, `jumpEdges`, and `gateEdges`.
10. **Verification Checklist:** Solver pass (`minLight ≥ 31`), naive/rush fail, start-lamp non-draining at `t0`, goal sightline check, 0 soft-locks.
11. **Three-body orbit (standing rule):** Every level has a unique orbit pattern for the good sun, the counter-sun (the dark-violet sun), and Foto's world. That pattern drives which light and shade open and close in the level's puzzles. Encode it as data on `def.suns` (existing `motion`, `window`, and `rooms[].counterSunMode` hooks; any new API stays minimal). Do not reuse another level's path, period, or phase. Never name a philosophy. L1's pattern is in `ORBIT-L1.md`.
