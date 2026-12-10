// Intro cutscene media (Paul-approved intro). The files are served by the PREVIEW Worker's static assets
// from media/intro/ (scripts/deploy-preview.mjs copies them and checks every name below exists).
// Versioned file names: a new encode gets a new name, so the long immutable cache is safe.
export const INTRO_MEDIA = {
  rev: 'v8',
  durationSec: 57.333,
  hd: 'media/intro/lumen-intro-v8-1080.mp4',
  sd: 'media/intro/lumen-intro-v8-720.mp4',
} as const;
