// Displayed in the menu and HUD. Every value is injected at build time by scripts/build-info.mjs
// (esbuild `define`), so the stamp always matches the commit and moment the bundle was built.

export const LUMEN_VERSION: string = __LUMEN_VERSION__;
/** Short git commit the bundle was built from (`-dirty` suffix if built with uncommitted changes). */
export const LUMEN_SHA: string = __LUMEN_SHA__;
/** ISO-8601 UTC build time. */
export const LUMEN_BUILT_AT: string = __LUMEN_BUILT_AT__;
/** 'preview' (dev/preview builds, Feel Tuner available) or 'release' (live). */
export const LUMEN_CHANNEL: string = __LUMEN_CHANNEL__;
export const LUMEN_BRANCH: string = __LUMEN_BRANCH__;

/** Short build time in UTC, e.g. "12-08 04:41Z". */
export function builtAtShort(iso: string = LUMEN_BUILT_AT): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
  return m ? `${m[1]}-${m[2]} ${m[3]}:${m[4]}Z` : '';
}

/** On-screen stamp: release keeps the classic "v8.0.0 · abc1234"; preview adds channel + build time. */
export const LUMEN_STAMP: string =
  LUMEN_CHANNEL === 'release'
    ? `${LUMEN_VERSION} · ${LUMEN_SHA}`
    : `${LUMEN_VERSION} · ${LUMEN_SHA} · ${LUMEN_CHANNEL} ${builtAtShort()}`;
