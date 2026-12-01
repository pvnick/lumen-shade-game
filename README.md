# Lumen: a shade game

A 3D browser game built with three.js. Foto, a small glowing creature, has to cross a village and a forest of giant trees while staying in the sunlight. Deep shade drains his luminescence, and the sun moves across the sky so the shade shifts. Lamps give perpetual light to wait out the night.

Live: https://lumen-shade-game.pvnick.workers.dev

- `game/`: the game (`index.html`, `main.js`, `audio.js`, `foto.js`, vendored three.js r170, music, Foto model)
- `foto-model/`: Blender 4.2 headless scripts that model, texture, rig and animate Foto and export `foto.glb`
- `deploy/`: build script for the Cloudflare Workers deploy
- `tests/`: headless Chrome test and screenshot scripts

Run locally: `cd game && python3 -m http.server` and open http://localhost:8000.
