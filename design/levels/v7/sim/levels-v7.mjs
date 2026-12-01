// Lumen v7 DRAFT room chains for the simulation harness (engine.mjs). 1 cell = 4 m. Rows: z grows southward on the page.
// Legend: '#' rock / void (impassable)  '.' open ground (sunlit by day unless shadowed)  'W' umbral wall band (static deep shade,
// 50/s, drags Foto to half speed)  'r' roofed (shade unless a light source)  'd' dapple  '~' penumbra (dapple on desktop, shade on
// the Mobile/Low proxy)  '^' climb (3x time)  'S' start lamp  'L' lamp  'G' goal (lit chamber)  lower-case a..f act cells  digits,
// '=', 'U','V','X','Y','D','E','H' gate cells  'm' moonpetal  'p' crystal pool.
const grid = (NX, NZ) => { const g = Array.from({ length: NZ }, () => Array(NX).fill('#'));
  const o = { g, fill(x0, z0, x1, z1, c) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = c; return o; }, set(x, z, c) { g[z][x] = c; return o; }, rows() { return g.map(r => r.join('')); } }; return o; };
const R = (shade, extra = {}) => ({ sun: 30, dapple: 3, shade, night: shade, wall: 50, moon: 12, ...extra });
const win = (a, b) => f => f != null && f >= a && f <= b;
export const LEVELS = [];

// ---------------------------------------------------------------- 1. First Light (tutorial; absorbs the Vale's beats)
{ const G = grid(78, 7);
  G.fill(1, 3, 13, 3, '.').set(1, 3, 'S');                                   // R1 Dawn Shrine + Spine passage
  G.fill(14, 1, 29, 5, '.').set(14, 3, 'L').fill(14, 1, 14, 2, '#').fill(14, 4, 14, 5, '#');   // R2 Hedge of Dusk
  G.fill(18, 1, 19, 4, 'W').fill(23, 2, 24, 5, 'W');
  G.fill(30, 2, 47, 4, '.').set(30, 3, 'L').set(30, 2, '#').set(30, 4, '#');    // R3 Cloud Meadow
  G.fill(48, 3, 59, 3, '.').set(48, 3, 'L').fill(49, 3, 52, 3, 'r').fill(53, 3, 55, 3, '^');   // R4 Sun-Ledge
  G.fill(60, 1, 77, 5, '.').set(60, 3, 'L').fill(60, 1, 60, 2, '#').fill(60, 4, 60, 5, '#');   // R5 First Bloom
  G.fill(62, 3, 75, 3, 'W').set(68, 3, '.').set(69, 3, '.').fill(61, 3, 61, 3, '.').set(77, 3, 'G').fill(77, 1, 77, 2, '#').fill(77, 4, 77, 5, '#').set(76,3,'.');
  LEVELS.push({ n: 1, id: 'first-light', name: 'First Light', day: 160, night: 40, startF: 0.10, rates: R(14), rows: G.rows(),
    lampNames: ['Dawn Shrine', 'Hedgegate Lamp', 'Meadow Stone', 'Ledge Lamp', 'Bloom Lamp'],
    rooms: [
      { name: 'Dawn Shrine', x0: 0, x1: 13, teaches: ['sun-shade', 'ward-wait'], uses: [], catch: 'The Spine passage is in the dawn shadow until f 0.27: wait at the Dawn Shrine (Rest) and go when the sun clears the Spine.' },
      { name: 'Hedge of Dusk', x0: 14, x1: 29, teaches: ['umbral-walls'], uses: ['sun-shade'], catch: 'Two umbral hedges cut the straight line; the walls drink 50/s and drag. Walk around them (the open ends alternate).' },
      { name: 'Cloud Meadow', x0: 30, x1: 47, teaches: ['clouds'], uses: ['ward-wait'], catch: 'A long cloud drifts toward Foto down the meadow. Let it pass over the Meadow Stone, then walk out behind it.' },
      { name: 'Sun-Ledge', x0: 48, x1: 59, teaches: ['climb'], uses: ['sun-shade', 'ward-wait'], catch: 'The climbing trunk is sunlit only in the late afternoon (f 0.58-0.85). Climbing is slow: start it in the sun.' },
      { name: 'First Bloom', x0: 60, x1: 77, teaches: [], uses: ['umbral-walls', 'clouds', 'ward-wait'], combine: true, catch: 'Two lanes split by an umbral hedge, a cloud in each lane. Read both clouds; take the clear lane and switch at the gap.' } ],
    mech: [
      { type: 'sunzone', rect: [2, 3, 12, 3], when: f => f < 0.27, kind: 'shade' },
      { type: 'cloud', lane: [31, 2, 47, 4], axis: 'x', dir: -1, from: 77, speed: 3, len: 20, period: 110, phase: 82 },
      { type: 'sunzone', rect: [53, 3, 55, 3], when: f => !(f >= 0.58 && f <= 0.85), kind: 'wall' },
      { type: 'cloud', lane: [61, 1, 77, 2], axis: 'x', dir: -1, from: 90, speed: 3, len: 14, period: 40, phase: 0 },
      { type: 'cloud', lane: [61, 4, 77, 5], axis: 'x', dir: -1, from: 90, speed: 3, len: 14, period: 40, phase: 20 } ] }); }

// ---------------------------------------------------------------- 2. The Elder Canopy
{ const G = grid(72, 7);
  G.fill(1, 3, 17, 3, '.').set(1, 3, 'S');                                   // R1 Rootlamp Ring (swaying boughs)
  G.fill(18, 3, 19, 3, '.').set(18, 3, 'L').fill(19, 1, 19, 5, '.').fill(19, 5, 30, 5, '.').fill(30, 1, 30, 5, '.').set(30, 3, 'L').fill(30, 1, 37, 1, '.').fill(37, 1, 37, 3, '.');   // R2 Elder Wall
  G.fill(38, 3, 53, 3, '.').set(38, 3, 'L').fill(42, 1, 42, 2, 'd').set(42, 1, 'a').fill(46, 3, 49, 3, '=');   // R3 Root-bell
  G.fill(54, 3, 71, 3, '.').set(54, 3, 'L').set(71, 3, 'G');                  // R4 Heartwood
  LEVELS.push({ n: 2, id: 'elder-canopy', name: 'The Elder Canopy', day: 160, night: 40, startF: 0.12, rates: R(14), rows: G.rows(),
    lampNames: ['Rootlamp', 'East Bough Lantern', 'Noon Bough Lantern', 'Root-bell Lamp', 'Heartwood Lamp'],
    swInit: [0],
    rooms: [
      { name: 'Rootlamp Ring', x0: 0, x1: 17, teaches: ['sway'], uses: [], catch: 'Three Elder boughs sway across the bridge on a 12 s rhythm; their shade is an umbral wall. Cross each one as it swings away.' },
      { name: 'The Elder Wall', x0: 18, x1: 37, teaches: ['sun-swing'], uses: ['ward-wait'], catch: 'The Elder wall shades the west bridge all morning and the east bridge all afternoon. Go up the east side, wait at the Noon Bough Lantern, cross at noon (f 0.47-0.55).' },
      { name: 'Root-bell', x0: 38, x1: 53, teaches: ['lever'], uses: ['sway'], catch: 'The Heartwood bridge is up. Ring the root-bell lever in the dappled alcove first.' },
      { name: 'Heartwood', x0: 54, x1: 71, teaches: [], uses: ['sway', 'sun-swing', 'ward-wait'], combine: true, catch: 'The afternoon Elder shadow closes the middle span from f 0.62 while two boughs keep swaying: go early and in rhythm.' } ],
    acts: { a: { sw: 0, kind: 'set', v: 1, label: 'ring the root-bell' } },
    gates: { '=': { fatal: true, open: c => c.sw[0] === 1 } },
    mech: [
      { type: 'sway', rect: [4, 3, 6, 3], axis: 'z', center: 3, amp: 2.5, width: 2.5, period: 12, phase: 0 },
      { type: 'sway', rect: [8, 3, 10, 3], axis: 'z', center: 3, amp: 2.5, width: 2.5, period: 12, phase: 2.5 },
      { type: 'sway', rect: [12, 3, 14, 3], axis: 'z', center: 3, amp: 2.5, width: 2.5, period: 12, phase: 5 },
      { type: 'sunzone', rect: [31, 1, 37, 1], when: f => f < 0.47, kind: 'wall' },
      { type: 'sunzone', rect: [20, 5, 29, 5], when: f => f > 0.55, kind: 'wall' },
      { type: 'sway', rect: [44, 3, 45, 3], axis: 'z', center: 3, amp: 2.5, width: 2, period: 10, phase: 1 },
      { type: 'sunzone', rect: [60, 3, 64, 3], when: f => f > 0.72 && f < 0.97, kind: 'wall' },
      { type: 'sway', rect: [57, 3, 58, 3], axis: 'z', center: 3, amp: 2.5, width: 2, period: 9, phase: 0 },
      { type: 'sway', rect: [67, 3, 68, 3], axis: 'z', center: 3, amp: 2.5, width: 2, period: 9, phase: 4.5 } ] }); }

// ---------------------------------------------------------------- 3. Gloamcap Hollow
{ const G = grid(74, 7);
  G.fill(1, 2, 17, 4, '.').set(1, 3, 'S').fill(1, 2, 1, 2, '#').fill(1, 4, 1, 4, '#').fill(6, 2, 7, 3, 'W').fill(11, 3, 12, 4, 'W');   // R1 Threshold
  G.fill(18, 3, 35, 3, '.').set(18, 3, 'L');                                 // R2 Tide Flats (causeway)
  G.fill(36, 3, 55, 3, 'r').set(36, 3, 'L'); for (const x of [39, 42, 45, 48, 51, 54]) G.set(x, 3, 'm');   // R3 the Gloam
  G.fill(56, 3, 73, 3, 'r').set(56, 3, 'L').set(73, 3, 'G'); for (const x of [59, 63, 67, 71]) G.set(x, 3, 'm');   // R4 Moonpool
  const stones1 = new Set([20, 24, 28, 32]), stones2 = new Set([59, 63, 67, 71]);
  LEVELS.push({ n: 3, id: 'gloamcap-hollow', name: 'Gloamcap Hollow', day: 140, night: 60, startF: 0.58, rates: R(16, { night: 12 }), rows: G.rows(),
    lampNames: ['Threshold Ward', 'Tide Stone Lamp', 'Gloam Ward', 'Moonpool Lamp'],
    rooms: [
      { name: 'Threshold Meadow', x0: 0, x1: 17, teaches: [], uses: ['clouds', 'umbral-walls'], catch: 'Reinforce: two staggered hedges and a cloud train; weave around the hedges between clouds.' },
      { name: 'Tide Flats', x0: 18, x1: 35, teaches: ['tide'], uses: [], catch: 'The dark pools in the flats and breathes in and out every 20 s. Stand on the tide-stones; cross each flat on the ebb.' },
      { name: 'The Gloam', x0: 36, x1: 55, teaches: ['night-petals'], uses: ['ward-wait'], catch: 'By day the cap-roofed Gloam is deadly. At dusk the moonpetals open: wait at the Gloam Ward, then go petal to petal at night.' },
      { name: 'Moonpool', x0: 56, x1: 73, teaches: [], uses: ['tide', 'night-petals'], combine: true, catch: 'At night the tide runs higher. Petals sit on the tide-stones; hop stone to stone on the ebb, by moonlight.' } ],
    mech: [
      { type: 'cloud', lane: [2, 2, 17, 4], axis: 'x', dir: 1, from: -6, speed: 2.5, len: 5, count: 2, gap: 16, period: 45, phase: 0 },
      { type: 'tide', rect: [19, 3, 35, 3], elev: (x) => stones1.has(x) ? 3 : 1, base: 0.8, amp: 1.2, period: 20, phase: 0, nightRise: 0.8 },
      { type: 'tide', rect: [57, 3, 72, 3], elev: (x) => stones2.has(x) ? 3 : 1, base: 0.8, amp: 1.2, period: 20, phase: 5, nightRise: 0.8 },
      { type: 'light', cells: ['m'], safe: true, when: ck => (ck.night || ck.f > 0.93) ? 'moon' : null } ] }); }   // petal safe: wins over the tide (art decision a)

// ---------------------------------------------------------------- 4. Prism Hollow
{ const G = grid(67, 11);
  G.fill(1, 5, 15, 5, 'r').set(1, 5, 'S'); for (const x of [4, 7, 10, 13]) G.set(x, 5, 'p');            // R1 Crystal Mouth (rest beat)
  G.set(16, 5, 'L').fill(17, 5, 18, 5, '.'); for (let z = 0; z < 11; z++) for (let x = 18; x <= 30; x++) if (Math.hypot(x - 24, z - 5) <= 5.6) G.set(x, z, '.');   // R2 Orrery Hall
  G.fill(30, 5, 32, 5, '.');
  G.set(33, 5, 'L').fill(34, 5, 36, 5, '.').set(35, 5, 'a').fill(36, 2, 36, 8, 'r').set(36, 5, '.').fill(37, 2, 48, 2, 'r').set(49, 2, 'E').fill(50, 2, 50, 5, 'r');   // R3 two doors
  G.fill(37, 8, 42, 8, 'r').set(43, 8, 'D').fill(44, 8, 50, 8, 'r').fill(50, 6, 50, 8, 'r').set(50, 5, '.');
  G.set(51, 5, 'L').fill(52, 5, 66, 5, '.').set(54, 5, 'b').fill(55, 5, 59, 5, 'r').set(60, 5, 'H').fill(61, 5, 65, 5, '.').set(66, 5, 'G');   // R4 Heart Prism
  const eye = (ck, a, b) => !ck.night && ck.f >= a && ck.f <= b;
  const crownGap = (t) => { const ph = ((t / 24) % 1 + 1) % 1; return !(ph % 0.5 < 0.14); };   // crown rib crosses the heart beam 2 x 3.4 s per 24 s turn
  LEVELS.push({ n: 4, id: 'prism-hollow', name: 'Prism Hollow', roofed: 'rmpEDH', day: 160, night: 40, startF: 0.12, rates: R(12), rows: G.rows(),
    lampNames: ['Prism Gate Shrine', 'Orrery Lamp', 'Beam Lamp', 'Heart Lamp'], swInit: [0, 0],
    rooms: [
      { name: 'Crystal Mouth', x0: 0, x1: 15, teaches: ['crystal-pools'], uses: [], rest: true, catch: 'Rest beat: a dim roofed hall with glowing crystal pools. Hop pool to pool; nothing moves yet.' },
      { name: 'Orrery Hall', x0: 16, x1: 32, teaches: ['rotor'], uses: [], catch: 'A crystal crown turns overhead; its two black ribs sweep wide umbral sectors across the hall (one turn per 30 s). Walk in behind a rib.' },
      { name: 'One Sunbeam, Two Doors', x0: 33, x1: 50, teaches: ['beam'], uses: ['crystal-pools'], catch: 'While the sun-eye is lit (f 0.42-0.66) the prism sends one beam: up the Long Way (lit, opens door E) or onto the east lock (opens D; the Short Way is a dark shaft). Pick one.' },
      { name: 'Heart Prism', x0: 51, x1: 66, teaches: [], uses: ['rotor', 'beam'], combine: true, catch: 'Aim the heart prism through the turning crown: door H opens only while the eye is lit and no rib crosses the beam.' } ],
    acts: { a: { sw: 0, kind: 'toggle', label: 'turn the prism' }, b: { sw: 1, kind: 'set', v: 1, label: 'aim the heart prism' } },
    gates: { E: { open: c => c.sw[0] === 0 && eye(c.ck, 0.42, 0.66) }, D: { open: c => c.sw[0] === 1 && eye(c.ck, 0.42, 0.66) },
             H: { open: c => c.sw[1] === 1 && eye(c.ck, 0.42, 0.75) && crownGap(c.t) } },
    mech: [
      { type: 'light', cells: ['p'], when: () => 'moon' },
      { type: 'rotor', cx: 24, cz: 5, r0: 1.6, r1: 5.6, arms: 2, armW: 80, period: 30, phase: 0, kind: 'wall' },
      { type: 'light', rect: [36, 2, 48, 4], when: (ck, sw) => sw[0] === 0 && eye(ck, 0.42, 0.66) ? 'sun' : null },
      { type: 'light', rect: [55, 5, 59, 5], when: (ck, sw) => sw[1] === 1 && eye(ck, 0.42, 0.75) ? 'dapple' : null } ] }); }

// ---------------------------------------------------------------- 5. Temple of the Sundial
{ const G = grid(88, 7);
  G.fill(1, 3, 15, 3, '.').set(1, 3, 'S');                                   // R1 Dawn Porch
  G.fill(16, 3, 33, 3, '.').set(16, 3, 'L');                                 // R2 Louvre Gallery
  G.fill(34, 3, 55, 3, '.').set(34, 3, 'L').set(38, 3, 'U').set(44, 3, 'V').set(47, 3, 'L').set(50, 3, 'X');   // R3 Court of Hours
  G.fill(56, 1, 71, 5, '.').set(56, 3, 'L').fill(56, 1, 56, 2, '#').fill(56, 4, 56, 5, '#').fill(58, 2, 70, 2, 'W').fill(58, 4, 70, 4, 'W');   // R4 Eclipse Court
  G.fill(72, 3, 87, 3, '.').set(72, 3, 'L').set(74, 3, 'Y').set(87, 3, 'G');  // R5 Sun Altar
  LEVELS.push({ n: 5, id: 'sundial-temple', name: 'Temple of the Sundial', day: 160, night: 40, startF: 0.16, rates: R(12), rows: G.rows(),
    lampNames: ['Dawn Porch Lamp', 'Louvre Lamp', 'Noon Shrine', 'Hour-stone Lamp', 'Eclipse Ward', 'Altar Steps Lamp'],
    eclipse: [[0.58, 0.63]], eclipseSwell: true,
    rooms: [
      { name: 'Dawn Porch', x0: 0, x1: 15, teaches: [], uses: ['sun-shade', 'ward-wait'], catch: 'Reinforce: the colonnade lies in the long dawn shadow until f 0.28. Wait at the porch lamp.' },
      { name: 'Louvre Gallery', x0: 16, x1: 33, teaches: ['shutters'], uses: [], catch: 'Stone louvres open in a wave down the gallery, one span every 2.9 s, each open 7 s of 16. Walk with the wave.' },
      { name: 'Court of Hours', x0: 34, x1: 55, teaches: ['hour-gates'], uses: ['ward-wait'], catch: 'Three hour-gates with overlapping windows (W 0.19-0.48, N 0.30-0.54, E 0.50-0.74). Wait at the Hour-stone Lamp between N and E.' },
      { name: 'Eclipse Court', x0: 56, x1: 71, teaches: ['eclipse'], uses: ['umbral-walls'], catch: 'At f 0.58-0.63 the Counter-Sun crosses the sun: the light dims and every umbral wall swells one cell, closing the lanes. Wait it out at the Eclipse Ward.' },
      { name: 'Sun Altar', x0: 72, x1: 87, teaches: [], uses: ['hour-gates', 'shutters'], combine: true, catch: 'The evening gate (f 0.70-0.86) opens onto a second louvre wave: time the gate, then walk with the wave.' } ],
    gates: { U: { open: c => !c.ck.night && c.ck.f >= 0.19 && c.ck.f <= 0.48 }, V: { open: c => !c.ck.night && c.ck.f >= 0.30 && c.ck.f <= 0.54 },
             X: { open: c => !c.ck.night && c.ck.f >= 0.50 && c.ck.f <= 0.74 }, Y: { open: c => !c.ck.night && c.ck.f >= 0.70 && c.ck.f <= 0.86 } },
    mech: [
      { type: 'sunzone', rect: [2, 3, 15, 3], when: f => f < 0.28, kind: 'shade' },
      { type: 'shutter', rect: [17, 3, 32, 3], segs: [[17, 20], [21, 24], [25, 28], [29, 32]], period: 16, open: 7, step: 2.86, phase: 0 },
      { type: 'shutter', rect: [75, 3, 86, 3], segs: [[75, 78], [79, 82], [83, 86]], period: 12, open: 6, step: 2.86, phase: 0 } ] }); }

// ---------------------------------------------------------------- 6. The Hourpipe Gallery
{ const G = grid(74, 7);
  G.fill(1, 3, 19, 3, 'r').set(1, 3, 'S');                                   // R1 Gallery Mouth (marching pools)
  G.fill(20, 1, 37, 5, '.').set(20, 3, 'L').fill(20, 1, 20, 2, '#').fill(20, 4, 20, 5, '#').set(23, 1, 'a').set(27, 5, 'b').set(31, 1, 'c');   // R2 Terrace of Two Suns
  G.fill(38, 3, 57, 3, 'r').set(38, 3, 'L');                                 // R3 Pools and Front
  G.fill(58, 3, 73, 3, 'r').set(58, 3, 'L').fill(64, 3, 71, 3, '.').set(73, 3, 'G');   // R4 Amber Heart
  const pools = [[4, 6, 0.20], [9, 11, 0.26], [14, 16, 0.32], [41, 43, 0.54], [46, 48, 0.60], [51, 53, 0.66], [61, 63, 0.72]];
  LEVELS.push({ n: 6, id: 'hourpipe-gallery', name: 'The Hourpipe Gallery', day: 160, night: 40, startF: 0.18, rates: R(14), rows: G.rows(),
    lampNames: ['Gallery Mouth Lamp', 'Terrace Lamp', 'Pipe-Front Lamp', 'Amber Steps Lamp'], swInit: [0, 0, 0],
    rooms: [
      { name: 'Gallery Mouth', x0: 0, x1: 19, teaches: ['marching-pools'], uses: [], catch: 'Three sun-pipes pour pools one after another (f 0.20, 0.26, 0.32; each 0.12 long). March with the light.' },
      { name: 'Terrace of the Two Suns', x0: 20, x1: 37, teaches: ['tug-front', 'braziers'], uses: [], catch: 'The Counter-Sun holds the far terrace: its front surges and ebbs every 24 s. Each sun-brazier lit wins ground for good. Light them in order on the ebb.' },
      { name: 'Pools and Front', x0: 38, x1: 57, teaches: [], uses: ['marching-pools', 'tug-front'], combine: true, catch: 'Pools march east while the dark front lunges in from behind: leave with the first pool, not before.' },
      { name: 'Amber Heart', x0: 58, x1: 73, teaches: [], uses: ['marching-pools', 'shutters', 'tug-front'], combine: true, catch: 'Last pool, then a louvre wave into the Amber Heart; the front still breathes behind you.' } ],
    acts: { a: { sw: 0, kind: 'set', v: 1, label: 'light brazier 1' }, b: { sw: 1, kind: 'set', v: 1, label: 'light brazier 2' }, c: { sw: 2, kind: 'set', v: 1, label: 'light brazier 3' } },
    mech: [
      ...pools.map(([a, b, f0]) => ({ type: 'light', rect: [a, 3, b, 3], when: ck => !ck.night && ck.f >= f0 && ck.f <= f0 + 0.12 ? 'sun' : null })),
      { type: 'front', rect: [21, 1, 37, 5], axis: 'x', dir: -1, base: sw => 12 - 5.34 * (sw[0] + sw[1] + sw[2]), amp: 4, period: 24, phase: 0 },
      { type: 'front', rect: [39, 3, 57, 3], axis: 'x', dir: 1, base: () => 0, amp: 6, period: 24, phase: 0 },
      { type: 'front', rect: [59, 3, 73, 3], axis: 'x', dir: 1, base: () => -2, amp: 4, period: 24, phase: 0 },
      { type: 'shutter', rect: [64, 3, 71, 3], segs: [[64, 67], [68, 71]], period: 14, open: 7, step: 2.86, phase: 0 } ] }); }

// ---------------------------------------------------------------- 7. The Drifting Isles
{ const G = grid(74, 7);
  G.fill(1, 3, 7, 3, '.').set(1, 3, 'S').set(7, 2, '.').fill(8, 3, 12, 3, '=').fill(13, 3, 17, 3, '.');   // R1 Skyhearth
  G.fill(18, 3, 35, 3, '.').set(18, 3, 'L').fill(22, 3, 23, 3, '1').fill(24, 3, 25, 3, '2').fill(26, 3, 27, 3, '3');   // R2 Drift
  G.fill(36, 3, 53, 3, '.').set(36, 3, 'L').set(43, 2, '.').fill(44, 3, 49, 3, '+');   // R3 Fin Lee
  G.fill(54, 5, 73, 5, '.').fill(54, 3, 54, 5, '.').set(54, 3, 'L').fill(73, 3, 73, 5, '.').set(73, 3, 'G');   // R4 Mirror Storm (row 1 is open sky: the white cloud sails there)
  for (const x of [59, 64, 68]) G.fill(x, 3, x, 4, '.');   // lee pockets in the cliff
  const islet = (ph) => c => Math.sin(2 * Math.PI * (c.t + ph) / 12) > -0.3;
  LEVELS.push({ n: 7, id: 'drifting-isles', name: 'The Drifting Isles', day: 160, night: 40, startF: 0.12, rates: R(16), rows: G.rows(),
    lampNames: ['Skyhearth', 'Drift Lamp', 'Fin Lee Lamp', 'Storm Lamp'],
    rooms: [
      { name: 'Skyhearth', x0: 0, x1: 17, teaches: ['light-bridge'], uses: ['clouds'], catch: 'The bridge lives while its anchor is in sun; a cloud crossing the anchor fades it. Cross right after the cloud clears the anchor.' },
      { name: 'Drift', x0: 18, x1: 35, teaches: ['drift-isles'], uses: [], catch: 'Three islets drift in and out of the gap in a slow wave (12 s); a black-stone isle slides overhead beyond. Step on as each islet arrives.' },
      { name: 'Fin Lee', x0: 36, x1: 53, teaches: [], uses: ['light-bridge', 'clouds', 'ward-wait'], catch: 'The long bridge anchor sits under a cloud train; wait at the Fin Lee Lamp for the gap.' },
      { name: 'Mirror Storm', x0: 54, x1: 73, teaches: ['mirror-cloud'], uses: ['clouds'], combine: true, catch: 'The white cloud sails east over the open sky; its black twin mirrors it, crawling west along the only ledge, and its shade is a wall. Read the white to know where the black will be, and duck into a cliff pocket while it passes.' } ],
    gates: { '=': { fatal: true, open: c => c.lightAt(7, 2) === 'sun' }, '+': { fatal: true, open: c => c.lightAt(43, 2) === 'sun' },
             '1': { fatal: true, open: islet(0) }, '2': { fatal: true, open: islet(-2) }, '3': { fatal: true, open: islet(-4) } },
    mech: [
      { type: 'cloud', lane: [2, 1, 9, 2], axis: 'x', dir: 1, from: -9, speed: 3, len: 8, period: 30, phase: 0 },
      { type: 'cloud', lane: [28, 3, 35, 3], axis: 'x', dir: -1, from: 40, speed: 2, len: 2, period: 22, phase: 0, kind: 'wall' },
      { type: 'cloud', lane: [37, 1, 53, 3], axis: 'x', dir: 1, from: 30, speed: 3, len: 7, count: 2, gap: 14, period: 40, phase: 0 },
      { type: 'cloud', lane: [55, 1, 72, 1], axis: 'x', dir: 1, from: 46, speed: 3, len: 8, period: 30, phase: 0 },
      { type: 'mirror', of: 3, axis: 'x', about: 63.5, lane: [55, 5, 72, 5] } ] }); }

// ---------------------------------------------------------------- 8. The Rimeglass Crevasse
{ const G = grid(78, 11);
  G.fill(1, 2, 19, 8, '.').set(1, 5, 'S'); for (const [x, z] of [[4, 4], [9, 4], [14, 4], [18, 4], [7, 7], [12, 7], [16, 2]]) G.set(x, z, '#');   // R1 Mirror Shelf (gaze)
  for (let z = 2; z <= 8; z++) if (z !== 5) G.set(1, z, '#');
  G.fill(20, 5, 39, 5, '.').set(20, 5, 'L').set(23, 5, 'a').fill(28, 5, 33, 5, '=');   // R2 Beam and Bridge
  G.fill(40, 3, 59, 7, '.').set(40, 5, 'L').fill(40, 3, 40, 4, '#').fill(40, 6, 40, 7, '#').set(44, 3, 'b').set(48, 7, 'c').set(52, 3, 'd').set(48, 5, 'L');   // R3 Tug at the Rim
  G.fill(60, 3, 77, 7, '.').set(60, 5, 'L').fill(60, 3, 60, 4, '#').fill(60, 6, 60, 7, '#').fill(62, 4, 75, 4, 'W').fill(62, 6, 75, 6, 'W').set(77, 5, 'G').fill(77, 3, 77, 4, '#').fill(77, 6, 77, 7, '#');   // R4 Rime Lantern
  LEVELS.push({ n: 8, id: 'rimeglass-crevasse', name: 'The Rimeglass Crevasse', day: 160, night: 40, startF: 0.12, rates: R(16), rows: G.rows(),
    lampNames: ['Rime Gate Lamp', 'Mid-Shelf Lamp', 'Rim Lamp', 'Brazier Ring Lamp', 'Lantern Steps Lamp'], swInit: [0, 0, 0, 0],
    eclipse: [[0.53, 0.57]], eclipseSwell: true,
    rooms: [
      { name: 'Mirror Shelf', x0: 0, x1: 19, teaches: ['gaze'], uses: [], catch: "The Counter-Sun's gaze sweeps back and forth across the ice shelf on an 18 s cycle, a wall of dark. Ice pillars throw a lee: move pillar to pillar between sweeps." },
      { name: 'Beam and Bridge', x0: 20, x1: 39, teaches: [], uses: ['beam', 'light-bridge', 'gaze'], combine: true, catch: 'Set it now, it fires later: turn the prism toward the bridge anchor, and the bridge lives while the sun-eye is lit (f 0.30-0.55).' },
      { name: 'Tug at the Rim', x0: 40, x1: 59, teaches: [], uses: ['tug-front', 'braziers', 'gaze'], combine: true, catch: 'The front holds the rim and the gaze still sweeps. Light the three braziers on the ebb, using pillars and timing.' },
      { name: 'Rime Lantern', x0: 60, x1: 77, teaches: [], uses: ['eclipse', 'umbral-walls', 'tug-front'], combine: true, catch: 'Finale: the pulsing front has a catch at any arrival; the last eclipse (f 0.53-0.57) still swells the lanes and surges the front. Reach the Lantern before the peak, or ride it out at the steps.' } ],
    acts: { a: { sw: 0, kind: 'set', v: 1, label: 'turn the prism to the anchor' }, b: { sw: 1, kind: 'set', v: 1, label: 'light brazier 1' }, c: { sw: 2, kind: 'set', v: 1, label: 'light brazier 2' }, d: { sw: 3, kind: 'set', v: 1, label: 'light brazier 3' } },
    gates: { '=': { fatal: true, open: c => c.sw[0] === 1 && !c.ck.night && c.ck.f >= 0.30 && c.ck.f <= 0.55 } },
    mech: [
      { type: 'gaze', cx: 10, cz: -8, r0: 0, r1: 40, arms: 1, armW: 40, period: 18, phase: 0, swing: { center: 90, amp: 44 }, rect: [2, 2, 19, 8] },
      { type: 'gaze', cx: 30, cz: -8, r0: 0, r1: 40, arms: 1, armW: 22, period: 14, phase: 4, swing: { center: 90, amp: 40 }, rect: [21, 5, 27, 5] },
      { type: 'front', rect: [41, 3, 59, 7], axis: 'x', dir: -1, base: sw => 13 - 6 * (sw[1] + sw[2] + sw[3]), amp: 4, period: 24, phase: 0 },
      { type: 'gaze', cx: 50, cz: -8, r0: 0, r1: 40, arms: 1, armW: 22, period: 16, phase: 0, swing: { center: 90, amp: 40 }, rect: [41, 3, 59, 7] },
      { type: 'front', rect: [61, 3, 76, 7], axis: 'x', dir: 1, base: () => 0, amp: 8, period: 28, phase: 0, eclipsePush: 6 } ] }); }
