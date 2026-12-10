// Intro cutscene media (Paul-approved intro). The files are served by the PREVIEW Worker's static assets
// from media/intro/ (scripts/deploy-preview.mjs copies them and checks every name below exists).
// Versioned file names: a new encode gets a new name, so the long immutable cache is safe.
export const INTRO_MEDIA = {
  rev: 'v7-standin',
  durationSec: 57.333,
  hd: 'media/intro/lumen-intro-v7s-1080.mp4',
  sd: 'media/intro/lumen-intro-v7s-720.mp4',
} as const;
