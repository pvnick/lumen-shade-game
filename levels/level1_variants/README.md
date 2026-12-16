# Level 1 variant candidates (`?variant=`)

Bootstrap candidates for the preview `?variant=default|a|b|c` switcher. Each candidate is a small JSON
override on the Level 1 definition (`day`, `night`, `startF`, `rules`). They change sun timing and drain
rules only; terrain, lamps, trials, and settled canon (pink-flower bushes, shade moving with both suns,
shade-finger grab sounds) are untouched.

- `cand-*.json`: every candidate. `npm run solve:l1:variants` runs the 3-check solver on all of them.
- `exposed.json`: the last search report. `node scripts/solver-l1.mjs --search` writes it, and writes the top 3
  distinct survivors as slots `a`, `b`, `c` to `levels/first-light/variants.json`, the only variant file the game reads.

These are timing and tuning variants for the switcher, not new layouts. Real layout variants come from a
Diverge search.
