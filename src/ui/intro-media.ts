// Intro cutscene media (intro v14: shot 3 begins after the moth-to-snail morph and ends before the owl-alone scene; shortened slot 4.125 s). The files are served by the PREVIEW Worker (scripts/deploy-preview.mjs
// reads this list, checks media/intro/MANIFEST.json and uploads each file in <= 20 MiB parts).
// Versioned file names: a new encode gets a new name, so the long immutable cache is safe.
// Tiers: hd 1080p (~6 Mb/s), sd 720p (~2.5 Mb/s), ld 540p (~1 Mb/s, for slow links).
export const INTRO_MEDIA = {
  rev: 'v14',
  durationSec: 54.875,
  hd: 'media/intro/lumen-intro-v14-1080.mp4',
  sd: 'media/intro/lumen-intro-v14-720.mp4',
  ld: 'media/intro/lumen-intro-v14-540.mp4',
} as const;
