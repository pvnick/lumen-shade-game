# v7 Sound work list (from Level Designer)

Spec: `design/levels/v7/proposal.md`. Supersedes the unsent v6 lists (87c1569). Nothing merges or deploys without Paul's
explicit go-ahead. Every cue below is a telegraph or feedback a player can act on. Cues fire from Coder's mover telegraph
hook, 2.5–3 s ahead (rubric F8).

## S1 Umbral walls
- A low proximity hum that rises within ~6 m of a wall, and a cold "drink" texture while Foto is inside one (distinct from
  ordinary shade).
- The warning becomes time-based (≤ 4 s to dark, or entering a wall): a heartbeat that speeds up with time left.

## S2 Movers (one recognisable cue each)
| Mover | Cue (2.5–3 s ahead unless noted) |
|---|---|
| Cloud / train | soft wind swell under the shadow's approach |
| Swaying bough | wood creak at the end of each swing; leaf hiss as the shadow crosses |
| Tide of dark | a rising hum and water lap before each swell; a breath-out on the ebb |
| Moonpetals | a glassy chime as they open at dusk |
| Orrery ribs | a slow grinding tick per rib, panned to its direction |
| Louvre wave | a stone rattle 1 s before each span opens, stepping down the gallery |
| Hour-gates | a bell tone when a gate opens and when it is about to close (3 s) |
| Eclipse | music drops to one low held note as the black disc nears; a deep inhale when walls swell, exhale on release |
| Tug-of-war front | a drum pulse before each surge; each lit brazier gives a bright "whoomp" and a chord that stays in the mix (the front is pushed back for good) |
| Light-bridge | plank shimmer; a fading tone 1.5 s before the bridge goes |
| Drifting islets | low rumble as an islet rises into reach |
| Black twin | the white cloud's wind cue played reversed and darker |
| Gaze | a rising whine as the wedge nears Foto; silence in a pillar's lee |

## S3 Lamps and rest beats (F11)
- Each room's lamp has a warm settle cue on arrival, and the fast-forward has a gentle whoosh.
- Music intensity follows the room's role: calm in rest beats (L4 Crystal Mouth, lamp waits) and fuller in combine rooms.
  Level ends resolve to the good sun's theme. In L8 the Rime Lantern relit should feel like light winning.

## S4 Phones
Every cue must work on phone speakers (no information only below 150 Hz). Each telegraph also has a visual (Art A3), so the
game is playable muted.
