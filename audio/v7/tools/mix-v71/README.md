# v7.1 L1 mix analysis (measurement, not listening)

Input: `playtest/v71/audio/mix.wav` on `origin/playtest` (df483e4): 45 s, 44.1 kHz stereo, a Chrome capture of L1 at default volume 0.6. Nobody has listened to it by ear. Everything below is ffmpeg ebur128 and spectral fitting.

Run: `cd <folder with mix.wav> && python3 audio/v7/tools/mix-v71/stems2.py` (needs numpy; `LUMEN_AUDIO_ROOT` = the `audio/` of origin/main, which has the music and ambience mp3s).

## Timeline (wav time = capture log time - 7.01 s, fitted by cross-correlating lever.mp3 and the footstep samples)

| wav t | event | momentary LUFS (max) | notes |
|---|---|---|---|
| 2.6-5.4 s | rest at Dawn Shrine, beds only | -34.8 | quietest part |
| 8.4 / 15.6 / 22.5 s | footsteps | -32.6 | |
| 27.25 s | Pasture Latch: lever.mp3 (gate silent) | -25.5, peak -10.7 dBFS | |
| 37.8-40.3 s | ink (umbral) drink | **-19.8** (loudest in the clip, peak -9.6) | |
| 41.0-42.4 s | bed before the bell | -26.0 | still the drink tail and umbral ticks |
| 42.54 s | Sluice Bell: lever.mp3 again | -25.6, peak -11.1 dBFS | **+0.4 LU over the bed, so the bell moment does not stand out** |

Whole clip: integrated -26.9 LUFS, LRA 10.4 LU, true peak -9.0 dBFS (the playtest quotes -6.7 over the full 112 s).

## Music versus ambience (stem fit)

The mix has no stems, so each loop was time-aligned from the capture log (music/first-light, ambience/first-light, vale air, dawn birds), scaled by a least-squares fit on 7 octave bands, and checked by summing back: the summed model is within 0.3 LU of the measured loudness in both windows.

| window | music | ambience (audio.js) | vale air (v7audio) | birds (v7audio) | beds combined vs music | model vs measured |
|---|---|---|---|---|---|---|
| rest at the Dawn Shrine (2.6-5.4 s) | -37.4 LUFS | -41.4 | -43.3 | -54.9 | **-1.8 LU** | -35.5 vs -35.5 |
| walking in the sun (16.5-20.5 s) | -30.2 | -39.9 | -38.9 | -40.2 | -4.7 LU | -30.3 vs -30.0 |

Fitted music gain on the file: -13.8 dB at rest vs -11.7 dB in the sun. The 2.1 dB difference is the music insert's rest duck (0.62/0.85 = -2.7 dB); the beds did not follow it.

## Changes and recommendations

* **Toll (applied, patch 0007 + `audio/sfx/bell.mp3`):** gain 0.30 -> +6.1 LU over the bed at 42.5 s (M -20.7 vs -26.8), capture peak -6.0 dBFS; 0.35 would be +6.8 LU / -5.6 dBFS, 0.42 +8.1 LU / -5.1 dBFS. Simulated by adding the sample and the gate chime (0.39 gain) to the capture at the right times.
* **Beds at rest (applied, v7audio.js):** the L1 atmosphere bus (birds + vale air) ducks 0.78 (-2.2 dB) in the rest role. Beds combined go from -1.8 LU to about -2.6 LU under the music at the shrine; in the sun nothing changes.
* **Recommend, not applied (game code, judge by ear):** `AMB_GAINS['first-light']` in audio.js 0.30 -> 0.24 (-1.9 dB) takes the beds in the sun from -4.7 to about -5.2 LU under the music and, with the rest duck, at the shrine from -2.6 to about -3.8 LU. The ambience loop is the largest bed at rest.
* **Recommend:** the ink-drink cue is the loudest event in the clip (M -19.8, 5 LU above the footsteps and the lever). If a listener finds it harsh, take `umbral-drink` down 2 dB; I did not change it without a listen.
* The lever click alone was masked at the bell moment because the ink drink and the umbral ticks were still ringing. With the toll and a 1.1 s delayed gate chime the moment is now the loudest thing after the drink.
