# Intro cutscene encodes (served by the PREVIEW Worker, see scripts/deploy-preview.mjs)

Current: **intro v15** (Dec 11, 2026) = v14 village piece dissolved (0.42 s) into Paul's approved lamp-woods clip (clip-lamp-woods-1080, frames 0-26, 0.80x; descending darkness, cut 14 frames before the shadows turn into trees); shot 3 slot 4.75 s, later shots/captions 1.833 s earlier than v13; 55.5 s / 1332 frames. Previous: **intro v14** (Dec 11, 2026) = v13 with shot 3 ending at source 6.42 s, before the dissolve to the owl-alone scene; slowed only 0.80x (motion interpolation), slot shortened to 3.833 s + 7-frame hold = 4.125 s, later shots/captions 2.458 s earlier; 54.875 s / 1317 frames. Previous: **intro v13** (Dec 10, 2026) = v12 (shot 3 in-point 3.30 s, past the moth-to-snail morph) with shot 3 ending at source 7.25 s, before the creature merges into the owl; the 3.95 s is slowed to 0.60x with motion interpolation to fill the slot (music bed unchanged). v10 was the v9 cut with shot 6 reworked: one clean Anti-Sun moved up-left that never overlaps the tree or foliage (the v9 temple jitter fix is kept); 57.333 s / 1376 frames, moov before mdat, audio identical to v9 per tier. Encode settings are the same as v9 / v8.

History: v8 (Dec 9, 2026, config intro.config.take4.v2.json), v9 = v8 + shot 6 temple jitter fix (Dec 10). The v8 / v9 files are no longer referenced; their masters stay in /workspace/lumen-cutscene-plan/ingame-media/final/.
Captions are burned in. File names are versioned; a new encode must get a new name (the URLs are cached for a year).

| File | Built from | Video | Audio |
| --- | --- | --- | --- |
| lumen-intro-v15-1080.mp4 | edit/intro-take4-final-1080-v15.mp4 (same config at 1920x1080: intro.config.take4.v2.1080.json, captions authored at 1280x720 and scaled 1.5x by libass) | H.264 High@4.1, yuv420p, CRF 21, maxrate 6 Mb/s / bufsize 12 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 160k 48 kHz stereo |
| lumen-intro-v15-540.mp4 | ingame-media/final/lumen-intro-v15-1080.mp4 downscaled to 960x540 | H.264 Main@3.1, yuv420p, 2-pass ABR 800k (maxrate 1 Mb/s, bufsize 2 Mb), preset slow, GOP 48, bt709, faststart | AAC-LC 64k 48 kHz stereo |
| lumen-intro-v15-720.mp4 | edit/intro-take4-draft-v15.mp4 (1280x720) | H.264 High@4.0, yuv420p, CRF 25, maxrate 2.5 Mb/s / bufsize 5 Mb, preset slow, GOP 48, bt709, faststart | AAC-LC 112k 48 kHz stereo |

Tiers (see src/ui/cutscene.ts pickIntroVariant): 540p for Save-Data, 2g/3g or a downlink estimate under 3.5 Mb/s; 720p under 8 Mb/s or on small screens (min side < 600 or max side < 1000 CSS px); otherwise 1080p. A slow start steps down a tier on its own.

Slow links: the player measures how many seconds of video arrive per second, and on a slow start jumps straight to the heaviest tier that rate can carry (usually 540p); the game's ~60 audio downloads are held back until the video has buffered. It gives up only when nothing at all has downloaded for 15 s (not on a flat timeout), and then fades into the game.

Console note: when the viewer skips, the player cancels the download that is still streaming (pause, removeAttribute('src'), load()). Chrome reports a cancelled media range request as `net::ERR_ABORTED` in the Network panel / DevTools protocol. It is deliberate and harmless (no console error, nothing user-visible); it cannot be avoided short of downloading the whole file. When the video plays to its end there is no failed request.

The game is built BEFORE the first frame: Play shows the loading ring (Skip works) while Level 1 is built, warmed up and the GPU has drained, then the video starts. Building it during playback froze the video for 1.5-2.5 s (Sentinel cebb919). The element is unlocked for sound inside the Play gesture (play() + pause()), so the delayed start still plays with sound under strict autoplay policies; the first frame waits at most 15 s for the build (about 2-5 s on typical hardware).

Tier switches happen only before the first frame (never mid-playback: a switch restarts the download and rewinds). After a natural end the video element is only paused, not torn down, because its request has already completed.
