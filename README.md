# Lumen

**Lumen** is a dreamy 3D browser adventure and optical puzzle game built with **TypeScript** and **Babylon.js 9.x**. Guide **Foto**, a small spirit of light, across **First Light** — a sunlit dawn valley beneath **two visibly orbiting suns** — solving three escalating optical trials to reach and kindle the **First Bloom**.

---

## Core Light & Shade Mechanics

- **Regular Sun vs. Anti-Sun**: Two suns visibly orbit in the sky ahead of Foto, blending smoothly across three orbital patterns as you progress through the valley: **Binary** (mutual circular orbit) → **Figure-8** (2:1 weave) → **Eclipse** (close-conjunction surges).
  - The golden **Regular Sun** restores Foto's luminescence and casts crisp real shadows from trees, pink-flowering bushes, rocks, cottages, walls, shutters, and high drifting clouds.
  - The violet **Anti-Sun** sweeps a creeping twilight wavefront across the valley floor. Open ground becomes manageable **Anti-Sun Shade**, while **any object or cloud shadow ignites into Searing Shade Burn (3× faster damage)**.
- **Creeping Object Shade**: Lingering slowly near object shadows causes them to extend dark tendrils toward Foto and actively siphon luminescence. Moving quickly, using **Luminous Dash** (`C` / `Right-Click`), collecting a Sun-Mote, or stepping into a Golden Lamp breaks creeping shade cleanly.
- **Golden Lamps (Only Safe Sanctuaries)**: Lamps rapidly refill Foto's luminescence, repel both creeping shade and Searing Burn at their ward ring, and serve as automatic rekindle checkpoints. At any lamp, tap `E` to wait or **hold `E`** to fast-forward the sun orbit.
- **Golden Sun-Motes**: Floating collectibles scattered along paths and jumps that restore **+18% luminescence**, break creeping shade, and grant a **1.4 s shield against Searing Burn**.
- **Safe Reading Pause**: Whenever tutorial guidance is on screen and Foto stands still, time, sun orbits, and shade hazards pause automatically so you can read safely. Move or press `Esc` to resume, and press `H` anytime to re-open the current tip.

---

## Three Systematic Optical Trials

Level 1 (**First Light**) features three structured trials built on a unified visual language:

- **Glowing Ground Conduits** trace every circuit from lever, mirror, or bell to its target (idle slate-blue → flowing golden or violet light when powered).
- **Trial Archways & Crystal Lock Orbs** mark each gate (`I`, `II`, `III`) with Sun (`☀`) and Eclipse (`☾`) orbs that ignite as objectives lock in.
- **Rotatable Prism Mirrors** project live volumetric beams — **Golden Sunbeams** (which also recharge Foto when you stand in them) or **Violet Eclipse Beams** — into shaded **Receptor Crystals**.
- **Sliding Shadow-Shutters** act as live physical colliders, sun occluders, and beam blockers controlled by nearby levers.

### Trial Progression

1. **Trial I — The Sun-Prism** (*Gate I · 1 Sun Orb*): Trace the glowing conduit from the Pasture Gate to the hooded Solar Receptor, then rotate the **Sun-Prism Mirror** (`F`) to aim its Golden Sunbeam straight into the receptor.
2. **Trial II — Shadow & Chime** (*Gate II · 2 Orbs*): Pull the **Shutter Lever** (`F`) to slide the East Shadow-Shutter clear of the lane and align the **East Sun-Prism Mirror** (`F`) onto its Solar Receptor; leap Sluice Ditch (`Space` / `C`) and ring the **Sluice Bell** (`F`) to lock the second orb.
3. **Trial III — Twin-Sun Conjunction** (*Gate III · 1 Sun Orb + 1 Eclipse Orb*): Harness **both** suns. Aim the **West Sun-Prism Mirror** (`F`) in golden sunlight, lower the **Basin Shadow-Shutter** (`F` beside Waystone Lamp), aim the **East Eclipse Prism** (`F`), and wait safely at a Lamp (`E`) until the **Anti-Sun** fires its **Violet Eclipse Beam** — unlocking the climb up Bloom Knoll to the **First Bloom**.

---

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Arrow keys | Move |
| `Mouse` | Look (click canvas to lock pointer) |
| `Space` | Jump (hold for higher jump; tap again mid-air to double-jump) |
| `Shift` | Sprint |
| `C` / `Right-Click` | Luminous Dash (breaks creeping shade) |
| `F` | Interact (rotate Prism Mirrors, pull Shutter levers, ring bells) |
| `E` | At a Golden Lamp: tap to wait, hold to fast-forward the sun orbit |
| `H` | Re-read current tutorial tip |
| `L` | Level select / restart menu |
| `Q` | Cycle graphics quality |
| `M` / `-` / `=` | Toggle music / decrease or increase music volume |
| `Esc` | Dismiss tutorial tip / close menu |

Touch controls (virtual stick, drag-to-look, and on-screen Jump, Sprint, Rest, Use, Menu, Gfx, and Restart buttons) are also included for mobile devices.

---

## Development, Build & Testing

Requires **Node.js 18+**.

```bash
npm install
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run serve` | Start the live-reload dev server at `http://localhost:8765/` (watches `src/` and `game/`, rebuilds automatically) |
| `npm run build` | Bundle TypeScript (`src/main.ts` + helpers) into `game/` with `esbuild` |
| `npm run build:release` | Production minified bundle (`node scripts/build.mjs --minify`) |
| `npm run watch` | Rebuild automatically on source changes without starting the HTTP server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run test:l1` | Run the Level 1 automated regression test suite (`scripts/test-l1-regression.mjs`) |
| `npm run playtest` | Run the automated browser playtest (`scripts/playtest.mjs`) |

---

## Project Layout

```text
.
├── src/
│   ├── main.ts            # Game loop, camera, HUD, controls, light/burn & Sun-Mote rules
│   ├── core/              # Orbit math (orbits.ts), input, math, solver, warnings
│   ├── engine/            # Babylon.js setup, Foto rig, physics, lighting, sky, shade creep (tendrils.ts)
│   ├── v7/                # Optical puzzle engine (puzzles.ts), terrain, movers, triggers, FX
│   ├── worlds/            # Level 1 definition (levels-v7.ts), L1 world geometry, flora & props
│   ├── audio/             # Dynamic music & synthesized/sampled SFX hooks
│   ├── assets/            # Embedded painterly textures
│   ├── ui/                # Touch UI controller
│   └── types/             # Shared TypeScript interfaces
├── game/                  # Playable web root (index.html, stylesheets, built JS bundles, GLB/audio assets)
└── scripts/               # esbuild bundler, live-reload dev server, regression & playtest runners
```
