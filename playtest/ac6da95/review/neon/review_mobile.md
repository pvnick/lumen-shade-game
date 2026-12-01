Review of [sheet_mobile.jpg](file:///workspace/lumen-playtest/ac6da95/review/sheet_mobile.jpg):

### 1. Mobile Blockers (Ranked)

1. **Landscape menus trap players—buttons clipped, touch scroll dead (#2, #3, #7)**  
   Landscape title cuts off `Play`/`Levels` (#2) and ignores touch swipes (#3); Levels cuts off `Close` (#7). Landscape phone players literally cannot start or back out.  
   - **Fix `[Coder]`:** Cap modals to `max-height: 100dvh` with `overflow-y: auto; touch-action: pan-y`, pin action buttons in a sticky footer, and stop canvas touch handlers from calling `preventDefault()` over UI overlays.

2. **No touch Restart, Levels, Sprint, or Quality controls (#1, #4, #6, #12)**  
   Footers instruct phone players to press `R`, `L`, `Q`, and #1 lists only keyboard/mouse bindings. Stuck players can't restart or switch levels, and sprint is unreachable.  
   - **Fix `[Coder]`:** Add a 44×44px top-bar Pause drawer holding **Levels**, **Restart**, **Quality**, and **Audio**; trigger sprint at max joystick deflection; detect touch devices and swap keyboard copy.

3. **Touch controls stay active over modals and intros (#5, #8, #9, #10, #11)**  
   `Joystick`, `F`, `E`, and `Jump` overlap solved modals (#8, #10), death/win screens (#9, #11), and landscape tutorial text (#5).  
   - **Fix `[Coder]`:** Hide and disable virtual controls whenever any modal is open; add tap-to-dismiss on level intros.

4. **Wall-of-text intros crowd small screens (#4, #5, #6, #12)**  
   Long intros cover Foto and collide with controls in landscape (#5).  
   - **Fix `[Level Designer]` / `[Coder]`:** Cut intros to 2 short lines inside a compact dark scrim.

### 2. HUD & Text Readability

- **Collisions:** `Music 60%` crashes directly into `West (dawn) gate opens in 15 s` (#12); `Jump` buries `Graphics: Low (Q to switch)` (#4, #6, #12); Vale hint text is unreadable behind the joystick/buttons (#9).
- **Size & contrast:** Bottom status bar (`First Light · First Bloom...`) is tiny (#4, #6, #12). White text in #6 vanishes over the bright cyan floor.
- **Notch / safe areas:** Top HUD (`LUMINESCENCE`, sundial) and bottom buttons/footers sit flush against screen edges (#1, #4, #6, #12) with zero `env(safe-area-inset-*)` padding for Dynamic Island or home indicator.
- **Fix `[Coder]` / `[Sound]`:** Move the Music slider into Pause, lift hints above controls, add safe-area insets, and darken text backdrops.

### 3. Broken / Jarring Visuals

- **HUD text collision (#12):** Gate timer overlaps `Music 60%`.
- **Desktop-only copy (#1, #4, #6, #12):** `WASD`, `Mouse`, `Esc`, `Q/R/L` shown on phones.
- **Blown-out light slab (#6):** Flat glowing cyan polygon behind Foto washes out silhouette and text (**Fix `[Art]`:** dial back emissive/bloom and add surface detail).
