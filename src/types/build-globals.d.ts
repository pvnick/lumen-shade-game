// Build-time constants injected by scripts/build-info.mjs (esbuild `define`).
// Use __LUMEN_PREVIEW__ directly in `if` guards so esbuild can drop preview-only code from release.
declare const __LUMEN_PREVIEW__: boolean;
declare const __LUMEN_VERSION__: string;
declare const __LUMEN_SHA__: string;
declare const __LUMEN_BUILT_AT__: string;
declare const __LUMEN_CHANNEL__: string;
declare const __LUMEN_BRANCH__: string;
