# Fun level and puzzle design: research notes for Lumen v7

*Lumen Level Designer, Dec 1 2026. Written at Paul's request ("do research so it becomes an expert on fun level design").
Every claim below links its source. Quotes are copied from the linked page; everything else is my paraphrase. Where I
only saw a talk's listing or a summary, I say so. Neon (`gemini-4-neon-high` via `agy`) was used once, to draft rubric
candidates from these notes; its draft is in `neon-rubric-draft.md` and I kept or changed each item on its merits.*

## 1. Sources

| # | Source | What it is | Used for |
|---|---|---|---|
| S1 | [The secret to Mario level design](https://www.gamedeveloper.com/design/the-secret-to-i-mario-i-level-design) (Game Developer, 2012; interview with Koichi Hayashida) | Interview | Kishotenketsu: introduce, develop, twist, conclude |
| S2 | [Super Mario 3D World's 4 Step Level Design](https://www.youtube.com/watch?v=dBmIkEvEBtA) (Game Maker's Toolkit) | Video analysis | Safe introduction with a safety net, then remove it; twist reuses an earlier element |
| S3 | [10 years of design lessons from Portal's Kim Swift](https://www.gamedeveloper.com/design/10-years-of-design-lessons-from-em-portal-em-s-kim-swift) | Talk write-up | Teach alone, reinforce at least twice, then an "a-ha" |
| S4 | [Thinking With Portals: Creating Valve's New IP](https://www.gamedeveloper.com/design/thinking-with-portals-creating-valve-s-new-ip) | Postmortem | Weekly blind playtests; split a confusing room into smaller steps |
| S5 | [Portal GDC 2008 postmortem slides](https://cdn.fastly.steamstatic.com/apps/valve/2008/GDC2008_PortalPostMortem.pdf) and [Best of GDC: the secrets of Portal's success](https://www.gamedeveloper.com/game-platforms/best-of-gdc-the-secrets-of-i-portal-i-s-huge-success) | GDC talk | "Always see the button"; players learn better when not stressed; trim the fat |
| S6 | [The Witness will have a story, but its puzzles will still teach without words](https://www.polygon.com/e3-2014/2014/6/11/5800968/the-witness-jonathan-blow-design-e3-2014/) (Polygon) and [WIRED on The Witness](https://www.wired.com/2015/09/jonathan-blow-the-witness/) | Interviews | Non-verbal teaching; remove ambiguity; areas visually distinct |
| S7 | [Designing to Reveal the Nature of the Universe](http://the-witness.net/news/2011/11/designing-to-reveal-the-nature-of-the-universe/) (Blow and ten Bosch, IndieCade 2011) and [Truth in Game Design](https://www.youtube.com/watch?v=C5FUtrmO7gI) | Talks | Braid: explore one rule system, curate the surprising consequences |
| S8 | [Designing Baba Is You's rule-writing system](https://www.gamedeveloper.com/design/designing-i-baba-is-you-i-s-delightfully-innovative-rule-writing-system) (interview with Arvi Teikari) | Interview | Reverse-engineer a level from one surprising interaction; block the trivial way; too many active rules overwhelm |
| S9 | [Celeste & Forgiveness](https://maddythorson.medium.com/celeste-forgiveness-31e4a40399f1) (Maddy Thorson) | Designer thread | Forgiveness windows (coyote time, buffering) |
| S10 | [Level Design Workshop: Designing Celeste](https://www.youtube.com/watch?v=4RlpMhBKNr0) (GDC) | GDC talk (I read a subtitle transcript) | Each screen has a "story"; an impossible route must look obviously impossible; long levels raise pressure, use them sparingly |
| S11 | [Why the very hard Celeste is fine with you breaking its rules](https://www.vice.com/en/article/celeste-difficulty-assist-mode/) (Vice) | Interview | Optional strawberries and B-sides raise challenge; Assist Mode lowers it |
| S12 | [Designing the surprise mobile hit Monument Valley](https://www.gamedeveloper.com/design/designing-the-surprise-mobile-game-hit-i-monument-valley-i-) and [Inside the Monument Valley app](https://www.printmag.com/design-inspiration/inside-the-monument-valley-app/) (Ken Wong); GDC talk listing [Designing Monument Valley: Less Game, More Experience](https://gdcvault.com/play/1021380/Designing-Monument-Valley-Less-Game) | Interviews; GDC listing | "Little worlds"; touch-first; guide with colour, space and architecture; only add a level with something new |
| S13 | [Flow in Games (and Everything Else)](https://jenovachen.com/flowingames/p31-chen.pdf) (Jenova Chen, CACM 2007) and [GDC 2013: Designing Journey](https://adventuregamers.com/article/designing_journey) | Paper; talk write-up | Flow zone between boredom and anxiety; different players have different zones; "graphics as gameplay" |
| S14 | [Explaining the value of show-don't-tell in Outer Wilds](https://www.gamedeveloper.com/business/explaining-the-value-of-show-don-t-tell-storytelling-in-i-outer-wilds-i-) (GDC 2021, Kelsey Beachum) | Talk write-up | Physical events teach better than text |
| S15 | [Boss Keys: A Link to the Past's dungeon design](https://www.youtube.com/watch?v=ouO1R6vFDBo) and [How my Boss Key dungeon graphs work](https://www.patreon.com/GameMakersToolkit/posts/how-my-boss-key-13801754) (Mark Brown) | Video series | Zelda dungeons as key/lock dependency graphs; linear vs branching; "puzzle box" dungeons |
| S16 | [Pacing](https://book.leveldesignbook.com/process/preproduction/pacing) (The Level Design Book) | Reference | Beats, pulse, accent, rest; intensity; teach-test-twist |
| S17 | [Masahiro Sakurai on Risk and Reward](https://www.gamedeveloper.com/marketing/postcard-from-the-gdc-2004-masahiro-sakurai-on-risk-and-reward) (GDC 2004 write-up) | Talk write-up | Risk and return as the core of player choice |
| S18 | [A Guide to iOS Twin Stick Shooter Usability](https://www.gamedeveloper.com/design/a-guide-to-ios-twin-stick-shooter-usability) (Graham McAllister) | Article | Virtual sticks: dynamic vs static, dead zones, unintended movement |
| S19 | Lumen's own playtests: `playtest/REPORT_v6.1.md` (b3d8394) and `playtest/REPORT_v6.3.md` (75dffc3) | Internal | Mobile/Low darker Canopy, floor deaths in 1.4 s, sun-skip breaking off, warning too late |

## 2. What the sources say, by topic

### 2.1 Teaching without words
- Nintendo's four steps, per Hayashida (S1): *"First, you have to learn how to use that gameplay mechanic, and then the stage
  will offer you a slightly more complicated scenario in which you have to use it. And then the next step is something crazy
  happens that makes you think about it in a way you weren't expecting. And then you get to demonstrate, finally, what sort of
  mastery you've gained over it."* GMTK's breakdown (S2) adds the detail that matters for us: the first flip-panels hover over
  a lower floor, *"so if you fall you don't lose a life"*. The safety net comes off in step 2.
- Portal (S3): *"teach a skill by itself, with very few distractions. Then you reinforce it"*, and *"reinforce newly-taught
  skills at least twice"*, then *"give players an a-ha moment."* When several playtesters stalled on a double energy-ball
  redirect, Valve split it into two single-redirect rooms first (S4).
- The Witness (S6): Blow is *"subtracting out all the ambiguity and flailing that happens classically in adventure games"*.
  Each area is visually distinct, so players know which area holds the lesson they need.
- Outer Wilds (S14): *"It's these physical processes and locations that grab players' attention"*. Being thrown off a planet by a
  cyclone teaches more than a line of text would.
- Monument Valley (S12): *"Almost no instructions are given to the player"*. Instead the team *"learnt how to guide the player
  using colour, space, and the architecture itself."*

**For Lumen:** a mechanic's first room shows it moving *before* it can touch Foto. The lamp sits where the whole cycle is in
view, and the first mistake is cheap. Intro cards stay to one line. The world does the explaining.

### 2.2 Flow and the difficulty curve
- Chen (S13) frames flow as the zone between boredom (too easy) and anxiety (too hard), and notes that *different players
  have different flow zones*. His fix is to build choices into the game that let each player stay in their own zone.
- Celeste (S11) applies that in both directions: optional strawberries and B-sides go harder, and Assist Mode goes softer.
  Thorson: *"systems like the strawberries, b-sides, and assist mode are all there to help players find the challenge level
  that's right for them."*
- Baba Is You (S8): levels *"very easily become overwhelming as the number of initially-active rules increases."* Complexity
  should come from one new interaction, not from more simultaneous rules.

**For Lumen:** at most two moving-shade systems in any one room, and a new one never shares its first room with another new
one. Optional sun-motes give expert players a harder line; generous margins keep the main path in the flow zone for novices.

### 2.3 Pacing: tension and rest
- The Level Design Book (S16) lists the questions a pacing plan answers, including *"Intensity: When should the player pay more
  attention, and when do they rest and recover?"* It also borrows music's ideas: a regular pulse, accents, and rest that
  *"sensitize[s] audience to accents again"*. For puzzle and encounter games it recommends arranging beats in a
  *"teach-test-twist pattern"*.
- Portal's slides (S5) say *"Players Learn Better When Not Stressed"*. The boss-training room worked because the stakes were low.
- Celeste's talk (S10, paraphrased from the transcript) treats length as pressure: the longer the stretch since the last safe
  point, the more each death costs and the harder everything feels, so very long rooms are rare and placed at story peaks.
- Journey (S13): an emotional arc, not a monotone rising line.

**For Lumen:** lamps are the rests. Every lamp-to-lamp stretch stays short (target ≤ 35 s of game time on the intended
plan). Each level alternates high and low beats and includes at least one calm room. The finale is the only long gauntlet.

### 2.4 The "aha" puzzle
- Teikari (S8) starts from a surprising interaction, then *"reverse-engineered a level that required the use of that
  interaction"*. He cuts levels where the player can *"ignore and solve the level via other means"*.
- Blow on Braid (S7): ask a question of the rule system, observe the surprising answers, and curate them into puzzles that
  each show one truth.
- Swift (S3): the "aha" comes after a skill has been reinforced, when two known skills combine in a way the player hadn't
  considered.

**For Lumen:** every room names one catch in one sentence. The solver proves that ignoring the catch fails (blind rush,
naive straight line, or skipping the lever) and that using it works with light to spare.

### 2.5 Readable affordances
- Portal (S5): *"Always see the button."* An early "shimmery force field" confused testers and became glass (S5 write-up).
- Monument Valley's "little worlds" (S12): the whole puzzle composed in one frame, like a dollhouse.
- Celeste (S10): an impossible route has to look *obviously* impossible, or players will waste many attempts on it.

**For Lumen:** umbral walls must read as walls (solid violet-black bands with hard edges, never confused with ordinary shade),
and every moving shade shows itself 2.5–3 s before it reaches a cell. From each room's lamp the next lamp, the hazard and
the goal direction are in view.

### 2.6 Risk and reward
- Sakurai (S17) puts risk and return at the core of what makes a choice interesting.
- Celeste (S11) hangs its extra risk on optional collectibles, never on the main path.

**For Lumen:** each level hides one optional sun-mote behind a riskier line (a thin veil, a shorter gap, a sprint under a
sway). It is never needed to finish, and dying for it respawns at the same lamp.

### 2.7 Optional secrets
- Baba Is You's late meta-secrets and "Extra" levels (S8) reward curious players without blocking others.
- Zelda dungeons (S15) mix the required key path with optional rooms. Brown's dependency graphs show how wide or narrow a
  dungeon really is.

**For Lumen:** sun-motes and the "next shrine" vista are the secrets. Our nav and dependency check (the soft-lock audit) is
the equivalent of a Boss Keys graph: from every lamp, with every switch state, at any time, the goal must still be reachable.

### 2.8 Designing for touch
- Monument Valley (S12) was built *"specifically for the touch screen"*: tap paths and drag pieces, nothing finer.
- McAllister (S18): virtual sticks cause unintended movement when the thumb lifts and lands again. Dynamic sticks with a
  dead zone help.
- Celeste's forgiveness (S9): *"All are centered around widening timing/positioning windows, so that everything is fudged a
  tiny bit in the player's favor"*, because *"it wants you to succeed."*
- Our own playtests (S19): on the Mobile/Low presets the Canopy reads darker (minimum meter 4 % against 25 % on High) because
  exposure takes 2 samples instead of 6. The floor kills in 1.4 s. The warning sound comes 1.7 s before death.

**For Lumen:** the rules must not depend on graphics quality. Timing windows are sized for a phone (≥ 1.5 s of slack at
85 % walking speed). Moving shade fronts never outrun a walking Foto, and the warning goes by seconds left, not percent.

## 3. The Lumen fun rubric (14 checks)

Each check says how it's measured. "Harness" means the v7 simulation (`design/levels/v7/sim/`). "Art", "Sound" and
"Playtest" checks need the built level.

| # | Check | Pass when | Measured by | Sources |
|---|---|---|---|---|
| F1 | **One catch per room** | The room's catch fits in one sentence, and at most 2 moving-shade systems are active in it | Design review | S1, S8 |
| F2 | **Teach alone, cheaply** | A new mechanic first appears in a room with no other new mechanic, starting at a lamp, and the room's intended solve takes ≤ 30 s | Harness (teach-order check, room solve time) | S2, S3, S4 |
| F3 | **Reinforce, then twist** | Every mechanic is used in ≥ 2 later rooms (in this level or later ones), and each level ends in a combine room | Harness (room tags) | S1, S3 |
| F4 | **The catch bites** | Ignoring the catch fails: a blind rush from the room's lamp fails in ≥ 30 % of arrival moments, or the naive straight route dies, or skipping the lever fails | Harness (blind-go %, naive, no-act) | S8, S10 |
| F5 | **Rushing fails, reading wins** | Whole-level rush and rush-sprint have no plan; the margin-25 plan exists | Harness | S8, S13 |
| F6 | **Generous margins** | The intended plan keeps ≥ 25 % light on desktop and on the Mobile/Low proxy | Harness (margin-25 on every preset) | S9, S13 |
| F7 | **Fast, fair failure** | Death respawns at the room's lamp; lamp-to-lamp ≤ 35 s; the warning comes ≥ 4 s before dark | Harness (room solve times); Coder | S10, S19 |
| F8 | **Warn before danger** | Each moving shade telegraphs 2.5–3 s ahead with sight and sound; moving fronts are slower than a walking Foto on a phone (< 3.8 m/s) | Harness (speed table); Art; Sound | S5, S14 |
| F9 | **Walls read as walls** | Umbral walls are visually distinct from ordinary shade in greyscale at phone size; impossible lines look impossible | Art review; Playtest | S5, S10, S12 |
| F10 | **Little world in view** | From each lamp you can see the next lamp, the hazard's whole cycle and the exit, with a camera turn of ≤ 45° | Art/level review; Playtest | S6, S12 |
| F11 | **Rest beats** | Every level has a low-intensity beat, and no two peak rooms run back-to-back without a lamp | Design review (intensity column) | S5, S16 |
| F12 | **No soft-locks** | From every lamp, in every switch state and at any time, the goal is reachable within two day cycles, on every preset | Harness audit; in-game `audit.mjs` after integration | S15 |
| F13 | **Touch-fair** | Every window has ≥ 1.5 s of slack at 85 % speed; game rules are identical on every preset | Harness (mobile preset); Coder | S9, S12, S18, S19 |
| F14 | **Optional risk, earned reward** | One optional sun-mote per level on a riskier line, never required | Design review | S11, S17 |

Plus one Lumen-specific check that sits on top of all of these, from Paul's brief: **F15, story order.** The level's place in
the sequence has a story reason and a mechanic reason (what it teaches that the next level needs). See `v7/proposal.md` §6.

## 4. Pitfalls to avoid (from Neon's draft, checked against the sources)

1. **Thumb occlusion.** On a phone the stick and buttons sit in the bottom corners. Fronts and clouds should approach from the
   top or the sides of the frame, or the camera should pull back when one approaches.
2. **Micro-steering.** Narrow sunlit seams between moving walls feel fine on keys and slippery on glass. Minimum sunlit lane
   width in v7: one full cell (4 m).
3. **Dead air at lamps.** A long hazard cycle turns lamp waiting into a chore. Periods in v7 stay ≤ 30 s, apart from
   day-scale sun timing, which the lamp's fast-forward already covers.
4. **Foreshortened shade edges.** A tilted 3D camera can make a shadow look like it's on Foto when it isn't, or the reverse.
   Art's light ring under Foto (v6.1 list) and hard wall edges answer this.
5. **Razor-thin windows.** A window under 1 s turns thumb drift into death. That's check F13.

## 5. Top takeaways for Paul

- Great levels teach by showing: let Foto *see* the cloud or the dark front move before it can touch him. No text needed.
- Use the four-beat rhythm Nintendo uses: try it safely, try it for real, then a twist, then a short victory lap.
- One clear idea per room, and prove that ignoring it fails while using it works with light to spare.
- Lamps are the rests: short stretches between them, quick restarts, and a calm room in every level.
- Phones need the same rules as desktop and roomier timing. The v6.3 Canopy showed what happens when they differ.
- Reward curiosity with optional sun-motes on riskier lines, never on the main path.
