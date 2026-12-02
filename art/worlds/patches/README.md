# Patches
- `l1-orbit-7714cb6/` (current): L1 props/suns stack, 0001-0004. Each patch passes `git apply --check` on `l1-orbit` 7714cb6 and the four apply in order. See its README.
- `obsolete/` (do NOT apply): `L1-grounded.patch`, `v7t-bank-ease.patch`, `L1-hud.patch`, `v7t-grade-blackfloor.patch`, and `v7t-hud.patch`. The last one has been in main since Coder's ac7c52b; on 7714cb6 it reverse-applies cleanly.
