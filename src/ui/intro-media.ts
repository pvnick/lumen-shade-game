// Intro cutscene media (intro v17: shot 3 = village piece dissolving into woods take 3 from 1.208 s, ending on the claw shadows ringing the light; slot 8.75 s). The files are served by the PREVIEW Worker (scripts/deploy-preview.mjs
// reads this list, checks media/intro/MANIFEST.json and uploads each file in <= 20 MiB parts).
// Versioned file names: a new encode gets a new name, so the long immutable cache is safe.
// Tiers: hd 1080p (~6 Mb/s), sd 720p (~2.5 Mb/s), ld 540p (~1 Mb/s, for slow links).
export const INTRO_MEDIA = {
  rev: 'v17',
  durationSec: 59.5,
  hd: 'media/intro/lumen-intro-v17-1080.mp4',
  sd: 'media/intro/lumen-intro-v17-720.mp4',
  ld: 'media/intro/lumen-intro-v17-540.mp4',
} as const;
