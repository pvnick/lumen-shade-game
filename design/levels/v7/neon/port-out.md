**Task A**

Ranked parameter changes to the Rime Lantern front (current: `dir=+1, base=-2, amp=5, period=22, eclipsePush=6`):

1. **OPT1 / 1C:** Set `base=0, amp=8, period=28` (keep `dir=+1, eclipsePush=6`). Peak speed is 3.59 m/s (under the 3.81 m/s cap); careful runs always pass in 30.0–33.0 s with 35–57% min light (eclipse 25–28 s / 35–57% light; post-eclipse 31 s / 40% light); rush fails at 82% of arrival times (sprint 36%, naive 64–82%), and mobile rush, sprint, and naive all fail in the full-plan check.
2. **2C:** Set `dir=-1, base=-1, amp=8, period=26` (keep `eclipsePush=6`). Careful runs always pass in 31.0–33.0 s with 39–51% min light (eclipse 16.1–18.0 s / 51–59% light); rush fails at 58% of arrival times (sprint 33–42%, naive 67%).
3. **OPT2:** Set `dir=-1, base=-1, amp=9, period=30` (keep `eclipsePush=6`). Careful runs always pass in 31.1–31.3 s with 45–54% min light (eclipse 24.1–24.3 s / 45–54% light); rush fails at 36% on high/low and 45% on mobile (sprint 45%, naive 64%).

I would pick **OPT1 / 1C** because it delivers by far the strongest catch across all arrival times (82% rush fail rate on every preset, plus full-plan mobile rush, sprint, and naive failures) while changing only three front numbers without reversing direction. It keeps every careful run safe and under the 35 s cap (30–33 s max, 35–57% min light, 3.59 m/s peak speed) and preserves the eclipse window as the tightest climax.

---

### 8.5 Levels 2-8 on the real v7 engine

The game's solver tested Levels 2–8 on a local lab v7 engine (drainMul 1.5) across high, mobile, and low presets. All audits found zero soft-locks, with the longest lamp-to-lamp stretch at 11–20 s.

Careful plans cleared every level: L2 87 s (44% min light), L3 62 s (36%; 31% mobile/low), L4 72 s (39%), L5 96 s (49%), L6 92 s (40%), L7 73 s (36%), and L8 81 s (35% high; 33% mobile/low). Rushing fails everywhere. Sprint-rushing and naive walking fail everywhere except L2, surviving the morning shade bands.

One key caveat explains that softer catch. The engine lacks the 50/s "umbral wall" drain, so moving walls, tides, and fronts use ordinary shade (21–24/s). The eclipse is stubbed as a dimming veil with no warning cue. Brazier fronts use one band per brazier (exact if lit in order). Light-bridges toggle in level code. The Counter-Sun's gaze is a low western evil sun (rate 45) sweeping with a gap, with rime walls and ice pillars as cover. Art rules hold: a petal's 3 m safe radius beats the tide, and lamp rings cut overlapping wall bands.
