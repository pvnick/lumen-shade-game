# Intro cutscene encodes (served by the PREVIEW Worker, see scripts/deploy-preview.mjs)

Source: Paul-approved intro v8 (/workspace/lumen-cutscene-plan/edit, config intro.config.take4.v2.json, Dec 9, 2026).
Captions are burned in. File names are versioned; a new encode must get a new name (the URLs are cached for a year).

| File | Built from | Video | Audio |
| --- | --- | --- | --- |
| lumen-intro-v8-1080.mp4 | edit/intro-take4-final-1080.mp4 (same config at 1920x1080: intro.config.take4.v2.1080.json, captions authored at 1280x720 and scaled 1.5x by libass) | H.264 High@4.1, yuv420p, CRF 21, maxrate 6 Mb/s / bufsize 12 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 160k 48 kHz stereo |
| lumen-intro-v8-720.mp4 | edit/intro-take4-draft-v8.mp4 (1280x720) | H.264 High@4.0, yuv420p, CRF 25, maxrate 2.5 Mb/s / bufsize 5 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 112k 48 kHz stereo |

The game picks the 720p file on small viewports (min side < 600 CSS px or max side < 1000), Save-Data,
2g/3g connections, or a downlink estimate under 3 Mb/s; `?intro_q=720|1080` overrides.
