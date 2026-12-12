# Lumen Playtest Hooks (`?fast`, `?norender`)

Test-only URL flags for deterministic simulation stepping and zero-render headless testing. Both flags are **OFF by default** and have zero behavior or performance impact for normal players.

## Flags

### `?fast`
Disables the automatic `requestAnimationFrame` simulation loop and exposes:

```js
window.__game.step(dt = 1 / 60, n = 1)
```

- Advances the simulation `n` fixed steps of `dt` seconds synchronously without waiting for rendering.
- Returns `{ steps, dt, clockT, f, state }`.
- Absent (`undefined`) unless `?fast` is in the URL query string.

### `?norender`
Runs physics and game logic without issuing any WebGL draw calls (`composer.render` / `renderer.render` are skipped) and exposes:

```js
window.__game.renderOnce()
```

- Renders exactly one frame (useful for taking on-demand screenshots in headless runs).
- Returns `{ calls, tris }`.
- Absent (`undefined`) unless `?norender` is in the URL query string.

### Orbit sky (v7.2)
- `__game.v7.orbitAt(t?)` → `{ f, isDay, good, goodAzEl, evil, evilAzEl, evilI, sepDeg, eclipse }`: both suns at level clock `t` (default: now). Azimuths use the engine/LD convention (0 E, 90 N, 180 W). See docs/ORBITS.md.
- `__game.v7.orbit` → `{ def, anti }`. `anti` is `{ k, shown, mode, active }` on levels whose counter-sun look is `inverse`, else null.
- With `?norender`, `__game.renderOnce({ look: [x, y, z], lift })` aims the camera along a world direction, raised `lift` m, for one frame. Use it for sky screenshots.

## Combined Usage

Combine both flags for fast, deterministic headless playtests with zero GPU cost until a screenshot is needed:

```
http://127.0.0.1:8765/?fast&norender&autoplay&level=v7-first-light
```

```js
__game.hideCard();
__game.keys.KeyW = true;
__game.step(1 / 60, 60);      // 1.0 s of deterministic sim, 0 draw calls
__game.keys.KeyW = false;
__game.renderOnce();          // renders 1 frame for screenshot
```

## Verification

```bash
npm run test:l1   # scripts/test-l1-regression.mjs covers ?fast and ?norender (it replaced tests/playtest-hooks.mjs)
```
