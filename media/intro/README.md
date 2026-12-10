# Intro cutscene encodes (served by the PREVIEW Worker, see scripts/deploy-preview.mjs)

Current: **intro v9** (Dec 10, 2026) = the v8 cut with the shot 6 temple jitter fixed (and the Anti-Sun kept behind the tree); 57.333 s / 1376 frames, audio bit-identical to v8 per tier. Encode settings are the same as v8.

Previous source: intro v8 (/workspace/lumen-cutscene-plan/edit, config intro.config.take4.v2.json, Dec 9, 2026).
Captions are burned in. File names are versioned; a new encode must get a new name (the URLs are cached for a year).

| File | Built from | Video | Audio |
| --- | --- | --- | --- |
| lumen-intro-v9-1080.mp4 | edit/intro-take4-final-1080.mp4 (same config at 1920x1080: intro.config.take4.v2.1080.json, captions authored at 1280x720 and scaled 1.5x by libass) | H.264 High@4.1, yuv420p, CRF 21, maxrate 6 Mb/s / bufsize 12 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 160k 48 kHz stereo |
| lumen-intro-v9-540.mp4 | ingame-media/final/lumen-intro-v8-1080.mp4 downscaled to 960x540 | H.264 Main@3.1, yuv420p, 2-pass ABR 800k (maxrate 1 Mb/s, bufsize 2 Mb), preset slow, GOP 48, bt709, faststart | AAC-LC 64k 48 kHz stereo |
| lumen-intro-v9-720.mp4 | edit/intro-take4-draft-v8.mp4 (1280x720) | H.264 High@4.0, yuv420p, CRF 25, maxrate 2.5 Mb/s / bufsize 5 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 112k 48 kHz stereo |

Tiers (see src/ui/cutscene.ts pickIntroVariant): 540p for Save-Data, 2g/3g or a downlink estimate under 3.5 Mb/s; 720p under 8 Mb/s or on small screens (min side < 600 or max side < 1000 CSS px); otherwise 1080p. A slow start steps down a tier on its own.

Slow links: the player measures how many seconds of video arrive per second, and on a slow start jumps straight to the heaviest tier that rate can carry (usually 540p); the game's ~60 audio downloads are held back until the video has buffered. It gives up only when nothing at all has downloaded for 15 s (not on a flat timeout), and then fades into the game.

Console note: when the viewer skips, the player cancels the download that is still streaming (pause, removeAttribute('src'), load()). Chrome reports a cancelled media range request as `net::ERR_ABORTED` in the Network panel / DevTools protocol. It is deliberate and harmless (no console error, nothing user-visible); it cannot be avoided short of downloading the whole file. When the video plays to its end there is no failed request.

Tier switches happen only before the first frame (never mid-playback: a switch restarts the download and rewinds). After a natural end the video element is only paused, not torn down, because its request has already completed.
