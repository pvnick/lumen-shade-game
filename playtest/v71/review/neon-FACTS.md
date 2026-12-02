# Lumen v7.1 · 0227eed playtest facts (for a short report draft)
Write a concise playtest report draft (markdown): top fun fixes ranked & tagged [Level Designer]/[Art]/[Sound]/[Coder], then bugs (severity, level, repro, expected vs actual).
- Stamp v7.1 · 0227eed on title/levels/HUD; 0 AudioContexts before Play, 1 after.
- All L1–L8 solver replays PASS desktop+mobile quality; touch-only L2–L8 PASS on 4 devices; touch L1 PASS on 4 devices (after harness running-jump fix).
- Camera: at L1 spawn camera pulled to 1.64 m (wanted 7) because the Dawn Shrine is 1.2 m behind Foto; same at Crestwatch Lamp (1.94 m). Foto fills the screen, blown out at shrine. v7.0.2 had 7.41 m.
- Brook (z36–38) and Sluice ditch are walkable dips; no jump needed although tutorial says "Clear the brook". Logs (h0.8) do require a jump and can't be walked around. Knoll walkable.
- Terrain: Foto always exactly on terrain (dy 0) across 19 sweep lines; spine steps 0.2/0.4/0.2 climb fine; escarpments block; no float/sink.
- Latch/bell work, persist through death. Bell plays generic lever.mp3; no gate-open sound (open.mp3 exists but unused).
- Waits at lamps fast-forward (~12x): 25.6 game s costs 2.2 real s. Non-lamp waits (drift sun patch 8 s, lee 4 s) are real time; touch prompt says "Hold Rest in this light" but Rest does nothing there.
- Finale basin passable only f≈0.47–0.59 and 0.76–0.94 from Crestwatch; West lane x=-8/-10 dies at every f (freebie gone).
- Ridge prompt says wait until East Ridge mark (f0.52) but window opens f0.47.
- Evil sun is violet (0xb828ff) and floor turns magenta grid in basin; prompt calls it "red sun".
- Respawn hint now says "(levers and the sun stay as they were)" in L1 (L1 now has latch+bell).
- Desktop: tutorial prompt sits on top of goal pill (1280 and 1440 wide). Phone landscape: prompt covers the Luminescence meter. iPhone 14 landscape: Rest button touches bottom distance pill in L2/L3/L8.
- Death panel 0.6 s, auto-rekindle 3.517 s, Space/Enter/tap work. Portrait toast 216 px / goal 252 px.
- Audio: peak -6.7 dBFS, 0 clips; jump/land fire; no double triggers.
