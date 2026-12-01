# art/v7 — Lumen v7 art kit

Work list: `design/levels/worklists/v7-art.md` (design/levels @ a12898b). Integration notes for Lumen Coder, prop table,
open questions: `docs/V7_ART_INTEGRATION.md`. Licenses: `LICENSES.md`. Contact sheet: `preview/v7_contact_sheet.jpg`.

- Rebuild models: `blender -b -P blender/build_v7.py` → `blender/out/lumen-v7.glb`, then `node tools/post_v7.mjs` → `web/lumen-v7.glb`.
- Preview: from the worktree root `python3 -m http.server 8799`, open `/art/v7/preview/index.html?scene=walls`
  (scenes: walls, orrery, gaze, front, tide, twin, louvre, eclipse&t=, evil, lamp, props, one&name=, swell, petal, edge&swell=).
- Tests (pass 2): `tools/edgetest.py` (visible wall vs drain, top-down), `preview/gazetest.html` + `tools/gazetest.mjs` (gaze art vs
  the engine's evalZoneHit; needs a copy of origin/v7-engine `game/zones.js` at `preview/shots/tmp/eng/zones.js`), `tools/probe.py`.
- Screenshots: `node tools/shoot_v7.mjs '<[[query, out.png], ...]>' meta.json`; greyscale test `python3 tools/greytest.py`.
- Asset Worker payload: `python3 deploy/build-asset-v7-worker.py` (not deployed; needs Paul's go-ahead).
