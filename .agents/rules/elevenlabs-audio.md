# Rule: ElevenLabs Audio, Vocal-Free QA & Sound Mixer

- **Credit Check First (Mandatory):** Query `GET /v1/user/subscription` (or ElevenLabs MCP equivalent) BEFORE generating. Enforce the run's credit cap and max 2 retries per cue; abort if credits drop below threshold.
- **Current Model Contracts (Pin Explicitly):**
  - **Music (`POST /v1/music`):** Always pass `model_id: "music_v2_5"`, `force_instrumental: true`, and exact `music_length_ms`. (Do not rely on deprecated `music_v1`.)
  - **Ambience & SFX (`POST /v1/sound-generation`):** Always pass `model_id: "eleven_text_to_sound_v3"`, `loop: true` for seamless ambience/beds, and compact `duration_seconds`. (Do not rely on deprecated `eleven_text_to_sound_v2`.)
- **Zero-Stray-Vocals Gate:** Verify `force_instrumental: true` and run a post-generation speech/vocal check on every music and ambient track. Reject any stray voices, whispers, or choir syllables.
- **Web Optimization (`ffmpeg`):** Trim dead air on one-shots, verify zero-click seamless loops, normalize loudness to match existing Lumen assets (including approved shade-finger grab sounds), and encode to small web-ready files matching repo codec conventions. Delete raw WAV intermediates afterward.
- **Sound Mixer Compatibility:** Route every cue through Lumen's existing mixer buses so **shade muffling**, **mute**, and **volume** behave correctly. Never run parallel `/swarm` edits on the shared mixer/manifest file.
