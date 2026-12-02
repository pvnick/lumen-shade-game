# Patches (verified `git apply --check` against v7-terrain 0a1ab7b, 2026-12-02 06:3x ET)
- `v7t-grade-blackfloor.patch` — applies cleanly to v7-terrain 0a1ab7b (1-line GradeShader hunk in game/main.js). The only live patch.
- `obsolete/` (do NOT apply; kept for history):
  - `L1-grounded.patch` — against release-v7 bf20d31; Coder integrated this at 2436086.
  - `v7t-bank-ease.patch` — Coder applied the bank eases and maxSlopeDeg=20 in 767692f.
  - `L1-hud.patch` — against release-v7; Coder's polish-1b (fe69675) fixed the mobile HUD/toast overlaps, so a v7t-hud.patch is not needed now.
