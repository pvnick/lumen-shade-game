# Patches
- `l1-shade-fingers-0b67aaa/` (current for preview `l1-shade-fingers`): L1 lighter grey-green shade recolour (0001) + oak undersides and soft Cloud_Puff (0002). Applies on `origin/l1-shade-fingers` `0b67aaa` (stamp of `f7b6a71`); also `git apply --check` clean on `3ed5c02`. See its README.
- `l1-orbit-7714cb6/` (current for the earlier L1 props/suns stack): L1 props/suns stack, 0001-0008. Each patch passes `git apply --check` on `l1-orbit` 7714cb6 and the eight apply in order. See its README.
- `obsolete/` (do NOT apply): `L1-grounded.patch`, `v7t-bank-ease.patch`, `L1-hud.patch`, `v7t-grade-blackfloor.patch`, and `v7t-hud.patch`. The last one has been in main since Coder's ac7c52b; on 7714cb6 it reverse-applies cleanly.
