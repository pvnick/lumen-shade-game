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
* **Beds at rest (applied, v7audio.js + patch 0009):** the L1 atmosphere bus (birds + vale air) ducks 0.78 (−2.2 dB) in the rest role. The v7.1 figure (beds from −1.8 LU to about −2.6 LU under the music) only counted that bus. The v7.1.1 recapture showed `music.ambience` (target 0.30) is the largest bed at rest and was not on it, so beds-to-music did not actually move until 0009, which ducks that loop by the same 0.78 (`music.ambience.duckedGain` 0.234 at rest). In the sun nothing changes.
* **Recommend, not applied (judge by ear):** a standing trim of `AMB_GAINS['first-light']` 0.30 → 0.24 (−1.9 dB) is still a listen-first option for overall bed level; it is not the rest-role fix (that is the 0.78 duck in 0009).
* **Recommend:** the ink-drink cue is the loudest event in the clip (M -19.8, 5 LU above the footsteps and the lever). If a listener finds it harsh, take `umbral-drink` down 2 dB; I did not change it without a listen.
* The lever click alone was masked at the bell moment because the ink drink and the umbral ticks were still ringing. With the toll and a 1.1 s delayed gate chime the moment is now the loudest thing after the drink.

## Comparing captures (level-matched loudness)

Do not compare a single beds-minus-music LUFS number across captures. The first-light music loop is about 57.8 s and its own loudness swings about 9 LU with position, which moves beds-minus-music by the same amount even when the mixer has not changed. In the v7.1.1 rest windows (`playtest/v711/audio/`) that difference was +5.1, −4.5, and −3.8 LU depending on where the loop sat.

The v7.1.1 recapture also confirmed the wiring gap 0009 closes: atmos was 0.78 at rest and the music insert was 0.62 / 3200 Hz versus 0.76 / 9200 Hz walking, but `music.ambience.targetGain` stayed 0.30 in both rooms. Stem-fit `weights_db` on the rest windows: v7.1 music −13.8, amb −18.1; v7.1.1 music −13.5…−12.7, amb −18.2…−18.7 — ambience was not quieter.

Level-matched methods:

1. Prefer the octave-band least-squares `weights_db` from `stems2.py` / `stems3.py`. Those weights are loop-position-independent and can be compared across captures directly.
2. For LUFS, gate on the music loop phase. From `audio_log.json`, take the start time of `/audio/music/first-light.mp3` (or the first music play), subtract the wav origin offset (7.01 s on the v7.1 capture; re-fit if a later capture's log and wav diverge — `stems3.py` already time-aligns from the log). Then:

   `phase = (wav_t - music_start_wav) mod duration`

   Compare only windows whose phase is within ±0.5 s of the same point in the loop (or report LUFS as a function of phase). Use the same duration as the music file (≈57.8 s for first-light).

After 0009, playtest snapshots should also log `music.ambience.duck`, `music.ambience.duckedGain` (0.234 at rest), and `music.levels.ambienceDuck`. `targetGain` remains the unducked world level (0.30).
