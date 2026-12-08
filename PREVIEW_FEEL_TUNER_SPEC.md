# Preview Feel Tuner & Unified `npm run verify` Spec

## 1. Preview Feel Tuner (`?tune=1` or Backtick Key)
Give the user direct, zero-latency control over game feel on the preview site—eliminating the telephone game for micro-tuning.

- **Activation:** Visible ONLY on preview/dev builds when `?tune=1` is in the URL or when pressing `` ` `` (backtick). Automatically stripped or hidden on production builds.
- **Variant Switcher:** Top dropdown reading `?variant=default|a|b|c` so the user can hot-swap between Maker's solver-verified Level 1 layouts in one click.
- **Live Sliders (Zero-Reload Mutation of Runtime Config):**
  - **Foto Movement:** Walk speed, acceleration/deceleration, jump impulse, gravity, coyote time (ms), jump buffer (ms).
  - **Sun & Shade:** Sun cycle speed, moving-shade speed, shade drain rate, evil-sun Stage 1/2/3 ramp multipliers, lamp safe radius.
  - **Atmosphere & Audio:** Dawn tint warmth/intensity, shade-muffling low-pass cutoff (Hz), master/music/ambience/SFX volume.
- **One-Click Actions:**
  - **`Copy Tuned JSON`:** Copies a clean, diffable JSON snapshot of all modified tunables + active variant ID to the clipboard so the user can paste it straight to `@Lumen Director`.
  - **`Reset to Level Default`:** Restores repo baseline values.
  - **`Quick Respawn` / `Jump to Stage 1 | 2 | 3`:** Instant teleport buttons for testing evil-sun beats without replaying from spawn.

### Phone pass (Dec 2026): simple panel by default
- `?tune=1` / backtick opens a simple panel: a **Look** dropdown (Canon Dawn baseline, Soft Peach Dawn, Misty Lavender, Golden Dew), a **Tutorial style** dropdown (a in-world hints, b show + subtitle, c minimal), and a **Submit** button that applies both (the tutorial pick is saved; `?tutorial=` still wins). The read-only variant values line stays.
- `?tune=dev` opens the full advanced panel (every slider group, the variant switcher, Copy JSON, Reset, Respawn, Stage jumps) plus the same preset dropdowns.

## 2. Unified Verifier Script (`npm run verify`)
One deterministic command that `@Lumen Maker` loops against in `/goal` mode before ever handing a preview build to `@Lumen Sentinel`:

1. **Preview Branch Guard:** Fail immediately if current branch is `main` or `production`.
2. **Typecheck, Lint & Preview Build:** Run `tsc --noEmit`, linter, unit tests, and Vite preview bundle build.
3. **Level 1 3-Check Solver:** Run solver against active Level 1 data (and any `?variant=` JSONs), asserting `Beatable = true`, `Rushing Fails = true`, `No Softlocks = true`.
4. **Asset & Web Budget Check:** Verify all `.glb` files stay within poly/size ceilings and all audio assets stay within web KB limits (and flag any missing asset references in manifests).
5. **Exit Summary:** Print a single compact JSON/Markdown status block (`build`, `solver`, `assets`, `branch`) for Maker's handoff report.
