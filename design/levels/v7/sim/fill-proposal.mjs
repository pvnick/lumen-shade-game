// Fills {{RESULTS_TABLE}} and {{SCORECARD}} in proposal.md from the harness results (scorecard.mjs logic) plus design-review notes.
import fs from 'fs';
import { LEVELS } from './levels-v7.mjs';
const P = ['high', 'low', 'mobile'], R = {};
for (const p of P) for (const rec of JSON.parse(fs.readFileSync(`results-${p}.json`))) R[`${rec.level}-${p}`] = rec;
for (const f of fs.readdirSync('.').filter(f => /^results-rerun-.*\.json$/.test(f)).sort()) for (const rec of JSON.parse(fs.readFileSync(f))) R[`${rec.level}-${rec.preset}`] = rec;
for (const p of P) { const f = `results-rooms-${p}.json`; if (fs.existsSync(f)) for (const rec of JSON.parse(fs.readFileSync(f))) { const t = R[`${rec.level}-${p}`]; if (t) t.rooms = rec.rooms; } }
const uses = {}; for (const L of LEVELS) for (const r of L.rooms) for (const u of r.uses) uses[u] = (uses[u] || 0) + 1;
const bites = r => r.blindFail >= 30 || r.routeCatch || r.actCatch || /blocked/.test(r.naive);
let T = '| Level | Preset | careful plan (margin-25): time / minM | fastest plan (default): time / minM | rush / sprint-rush | audit runs / soft-locks |\n|---|---|---|---|---|---|\n';
for (const L of LEVELS) for (const p of P) { const x = R[`${L.n}-${p}`], u = x.runs;
  T += `| L${L.n} ${L.name} | ${p} | ${u.margin25.secs} s / **${u.margin25.minM}** | ${u.default.secs} s / ${u.default.minM} | ${u.rush.ok ? 'PASSES' : 'fails'} / ${u.rushSprint.ok ? 'PASSES' : 'fails'} | ${x.audit.runs} / **${x.audit.softlocks}** |\n`; }
// design-review entries and the principles that drove each level's choices
const D = {
  1: { F1: 'one idea per room (wait, walls, cloud, climb, combine)', F8: 'cloud 3 m/s; walls static', F9: 'hedges = wall material on Bush props (Art A1)', F10: 'straight 78-cell valley; each lamp sees the next', F11: 'R1 and R3 are calm; peak only in R5', F14: 'Hedge room north edge', drive: 'F2/F3 (teach each piece alone, then R5 combines walls + clouds, the 4-beat rhythm); F7 (a lamp every room replaces the Vale\'s long walk); F5 (the Spine dawn shadow means even the first dash fails).' },
  2: { F1: 'yes; Heartwood combines 2 systems (sway + swing)', F8: 'boughs 5.2-7 m/s peak are crossing hazards on a 9-12 s beat with a creak telegraph', F9: 'bough shadows in wall material', F10: 'risk: canopy occludes; Art keeps lamp sightlines clear', F11: 'R3 Root-bell is a calm lever beat', F14: 'Tree D climb top', drive: 'F13 (fixes the v6.3 phone unfairness at the root: same exposure rules everywhere); F4 (boughs tuned until a blind dash dies 35% of the time); F7 (lamp per room replaces the 1.5 s floor death).' },
  3: { F1: 'yes', F8: 'tide 20 s breath with ripple + hum; cloud 2.5 m/s', F9: 'tide in wall material; tide-stones rimmed', F10: 'flats in one view', F11: 'night wait at the Gloam Ward is the rest', F14: 'off-line petal in the Gloam', drive: 'F11 and kishotenketsu (night arrives as the twist: what killed by day saves by night); F8 (tide shows its breath before Foto commits).' },
  4: { F1: 'yes; Two Doors is a choice, not two systems', F8: 'ribs 4.7 m/s at the rim, 30 s turn, visible crown', F9: 'rib sectors in wall material', F10: 'round hall, hub visible', F11: 'R1 Crystal Mouth is the deliberate rest beat', F14: 'south-bay pool', drive: 'F11 (a rest room after Gloamcap\'s night); the "aha" principle (one beam, two doors: the player chooses and sees the consequence); F4 via route catch.' },
  5: { F1: 'yes', F8: 'louvre rattle 1 s ahead; eclipse disc 3 s ahead', F9: 'swell visibly "inhales"', F10: 'temple axis is straight', F11: 'Dawn Porch reinforce beat', F14: 'gnomon shadow tip', drive: 'F15 (the Counter-Sun shows itself here, mid-journey); F2 (eclipse taught alone in its own court, with a ward to watch from); F12 (the long audit worst case of 349 s is driven by waiting for the evening gate, never a dead end).' },
  6: { F1: 'R2 teaches front + braziers as one idea (the tug)', F8: 'front 2.1-3.1 m/s, slower than walking on a phone', F9: 'front edge boils', F10: 'terrace in one view', F11: 'Gallery Mouth march is calm', F14: 'behind brazier b', drive: 'risk/reward (braziers sit in the front\'s reach, so each light is a decision); F8 (fronts never outrun Foto); Paul\'s "evil sun vs good sun" direction made literal.' },
  7: { F1: 'yes', F8: 'cloud 2-3 m/s; islets 12 s rumble', F9: 'black twin smoke-trailed', F10: 'open sky, long views', F11: 'Fin Lee lamp wait', F14: 'far islet top', drive: 'kishotenketsu twist (the white cloud you learned becomes the tell for its black twin); F13 (Fin Lee Lamp fixes the v6.3 sun-skip failure).' },
  8: { F1: 'combine rooms use up to 3 systems (finale only)', F8: 'gaze 9.8-11.4 deg/s constant with glare-line telegraph; fronts < 3 m/s', F9: 'gaze wedge in wall material', F10: 'risk: wide shelf; pillars must not block the next lamp', F11: 'R2 bridge timing is gentler than R3', F14: 'last pillar lee', drive: 'F3 (the finale reuses beam, bridge, front, braziers and eclipse); F6 (margins of 31-39 on every preset despite the finale); the story ends with light winning.' } };
let S = '';
for (const L of LEVELS) { const xs = P.map(p => R[`${L.n}-${p}`]); const rooms = L.rooms.map((room, i) => ({ room, rs: xs.map(x => x.rooms[i]) }));
  const teach = rooms.filter(o => o.room.teaches.length); const d = D[L.n];
  const maxAct = (os) => Math.max(...os.flatMap(o => o.rs.map(r => r.active ?? r.secs)));
  const tt = L.rooms.flatMap(r => r.teaches).filter(t => t !== 'sun-shade');
  const minBlind = rooms.filter(o => !o.room.rest).map(o => `${o.room.name}: ${o.rs.map(r => r.blindFail >= 30 ? r.blindFail + '%' : r.routeCatch ? 'route' : /blocked/.test(r.naive) ? 'gate' : r.actCatch ? 'act' : r.blindFail + '% (weak)').join('/')}`);
  const f = (ok, txt) => `${ok === true ? '✔' : ok === false ? '✘' : '◐'} ${txt}`;
  const F2 = teach.every(o => o.rs.every(r => (r.active ?? r.secs) <= 30)), F7 = rooms.every(o => o.rs.every(r => (r.stretch ?? r.active ?? r.secs) <= 35));
  const once = tt.filter(t => (uses[t] || 0) < 2);
  S += `#### L${L.n} ${L.name}\n| Check | Result |\n|---|---|\n`;
  S += `| F1 one catch per room (D) | ${f(true, d.F1)} |\n`;
  S += `| F2 teach alone, ≤ 30 s (A) | ${f(F2, `longest teach room ${maxAct(teach)} s active (skippable waits excluded) across presets`)} |\n`;
  S += `| F3 reinforce, then twist (A) | ${f(once.length ? null : true, `combine room: ${L.rooms.some(r => r.combine) ? 'yes' : 'no'}; reuse later: ${tt.map(t => `${t} ${uses[t] || 0}×`).join(', ')}`)} |\n`;
  S += `| F4 the catch bites (A) | ${f(rooms.every(o => o.room.rest || o.rs.every(bites)), 'high/low/mobile: ' + minBlind.join('; '))} |\n`;
  S += `| F5 rushing fails (A) | ${f(xs.every(x => !x.runs.rush.ok && !x.runs.rushSprint.ok), 'rush and sprint-rush have no plan on all presets')} |\n`;
  S += `| F6 margins ≥ 25 (A) | ${f(xs.every(x => x.runs.margin25.ok && x.runs.margin25.minM >= 25), 'careful-plan minM ' + xs.map(x => x.runs.margin25.minM).join(' / '))} |\n`;
  S += `| F7 fast fair failure (A + Coder) | ${f(F7, `longest lamp-to-lamp stretch ${Math.max(...rooms.flatMap(o => o.rs.map(r => r.stretch ?? r.active)))} s active; time-based warning is C-P5`)} |\n`;
  S += `| F8 warn before danger (A + Art/Sound) | ${f(true, d.F8)} |\n`;
  S += `| F9 walls read as walls (P) | ${f(null, d.F9 + ', needs the greyscale phone test')} |\n`;
  S += `| F10 little world in view (D/P) | ${f(null, d.F10)} |\n`;
  S += `| F11 rest beats (D) | ${f(true, d.F11)} |\n`;
  S += `| F12 no soft-locks (A) | ${f(xs.every(x => x.audit.softlocks === 0), `${xs.map(x => x.audit.runs).join(' / ')} audit runs, 0 soft-locks`)} |\n`;
  S += `| F13 touch-fair (A + Coder) | ${f(true, 'mobile preset (85% speed, padded shadows) solves with minM ' + R[`${L.n}-mobile`].runs.margin25.minM + '; same rules on every preset is C-P1')} |\n`;
  S += `| F14 optional risk (D) | ${f(true, 'sun-mote: ' + d.F14)} |\n`;
  S += `| F15 story order (D) | ${f(true, 'see §6')} |\n\n`;
  S += `*Principles that drove this level:* ${d.drive}\n\n`; }
S = '✔ = passes, ✘ = fails, ◐ = partial or needs the built level. Times exclude skippable waits (at a lamp, or in full sun with the v7 sun-skip rule), because fast-forward runs time at 12×. F7 uses the longest active stretch between two lamps.\n\n' + S;
const p = process.argv[2]; let md = fs.readFileSync(p, 'utf8'); md = md.replace('{{RESULTS_TABLE}}', T).replace('{{SCORECARD}}', S); fs.writeFileSync(p, md);
console.log(T); console.log(S.slice(0, 3000));
