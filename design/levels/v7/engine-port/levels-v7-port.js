// Lumen v7 draft levels authored against the v7-engine schema (docs/MOVERS.md on v7-engine @ 03f6f5d).
// Level Designer draft, served from a local lab copy; NOT part of the v7-engine branch.
// Room chains come from design/levels/v7/sim/levels-v7.mjs (1 harness cell = 4 m). Harness x (along the level) becomes local
// +z (north); harness rows become local x (the middle row is x 0). East is +x: the good sun rises at +x and sets at -x.
//
// Engine stubs used here (see worklists/v7-coder.md "engine gaps" for the real features these stand in for):
//  - ZONE: an invisible occluder box (kind 'occluder', y 0..1.4 m) that encloses Foto's exposure samples, so the cells it
//    covers read as shade (open-shade drain x drainMul, not the 50/s umbral-wall drain). Moved by keys/path/orbit motion.
//  - FLAG: a tiny hidden 'mesh' mover whose keyed y (0 = off, 1 = on) carries a time/switch state that def.light and nav
//    gates read through w.v7.at(id), so solver and live play agree.
//  - Light cells (crystal pools, moonpetals, beam-lit halls, sun-pipe pools) use def.light (exposure 0.75 = sun, 0.45 = dapple).
const CELL = 4, OFF = -60;
const ZONE_H = 1.4;

// keys that are "on" during day-fraction windows, over the whole cycle (period 'cycle')
function cycleKeys(day, night, wins, onP, offP, eps = 0.003) {
  const C = day + night, ks = [{ at: 0, p: offP }];
  const ws = wins.map(([a, b]) => [a * day / C, b * day / C]).sort((x, y) => x[0] - y[0]);
  for (const [A, B] of ws) { const a0 = Math.max(ks[ks.length - 1].at + 1e-4, A - eps); ks.push({ at: a0, p: offP }, { at: Math.max(a0 + 1e-4, A), p: onP }, { at: B, p: onP }, { at: Math.min(0.9999, B + eps), p: offP }); }
  ks.push({ at: 1, p: offP });
  if (ws.length && ws[0][0] <= 0) { ks.splice(0, 3, { at: 0, p: onP }); }
  return { type: 'keys', period: 'cycle', unit: 'f', mode: 'loop', keys: ks };
}
// keys "on" for u in [u0, u1) of a short period (seconds); u0 may be > u1 (wraps)
function pulseKeys(period, u0, u1, onP, offP, phase = 0, eps = 0.01) {
  const n = x => ((x % 1) + 1) % 1; let a = n(u0), b = n(u1);
  let ks;
  if (a < b) ks = [{ at: 0, p: offP }, { at: Math.max(0.0001, a - eps), p: offP }, { at: a, p: onP }, { at: b, p: onP }, { at: Math.min(0.9999, b + eps), p: offP }, { at: 1, p: offP }];
  else ks = [{ at: 0, p: onP }, { at: b, p: onP }, { at: Math.min(b + eps, a - 1e-4), p: offP }, { at: Math.max(b + eps + 1e-4, a - eps), p: offP }, { at: a, p: onP }, { at: 1, p: onP }];
  return { type: 'keys', period, unit: 'f', mode: 'loop', phase: n(phase), keys: ks };
}

function makeLevel(spec) {
  const rows = spec.rows.slice(), NX = rows[0].length, NZ = rows.length, zc = (NZ - 1) / 2;
  const [OX, OZ] = spec.origin, day = spec.day, night = spec.night;
  const lx = cz => (cz - zc) * CELL, lz = cx => cx * CELL;
  const at = (cx, cz) => (cz >= 0 && cz < NZ && cx >= 0 && cx < NX) ? rows[cz][cx] : '#';
  const walk = c => c !== '#' && c !== 'W';
  const pit = c => (spec.pitChars || '').includes(c);
  const gates = spec.gates || {}, acts = spec.acts || {};
  // local box for a harness cell rect [x0, z0, x1, z1]
  const rectBox = ([x0, z0, x1, z1]) => ({ x: (lx(z0) + lx(z1)) / 2, z: (lz(x0) + lz(x1)) / 2, w: (z1 - z0 + 1) * CELL, d: (x1 - x0 + 1) * CELL });
  const movers = [];
  let H; H = {   // helpers handed to the spec's mech() builder
    day, night, lx, lz, rectBox, CELL,
    windows: (wins, onP, offP) => cycleKeys(day, night, wins, onP, offP),
    pulse: pulseKeys,
    // a shade zone over a cell rect, present during day-fraction windows (or always), optional switch trigger
    zone(id, rect, o = {}) { const b = rectBox(rect), on = [b.x + (o.dx || 0), 0, b.z + (o.dz || 0)], off = [b.x, OFF, b.z];
      const motion = o.motion ? o.motion(on, off, b) : o.windows ? cycleKeys(day, night, o.windows, on, off) : o.pulse ? pulseKeys(o.pulse.period, o.pulse.u0, o.pulse.u1, on, off, o.pulse.phase || 0) : { type: 'static', p: on };
      if (o.trigger) motion.trigger = o.trigger;
      movers.push({ id, motion, target: { kind: 'occluder', shape: 'box', size: [(o.w ?? b.w), ZONE_H, (o.d ?? b.d)], t: o.t ?? 0 } }); },
    // a switch-held shade zone: present while trigger is active (keys on a clamp clock so it never blinks), gone (underground) while off
    held(id, rect, trigger, o = {}) { const b = rectBox(rect), on = [b.x, 0, b.z], off = [b.x, OFF, b.z];
      movers.push({ id, motion: { type: 'keys', period: 1e9, phase: 0.5, unit: 'f', mode: 'clamp', keys: [{ at: 0, p: off }, { at: 0.1, p: on }, { at: 1, p: on }], trigger }, target: { kind: 'occluder', shape: 'box', size: [b.w, ZONE_H, b.d], t: o.t ?? 0 } }); },
    // a front over rect [x0, z0, x1, z1] (harness 'front'): cell column d (counted from x0 for dir +1, from x1 for dir -1) is shade
    // while d < reach, reach = B + amp (0.5 + 0.5 sin(2 pi t / period)). bands: [{ B, Bnext, sw }] give one band per brazier
    // (band k = columns Bnext <= d < B, held while brazier k is unlit, breathing columns B <= d < B + amp); no bands = one fixed B.
    front(id, [x0, z0, x1, z1], dir, bands, amp, period) { const len = x1 - x0 + 1, col = d => dir > 0 ? x0 + d : x1 - d;
      bands.forEach(({ B, Bnext = -1e9, sw }, k) => { const trig = sw === undefined ? undefined : { sw, on: 0, rest: 0 };
        const dA = Math.max(0, Math.ceil(Bnext)), dB = Math.min(len - 1, Math.ceil(B) - 1);
        if (dB >= dA) { const r = [Math.min(col(dA), col(dB)), z0, Math.max(col(dA), col(dB)), z1]; if (trig) H.held(`${id}${k}s`, r, trig); else H.zone(`${id}${k}s`, r); }
        for (let d = Math.max(0, Math.ceil(B)); d < Math.min(len, Math.ceil(B + amp)); d++) { const s0 = 2 * (d - B) / amp - 1; if (s0 >= 1) continue; if (s0 <= -0.95) { const r = [col(d), z0, col(d), z1]; if (trig) H.held(`${id}${k}h${d}`, r, trig); else H.zone(`${id}${k}h${d}`, r); continue; } const a = Math.asin(Math.max(-1, s0)) / (2 * Math.PI);
          H.zone(`${id}${k}p${d}`, [col(d), z0, col(d), z1], { pulse: { period, u0: a, u1: 0.5 - a }, trigger: trig ? { ...trig, rest: 0.75 } : undefined }); } }); },
    flag(id, motion, trigger) { if (trigger) motion.trigger = trigger; movers.push({ id, motion, target: { kind: 'mesh', shape: 'box', size: [0.01, 0.01, 0.01], cast: false, receive: false } }); },
    mover(m) { movers.push(m); },
  };
  if (spec.mech) spec.mech(H);
  // art decision (b): where a lamp ring (4.5 m around the post, 1.5 m east of its cell centre) overlaps a wall band, the lamp wins:
  // W cells whose footprint reaches into a ring are not built (the wall is cut at the ring)
  const lampPos = []; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if ('SL'.includes(at(cx, cz))) lampPos.push([lx(cz) + 1.5, lz(cx)]);
  const inRing = (cx, cz) => lampPos.some(([x, z]) => Math.hypot(Math.max(0, Math.abs(x - lx(cz)) - CELL / 2), Math.max(0, Math.abs(z - lz(cx)) - CELL / 2)) < 4.5);
  const cutW = []; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (at(cx, cz) === 'W' && inRing(cx, cz)) { cutW.push([cx, cz]); rows[cz] = rows[cz].slice(0, cx) + '.' + rows[cz].slice(cx + 1); }   // cut cells become floor
  const rects = [];
  for (let cx = 0; cx < NX; cx++) { let z0 = -1; for (let cz = 0; cz <= NZ; cz++) { const w = at(cx, cz) === 'W'; if (w && z0 < 0) z0 = cz; if (!w && z0 >= 0) { rects.push([(lx(z0) + lx(cz - 1)) / 2, lz(cx), (cz - z0) * CELL, CELL]); z0 = -1; } } }
  const lampCells = []; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if ('SL'.includes(at(cx, cz))) lampCells.push([cx, cz, at(cx, cz)]);
  const startCell = lampCells.find(c => c[2] === 'S');
  let goalCell = null; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (at(cx, cz) === 'G') goalCell = [cx, cz];
  const toCell = p => [Math.round((p.z - OZ) / CELL), Math.round((p.x - OX) / CELL + zc)];
  const def = {
    id: spec.id, name: spec.name, sub: spec.sub || 'Level Designer draft on the v7 engine', goalName: spec.goalName, intro: spec.intro, outro: spec.outro,
    origin: [OX, OZ], day, night, startF: spec.startF, floorY: -12, killY: -6,
    rules: spec.rules, drainMul: spec.drainMul, theme: spec.theme || { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.55, fogNear: 70, fogFar: 260, hemi: 1.0, sun: 1.1 },
    startLamp: { x: lx(startCell[1]) + 1.5, z: lz(startCell[0]), y: 0, kind: 'shrine', name: spec.lampNames[0], face: 0, offset: [-1.5, 0] },
    walls: [...(rects.length ? [{ height: spec.wallH ?? 3.6, thick: CELL, color: 0x3a3448, rects }] : []), ...(spec.extraWalls || [])],
    movers, suns: spec.suns, marks: spec.marks, cutW,
    swInit: () => (spec.swInit || []).slice(),
    light: spec.light ? (w, K, p) => { const [cx, cz] = toCell(p); return spec.light(w, K, cx, cz, at(cx, cz), p, (x, z) => Math.hypot(p.x - OX - lx(z), p.z - OZ - lz(x))); } : undefined,
    build(K, w) {
      const { THREE } = K;
      w.bounds = [OX - (NZ / 2 + 2) * CELL, OX + (NZ / 2 + 2) * CELL, OZ - 2 * CELL, OZ + (NX + 2) * CELL];
      w.floorSurface = 'grass';
      const floorMat = new THREE.MeshStandardMaterial({ color: spec.floorColor ?? 0xb8c89a, roughness: 0.95, map: K.dreamTex('stone', 8), normalMap: K.dreamNormal('stone', 8, 3) });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 });
      const solidFloor = c => walk(c) && !pit(c);
      for (let cz = 0; cz < NZ; cz++) { let x0 = -1; for (let cx = 0; cx <= NX; cx++) { const ok = solidFloor(at(cx, cz)); if (ok && x0 < 0) x0 = cx; if (!ok && x0 >= 0) { K.box(OX + lx(cz), -2, OZ + (lz(x0) + lz(cx - 1)) / 2, CELL, 2, (cx - x0) * CELL, floorMat, 0, { occlude: false, surface: 'grass' }); x0 = -1; } } }
      for (const [x, z, wd, d] of rects) K.box(OX + x, -2, OZ + z, wd, 2, d, floorMat, 0, { occlude: false });
      // roofed cells: 'slab' = a real roof (+ side walls) that the sun can get under; 'zone' = an enclosing occluder (always shade) under a visual roof
      const roofChars = spec.roofChars ?? 'r^';
      for (let cz = 0; cz < NZ; cz++) { let x0 = -1; for (let cx = 0; cx <= NX; cx++) { const ok = roofChars.includes(at(cx, cz)); if (ok && x0 < 0) x0 = cx; if (!ok && x0 >= 0) { const zm = OZ + (lz(x0) + lz(cx - 1)) / 2, len = (cx - x0) * CELL;
        if (spec.roofMode === 'slab') { K.box(OX + lx(cz), 3.4, zm, CELL + 2, 0.6, len, roofMat, 0, {}); for (const sd of (spec.tunnelOpenWest ? [1] : [-1, 1])) if (at(x0, cz + sd) === '#') K.box(OX + lx(cz) + sd * (CELL / 2 + 0.4), 0, zm, 0.8, 3.4, len, roofMat, 0, {}); }
        else { K.box(OX + lx(cz), 3.4, zm, CELL + 1, 0.4, len, roofMat, 0, { collide: false, occlude: false }); K.colBox(OX + lx(cz), 0, zm, CELL, ZONE_H, len, 0, { collide: false, t: 0 }); }
        x0 = -1; } } }
      // dapple cells: an enclosing occluder that lets 45 % through
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (at(cx, cz) === 'd' || (spec.dappleChars || '').includes(at(cx, cz))) K.colBox(OX + lx(cz), 0, OZ + lz(cx), CELL, ZONE_H, CELL, 0, { collide: false, t: 0.45 });
      lampCells.filter(c => c[2] === 'L').forEach((c, i) => { K.lamp(OX + lx(c[1]) + 1.5, 0, OZ + lz(c[0]), 'post', spec.lampNames[i + 1]); });
      if (spec.extraBuild) spec.extraBuild(K, w, { OX, OZ, lx, lz, floorMat, roofMat, CELL });
      const g = new THREE.Group(); g.position.set(OX + lx(goalCell[1]), 0, OZ + lz(goalCell[0])); w.group.add(g);
      const pm = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffc860, emissiveIntensity: 1.6 });
      const bloom = new THREE.Group(); bloom.position.y = 1.8; g.add(bloom);
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm); p.scale.set(0.5, 0.16, 1.1); const a = i / 6 * Math.PI * 2; p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55); p.rotation.y = a; bloom.add(p); }
      w.bloom = bloom; w.goal = { x: OX + lx(goalCell[1]), y: 0, z: OZ + lz(goalCell[0]), r: 3.0 };
      // live interactables for act cells
      w.inter = w.inter || [];
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) { const a = acts[at(cx, cz)]; if (!a) continue;
        w.inter.push({ pos: new K.V3(OX + lx(cz), 0, OZ + lz(cx)), r: 2.2, sfx: 'lever', label: () => a.label, use: () => { w.sw[a.sw] = a.kind === 'toggle' ? 1 - w.sw[a.sw] : 1; }, say: () => a.say || '' }); }
      const nodes = [], edges = [], id = {};
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (walk(at(cx, cz))) { const nm = `${cx},${cz}`; id[nm] = nodes.length; const n = { name: nm, p: [OX + lx(cz), 0, OZ + lz(cx)] }; const a = acts[at(cx, cz)]; if (a) n.act = { sw: a.sw, kind: 'toggle', label: a.label }; nodes.push(n); }
      const E = (a, b) => { const ca = at(...a), cb = at(...b); const gs = [gates[ca], gates[cb]].filter(Boolean); const e = { a: id[`${a[0]},${a[1]}`], b: id[`${b[0]},${b[1]}`], kind: 'walk' };
        if (gs.length) { e.gate = (w2, sw) => gs.every(gt => gt.open(w2, sw, K)); e.gateAll = true; e.gateName = gs.map(g2 => g2.name).join(' + '); } edges.push(e); };
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (walk(at(cx, cz))) { if (walk(at(cx + 1, cz))) E([cx, cz], [cx + 1, cz]); if (walk(at(cx, cz + 1))) E([cx, cz], [cx, cz + 1]); }
      w.nav = { nodes, edges, start: id[`${startCell[0]},${startCell[1]}`], goal: id[`${goalCell[0]},${goalCell[1]}`], id };
      w.sw = def.swInit();
    },
    reset(w) { w.sw = def.swInit(); }, apply() {},
    tick(w, K, dt) { if (w.bloom) w.bloom.rotation.y += dt * 0.6; if (spec.tick) spec.tick(w, K, dt); },
  };
  return def;
}
const flagOn = (w, id) => { const a = w.v7 && w.v7.at(id); return !!a && a.p[1] > -0.5; };   // flags sit at y 0 (on) or OFF (off)
const doorOpen = (w, id) => { const a = w.v7 && w.v7.at(id); return !!a && a.p[1] < -1; };   // door walls drop below ground when open
const platUp = (w, id) => { const a = w.v7 && w.v7.at(id); return !!a && a.p[1] > -1.5; };   // a platform at walking height (not sunk)
const R = (shade, extra = {}) => ({ shade, night: shade, dapple: 3, sun: 30, ...extra });

// ================================================================ L1 First Light (unchanged from a12898b)
const L1_ROWS = [
  '##############################################################################',
  '###############...WW..........###############################................#',
  '###############...WW...WW.....#.................#############................#',
  '#S............L...WW...WW.....L.................Lrrrr^^^....L.WWWWWW..WWWWWW.G',
  '###############...WW...WW.....#.................#############................#',
  '###############........WW.....###############################................#',
  '##############################################################################'];
function firstLight(id, drainMul, spineH = 3) {
  return makeLevel({
    id, name: `v7 First Light (drainMul ${drainMul})`, goalName: 'First Bloom',
    intro: 'Wait at the <b>Dawn Shrine</b> until the sun clears the Spine, walk around the dusk hedges, let the cloud pass, wait for the evening sun into the tunnel, and read the two cloud lanes.',
    outro: 'Foto reached the First Bloom.', origin: [12000, 0], day: 160, night: 40, startF: 0.10, rules: R(14), drainMul,
    rows: L1_ROWS, roofMode: 'slab', tunnelOpenWest: true, lampNames: ['Dawn Shrine', 'Hedgegate Lamp', 'Meadow Stone', 'Ledge Lamp', 'Bloom Lamp'],
    extraWalls: [{ height: spineH, thick: 2, color: 0x8a8070, segments: [[3.2, 6, 3.2, 54]] }],
    mech: H => {
      H.mover({ id: 'meadowCloudA', motion: { type: 'path', points: [[0, 9, 196], [0, 9, 96]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } });
      H.mover({ id: 'meadowCloudB', motion: { type: 'path', points: [[0, 9, 210], [0, 9, 110]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } });
      H.mover({ id: 'bloomWest', motion: { type: 'path', points: [[-7, 9, 316], [-7, 9, 236]], period: 27, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } });
      H.mover({ id: 'bloomEast', motion: { type: 'path', points: [[7, 9, 316], [7, 9, 236]], period: 27, phase: 0.5, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } });
    },
  });
}

// ================================================================ L2 The Elder Canopy
const L2_ROWS = [
  '########################################################################',
  '###################.##########........####a#############################',
  '###################.##########.######.####d#############################',
  '#S................L.##########L######.L.......====....L................G',
  '###################.##########.#########################################',
  '###################............#########################################',
  '########################################################################'];
function elderCanopy(id, o = {}) {
  const dm = o.drainMul ?? 1.5;
  return makeLevel({
    id, name: `v7 The Elder Canopy (drainMul ${dm})`, goalName: 'Heartwood Bloom', outro: 'Foto reached the Heartwood.',
    intro: 'Cross each swaying bough as it swings away. Go up the east span, wait at the Noon Bough Lantern, ring the root-bell, then cross the Heartwood early and in rhythm.',
    origin: [14000, 0], day: 160, night: 40, startF: 0.12, rules: R(14), drainMul: dm, rows: L2_ROWS, pitChars: '=', roofMode: 'zone',
    lampNames: ['Rootlamp', 'East Bough Lantern', 'Noon Bough Lantern', 'Root-bell Lamp', 'Heartwood Lamp'], swInit: [0],
    acts: { a: { sw: 0, kind: 'set', label: 'ring the root-bell', say: 'A deep bell tolls; the Heartwood bridge lowers.' } },
    gates: { '=': { name: 'Heartwood bridge', open: (w, sw) => !!sw[0] } },
    mech: H => {
      // swaying boughs: shade bands that swing across the walkway (local x) on a 12 s pingpong
      const sway = (id2, x0, x1, amp, width, period, phase) => H.zone(id2, [x0, 3, x1, 3], { w: width * CELL, motion: (on, off) => ({ type: 'path', points: [[-amp * CELL, 0, on[2]], [amp * CELL, 0, on[2]]], period, phase, mode: 'pingpong', ease: 'smooth' }) });
      const sw0 = o.sway || { amp: 2.5, width: 2.5, period: 12 };
      sway('boughA', 4, 6, sw0.amp, sw0.width, sw0.period, 0); sway('boughB', 8, 10, sw0.amp, sw0.width, sw0.period, 0.21); sway('boughC', 12, 14, sw0.amp, sw0.width, sw0.period, 0.42);
      // the Elder trunk's shadow: west span shaded until noon, east span from f 0.55 (stub for the real trunk geometry)
      H.zone('elderMorning', [31, 1, 37, 1], { windows: [[0, 0.47]] });
      H.zone('elderAfternoon', [20, 5, 29, 5], { windows: [[0.55, 1.0]] });
      sway('boughBell', 44, 45, 2.5, 2, 10, 0.1);
      H.zone('heartShadow', [60, 3, 64, 3], { windows: [[o.heartF ?? 0.72, 0.97]] });
      sway('boughH1', 57, 58, 2.5, 2, 9, 0); sway('boughH2', 67, 68, 2.5, 2, 9, 0.5);
      // the Heartwood bridge: a platform that lowers when the root-bell rings
      const b = H.rectBox([46, 3, 49, 3]);
      H.mover({ id: 'heartBridge', motion: { type: 'keys', period: 1e9, phase: 0.5, unit: 'f', mode: 'clamp', keys: [{ at: 0, p: [b.x, -8, b.z] }, { at: 0.1, p: [b.x, -0.5, b.z] }, { at: 1, p: [b.x, -0.5, b.z] }], trigger: { sw: 0, on: 1, rest: 0 } }, target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0x8a6a48 } });
    },
  });
}

// ================================================================ L3 Gloamcap Hollow
const L3_ROWS = [
  '##########################################################################',
  '##########################################################################',
  '##....WW..........########################################################',
  '#S....WW...WW.....L.................LrrmrrmrrmrrmrrmrrmrLrrmrrrmrrrmrrrmrG',
  '##.........WW.....########################################################',
  '##########################################################################',
  '##########################################################################'];
const PETAL_L3 = new Set([39, 42, 45, 48, 51, 54, 59, 63, 67, 71]);
function gloamcap(id, o = {}) {
  const dm = o.drainMul ?? 1.5;
  return makeLevel({
    id, name: `v7 Gloamcap Hollow (drainMul ${dm})`, goalName: 'Moonpool Bloom', outro: 'Foto crossed the Moonpool by moonlight.',
    intro: 'Weave around the hedges between clouds. Stand on the tide-stones and cross each flat on the ebb. At dusk the moonpetals open: go petal to petal.',
    origin: [16000, 0], day: 140, night: 60, startF: 0.58, rules: R(16, { night: 12 }), drainMul: dm, rows: L3_ROWS, roofMode: 'zone',
    lampNames: ['Threshold Ward', 'Tide Stone Lamp', 'Gloam Ward', 'Moonpool Lamp'],
    // moonpetals glow at night (and at the very end of the day): exposure 0.75 on the petal cell
    // art decision (a)/(c): inside a petal's 3 m safe radius (crisp edge) the petal wins over the tide (def.light is maxed with the sun)
    light: (w, K, cx, cz, c, p, dist) => { if (K.sunDir.y >= 0.2) return 0; for (const x of [cx - 1, cx, cx + 1]) if (PETAL_L3.has(x) && dist(x, 3) <= 3.0) return 0.75; return 0; },
    mech: H => {
      for (const [i, ph] of [[0, 0], [1, 0.45]]) H.mover({ id: 'thrCloud' + i, motion: { type: 'path', points: [[0, 9, -20], [0, 9, 90]], period: 45, phase: ph, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } });
      // the tide: dark water over the flats (not the stones), in and out every 20 s; in the Moonpool (always crossed at night) it runs higher
      const flats = (x0, x1, stones) => { const runs = []; let a = -1; for (let x = x0; x <= x1 + 1; x++) { const f = x <= x1 && !stones.has(x); if (f && a < 0) a = x; if (!f && a >= 0) { runs.push([a, x - 1]); a = -1; } } return runs; };
      const u = Math.asin(0.167) / (2 * Math.PI);   // tide over a flat (elev 1) when 0.8 + 1.2 sin > 1
      flats(19, 35, new Set([20, 24, 28, 32])).forEach(([a, b], i) => H.zone('tide1_' + i, [a, 3, b, 3], { pulse: { period: 20, u0: u, u1: 0.5 - u, phase: 0 } }));
      const un = Math.asin(-0.5) / (2 * Math.PI);   // night: 1.6 + 1.2 sin > 1
      flats(57, 72, new Set([59, 63, 67, 71])).forEach(([a, b], i) => H.zone('tide2_' + i, [a, 3, b, 3], { pulse: { period: 20, u0: un, u1: 0.5 - un, phase: 0.25 } }));
    },
  });
}

// ================================================================ L4 Prism Hollow
function prismRows() { const g = Array.from({ length: 11 }, () => Array(67).fill('#')); const S = (x, z, c) => { g[z][x] = c; }; const F = (x0, z0, x1, z1, c) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) S(x, z, c); };
  F(1, 5, 15, 5, 'r'); S(1, 5, 'S'); for (const x of [4, 7, 10, 13]) S(x, 5, 'p');
  S(16, 5, 'L'); F(17, 5, 18, 5, '.'); for (let z = 0; z < 11; z++) for (let x = 18; x <= 30; x++) if (Math.hypot(x - 24, z - 5) <= 5.6) S(x, z, '.');
  F(30, 5, 32, 5, '.'); S(33, 5, 'L'); F(34, 5, 36, 5, '.'); S(35, 5, 'a'); F(36, 2, 36, 8, 'r'); S(36, 5, '.'); F(37, 2, 48, 2, 'r'); S(49, 2, 'E'); F(50, 2, 50, 5, 'r');
  F(37, 8, 42, 8, 'r'); S(43, 8, 'D'); F(44, 8, 50, 8, 'r'); F(50, 6, 50, 8, 'r'); S(50, 5, '.');
  S(51, 5, 'L'); F(52, 5, 66, 5, '.'); S(54, 5, 'b'); F(55, 5, 59, 5, 'r'); S(60, 5, 'H'); F(61, 5, 65, 5, '.'); S(66, 5, 'G');
  return g.map(r => r.join('')); }
function prismHollow(id, o = {}) {
  const dm = o.drainMul ?? 1.5, eyeA = o.eyeA ?? 0.42, eyeB = o.eyeB ?? 0.66, eyeH = o.eyeH ?? 0.75;
  return makeLevel({
    id, name: `v7 Prism Hollow (drainMul ${dm})`, goalName: 'Heart Bloom', outro: 'Foto lit the Heart Prism.',
    intro: 'Hop pool to pool. Walk in behind a rib of the turning crown. While the sun-eye is lit, the prism sends one beam: the Long Way or the east lock. Then aim the heart prism between ribs.',
    origin: [18000, 0], day: 160, night: 40, startF: 0.12, rules: R(12), drainMul: dm, rows: prismRows(), roofMode: 'zone', roofChars: 'rpEDH',
    lampNames: ['Prism Gate Shrine', 'Orrery Lamp', 'Beam Lamp', 'Heart Lamp'], swInit: [0, 0],
    acts: { a: { sw: 0, kind: 'toggle', label: 'turn the prism' }, b: { sw: 1, kind: 'set', label: 'aim the heart prism' } },
    gates: { E: { name: 'Long Way door', open: w => doorOpen(w, 'doorE') }, D: { name: 'Short Way door', open: w => doorOpen(w, 'doorD') },
             H: { name: 'Heart door', open: w => doorOpen(w, 'doorH') && doorOpen(w, 'doorHcrown') } },
    light: (w, K, cx, cz, c) => {
      if (c === 'p') return 0.75;                                                                     // crystal pools
      if (cx >= 36 && cx <= 48 && cz >= 2 && cz <= 4 && flagOn(w, 'beamLong')) return 0.75;             // the Long Way, lit by the beam
      if (cx >= 55 && cx <= 59 && cz === 5 && flagOn(w, 'beamHeart')) return 0.45;                      // the heart passage in dapple
      return 0; },
    mech: H => {
      // the orrery crown: two ribs, each two occluder boxes on orbits (inner and outer), one turn per 30 s
      const c = [H.lx(5), 0, H.lz(24)];
      // rib = an 80-degree sector from r 6.4 to 22.4 m, as two boxes (radial length 8 m; tangential width = the sector chord)
      const chord = r => 2 * r * Math.sin((o.armW ?? 80) / 2 * Math.PI / 180);
      for (const [arm, ph] of [[0, 0], [1, 0.5]]) for (const [seg, r] of [['in', 10.4], ['out', 18.4]])
        H.mover({ id: `rib${arm}${seg}`, motion: { type: 'orbit', center: c, radius: r, axis: 'y', period: 30, phase: ph, dir: 1, faceAlong: true }, target: { kind: 'occluder', shape: 'box', size: [8, ZONE_H, chord(r)] } });
      // the sun-eye windows drive two doors and two beam-lit halls (switch-triggered; closed / unlit while the trigger is off)
      const eye = [[eyeA, eyeB]];
      const door = (id2, cell, wins, trig) => { const b = H.rectBox(cell); const on = [b.x, OFF, b.z], off = [b.x, 0, b.z]; const m = cycleKeys(H.day, H.night, wins, on, off); if (trig) m.trigger = trig; H.mover({ id: id2, motion: m, target: { kind: 'wall', size: [CELL, 3.6, 1.0], color: 0x6a5a7a } }); };
      door('doorE', [49, 2, 49, 2], eye, { sw: 0, on: 0, rest: 0 });
      door('doorD', [43, 8, 43, 8], eye, { sw: 0, on: 1, rest: 0 });
      door('doorH', [60, 5, 60, 5], [[eyeA, eyeH]], { sw: 1, on: 1, rest: 0 });
      // the heart crown: the door's second leaf is open only when no rib crosses the beam (2 x 3.4 s closed per 24 s turn)
      { const b = H.rectBox([60, 5, 60, 5]); H.mover({ id: 'doorHcrown', motion: pulseKeys(12, 0.14, 1.0, [b.x, OFF, b.z], [b.x, 0, b.z], 0, 0.004), target: { kind: 'wall', size: [CELL, 3.6, 0.6], color: 0x8a7aa0 } }); }
      H.flag('beamLong', cycleKeys(H.day, H.night, eye, [0, 0, 0], [0, OFF, 0]), { sw: 0, on: 0, rest: 0 });
      H.flag('beamHeart', cycleKeys(H.day, H.night, [[eyeA, eyeH]], [0, 0, 0], [0, OFF, 0]), { sw: 1, on: 1, rest: 0 });
    },
  });
}

// ================================================================ L5 Temple of the Sundial
const L5_ROWS = [
  '########################################################################################',
  '#########################################################...............################',
  '#########################################################.WWWWWWWWWWWWW.################',
  '#S..............L.................L...U.....V..L..X.....L...............L.Y............G',
  '#########################################################.WWWWWWWWWWWWW.################',
  '#########################################################...............################',
  '########################################################################################'];
function temple(id, o = {}) {
  const dm = o.drainMul ?? 1.5, ecl = o.eclipse ?? [0.58, 0.63];
  const gw = o.gates ?? { U: [0.19, 0.48], V: [0.30, 0.54], X: [0.50, 0.74], Y: [0.70, 0.86] };
  return makeLevel({
    id, name: `v7 Temple of the Sundial (drainMul ${dm})`, goalName: 'Sun Altar', outro: 'Foto reached the Sun Altar.',
    intro: 'Wait for the porch to leave the dawn shadow. Walk with the louvre wave. Pass the hour-gates in their windows. When the black sun crosses the sun, wait out the eclipse at the ward.',
    origin: [20000, 0], day: 160, night: 40, startF: 0.16, rules: R(12), drainMul: dm, rows: L5_ROWS, roofMode: 'zone',
    lampNames: ['Dawn Porch Lamp', 'Louvre Lamp', 'Noon Shrine', 'Hour-stone Lamp', 'Eclipse Ward', 'Altar Steps Lamp'],
    gates: Object.fromEntries(Object.keys(gw).map(k => [k, { name: `hour-gate ${k}`, open: w => doorOpen(w, 'gate' + k) }])),
    mech: H => {
      H.zone('porchShadow', [2, 3, 15, 3], { windows: [[0, o.porchF ?? 0.28]] });
      // louvre waves: each span is closed (shade) except `open` s of every period, the wave stepping 2.86 s per span
      const louvres = (pre, segs, period, open) => segs.forEach(([a, b], k) => H.zone(pre + k, [a, 3, b, 3], { pulse: { period, u0: open / period, u1: 1.0, phase: -k * 2.86 / period } }));
      louvres('louvre', [[17, 20], [21, 24], [25, 28], [29, 32]], 16, 7);
      louvres('altarLouvre', [[75, 78], [79, 82], [83, 86]], 12, 6);
      for (const [k, wnd] of Object.entries(gw)) { const cx = { U: 38, V: 44, X: 50, Y: 74 }[k]; const b = H.rectBox([cx, 3, cx, 3]);
        H.mover({ id: 'gate' + k, motion: cycleKeys(H.day, H.night, [wnd], [b.x, OFF, b.z], [b.x, 0, b.z]), target: { kind: 'wall', size: [CELL, 3.6, 1.0], color: 0xb0a070 } }); }
      // the eclipse: a level-wide veil that lets 45 % of the sun through (sun -> dapple), plus the walls' swell closing the lanes
      H.zone('eclipseVeil', [0, 0, 87, 6], { windows: [ecl], t: 0.45 });
      H.zone('eclipseSwell', [58, 1, 70, 5], { windows: [ecl] });
    },
  });
}

// ================================================================ L6 The Hourpipe Gallery
const L6_ROWS = [
  '##########################################################################',
  '#####################..a.......c......####################################',
  '#####################.................####################################',
  '#SrrrrrrrrrrrrrrrrrrL.................LrrrrrrrrrrrrrrrrrrrLrrrrr........rG',
  '#####################.................####################################',
  '#####################......b..........####################################',
  '##########################################################################'];
function hourpipe(id, o = {}) {
  const dm = o.drainMul ?? 1.5;
  const pools = o.pools ?? [[4, 6, 0.20], [9, 11, 0.26], [14, 16, 0.32], [41, 43, 0.54], [46, 48, 0.60], [51, 53, 0.66], [61, 63, 0.72]];
  return makeLevel({
    id, name: `v7 The Hourpipe Gallery (drainMul ${dm})`, goalName: 'Amber Heart', outro: 'Foto reached the Amber Heart.',
    intro: 'March with the pools the sun-pipes pour. On the terrace the Counter-Sun holds the far side: light the braziers on the ebb, and each one wins ground for good.',
    origin: [22000, 0], day: 160, night: 40, startF: 0.18, rules: R(14), drainMul: dm, rows: L6_ROWS, roofMode: 'zone',
    lampNames: ['Gallery Mouth Lamp', 'Terrace Lamp', 'Pipe-Front Lamp', 'Amber Steps Lamp'], swInit: [0, 0, 0],
    acts: { a: { sw: 0, kind: 'set', label: 'light brazier 1' }, b: { sw: 1, kind: 'set', label: 'light brazier 2' }, c: { sw: 2, kind: 'set', label: 'light brazier 3' } },
    light: (w, K, cx, cz, c) => { for (let i = 0; i < pools.length; i++) { const [a, b] = pools[i]; if (cz === 3 && cx >= a && cx <= b && flagOn(w, 'pool' + i)) return 0.75; } return 0; },
    mech: H => {
      pools.forEach(([a, b, f0], i) => H.flag('pool' + i, cycleKeys(H.day, H.night, [[f0, f0 + 0.12]], [0, 0, 0], [0, OFF, 0])));
      // the tug-of-war front on the terrace (rect 21..37 x rows 1-5, coming from the east end): base 12 - 5.34 n (n braziers lit), amp 4, 24 s
      H.front('terraceFront', [21, 1, 37, 5], -1, [{ B: 12, Bnext: 6.66, sw: 0 }, { B: 6.66, Bnext: 1.32, sw: 1 }, { B: 1.32, sw: 2 }], 4, 24);
      // the fronts behind Foto in the pipes (dir +1): base 0 amp 6 over cells 39-57, base -2 amp 4 over cells 59-73
      H.front('pipeFront', [39, 3, 57, 3], 1, [{ B: 0 }], 6, 24);
      H.front('amberFront', [59, 3, 73, 3], 1, [{ B: -2 }], 4, 24);
      [[64, 67], [68, 71]].forEach(([a, b], k) => H.zone('amberLouvre' + k, [a, 3, b, 3], { pulse: { period: 14, u0: 7 / 14, u1: 1.0, phase: -k * 2.86 / 14 } }));
    },
  });
}

// ================================================================ L7 The Drifting Isles
const L7_ROWS = [
  '##########################################################################',
  '##########################################################################',
  '#######.###################################.##############################',
  '#S......=====.....L...112233........L.......++++++....L####.####.###.####G',
  '######################################################.####.####.###.####.',
  '######################################################....................',
  '##########################################################################'];
function isles(id, o = {}) {
  const dm = o.drainMul ?? 1.5;
  // the ledge row 5 and the lee pockets (x 59, 64, 68, rows 3-4) are added below
  const rows = L7_ROWS.map(r => r.split(''));
  for (const x of [59, 64, 68]) { rows[3][x] = '.'; rows[4][x] = '.'; }
  for (let x = 55; x <= 72; x++) { rows[3][x] = rows[3][x] === '.' ? '.' : '#'; rows[4][x] = rows[4][x] === '.' ? '.' : '#'; }
  rows[4][54] = '.'; rows[4][73] = '.'; rows[3][73] = 'G';
  const anchor = (w, K, cx, cz) => { const v = new K.V3(24000 + (cz - 3) * CELL, 0, cx * CELL); return K.sunExposure(v) > 0.62; };
  return makeLevel({
    id, name: `v7 The Drifting Isles (drainMul ${dm})`, goalName: 'Storm Bloom', outro: 'Foto crossed the storm.',
    intro: 'A light-bridge lives while its anchor is in sun. Step onto each islet as it drifts in. Read the white cloud to know where its black twin will be, and duck into a cliff pocket.',
    origin: [24000, 0], day: 160, night: 40, startF: 0.12, rules: R(o.shade ?? 16), drainMul: dm, rows: rows.map(r => r.join('')), pitChars: '=+123', roofMode: 'zone',
    lampNames: ['Skyhearth', 'Drift Lamp', 'Fin Lee Lamp', 'Storm Lamp'],
    gates: { '=': { name: 'Skyhearth light-bridge', open: (w, sw, K) => anchor(w, K, 7, 2) }, '+': { name: 'Fin Lee light-bridge', open: (w, sw, K) => anchor(w, K, 43, 2) },
             '1': { name: 'islet 1', open: w => platUp(w, 'islet1') }, '2': { name: 'islet 2', open: w => platUp(w, 'islet2') }, '3': { name: 'islet 3', open: w => platUp(w, 'islet3') } },
    mech: H => {
            // cloud shadows over the bridge anchors (harness lanes: the shadow, not the puff, is what matters, so each is a shade zone that
      // slides through the anchor's cell at the harness speed, under a visual-only cloud; sun-angle drift would make a real cloud miss)
      const lane = (id2, row, from, dir, speed, len, period, count = 1, gap = 0, clip) => { const track = period * speed / CELL;
        for (let k = 0; k < count; k++) { const h0 = from - dir * k * gap, c0 = h0 - dir * len / 2, c1 = c0 + dir * track;
          H.mover({ id: `${id2}${k}`, motion: { type: 'path', points: [[H.lx(row), 0, H.lz(c0)], [H.lx(row), 0, H.lz(c1)]], period, mode: 'loop' }, target: { kind: 'occluder', shape: 'box', size: [CELL, ZONE_H, len * CELL] } });
          H.mover({ id: `${id2}Puff${k}`, motion: { type: 'path', points: [[H.lx(row) - 2, 9, H.lz(c0)], [H.lx(row) - 2, 9, H.lz(c1)]], period, mode: 'loop' }, target: { kind: 'mesh', shape: 'sph', r: len * 1.2, color: 0xf4f4f8, cast: false, receive: false } }); } };
      lane('skyShadow', 2, -9, 1, o.skySpeed ?? 3, 8, 30);
      lane('finShadow', 2, 30, 1, 3, 7, 40, 2, 14);
      for (const [i, ph] of [[1, 0], [2, -2 / 12], [3, -4 / 12]]) { const z = H.lz(20.5 + 2 * i); const on = [0, -0.5, z], off = [0, -7, z];
        H.mover({ id: 'islet' + i, motion: pulseKeys(12, -0.0485, 0.5485, on, off, ph, 0.03), target: { kind: 'platform', size: [CELL, 0.5, 2 * CELL], color: 0x8a9a7a } }); }
      // the black-stone isle overhead: a 2-cell shadow sliding west over the Drift landing (cells 28-35) at 2 m/s, 22 s loop
      { const zA = H.lz(41), zB = H.lz(30), uIn = (41 - 36.5) / 11, zin = H.lz(36.5);
        H.mover({ id: 'blackIsle', motion: { type: 'keys', period: 22, unit: 'f', mode: 'loop', keys: [{ at: 0, p: [0, OFF, zin] }, { at: uIn - 0.001, p: [0, OFF, zin] }, { at: uIn, p: [0, 0, zin] }, { at: 1, p: [0, 0, zB] }] }, target: { kind: 'occluder', shape: 'box', size: [CELL, ZONE_H, 2 * CELL] } }); }
      // Mirror Storm: the white cloud is visual only (it sails east over open sky, head 46 -> 68.5 every 30 s); its black twin is a
      // shade zone on the ledge (row 5), mirrored about cell 63.5: centre 85 - 22.5 u, shown once it is over the ledge
      H.mover({ id: 'whiteCloud', motion: { type: 'path', points: [[H.lx(1), 7, H.lz(42)], [H.lx(1), 7, H.lz(64.5)]], period: 30, mode: 'loop' }, target: { kind: 'mesh', shape: 'sph', r: 5, color: 0xffffff, cast: false, receive: false } });
      { const uIn = (85 - 77) / 22.5; H.mover({ id: 'blackTwin', motion: { type: 'keys', period: 30, unit: 'f', mode: 'loop', keys: [{ at: 0, p: [H.lx(5), OFF, H.lz(77)] }, { at: uIn - 0.001, p: [H.lx(5), OFF, H.lz(77)] }, { at: uIn, p: [H.lx(5), 0, H.lz(77)] }, { at: 1, p: [H.lx(5), 0, H.lz(62.5)] }] }, target: { kind: 'occluder', shape: 'box', size: [CELL, ZONE_H, 8 * CELL] } }); }
    },
    extraBuild: (K, w, B) => {
      // live light-bridges: colliders that exist while their anchor is sunlit
      w.lightBridges = [[8, 12, 7, 2], [44, 49, 43, 2]].map(([a, b, ax, az]) => { const len = (b - a + 1) * CELL, zm = B.OZ + (B.lz(a) + B.lz(b)) / 2;
        const col = K.colBox(B.OX, -0.5, zm, CELL, 0.5, len, 0, { occlude: false, thin: true }); return { col, y0: col.y0, y1: col.y1, ax, az }; });
    },
    tick: (w, K) => { for (const lb of w.lightBridges || []) { const on = anchor(w, K, lb.ax, lb.az); lb.col.y0 = on ? lb.y0 : -80; lb.col.y1 = on ? lb.y1 : -79; } },
  });
}

// ================================================================ L8 The Rimeglass Crevasse (finale)
function rimeRows() { const g = Array.from({ length: 11 }, () => Array(78).fill('#')); const S = (x, z, c) => { g[z][x] = c; }; const F = (x0, z0, x1, z1, c) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) S(x, z, c); };
  F(1, 2, 19, 8, '.'); S(1, 5, 'S'); for (let z = 2; z <= 8; z++) if (z !== 5) S(1, z, '#'); for (const [x, z] of RIME_PILLARS) S(x, z, '#');
  F(20, 5, 39, 5, '.'); S(20, 5, 'L'); S(23, 5, 'a'); F(28, 5, 33, 5, '=');
  F(40, 3, 59, 7, '.'); S(40, 5, 'L'); F(40, 3, 40, 4, '#'); F(40, 6, 40, 7, '#'); S(44, 3, 'b'); S(48, 7, 'c'); S(52, 3, 'd'); S(48, 5, 'L');
  F(60, 3, 77, 7, '.'); S(60, 5, 'L'); F(60, 3, 60, 4, '#'); F(60, 6, 60, 7, '#'); F(62, 4, 75, 4, 'W'); F(62, 6, 75, 6, 'W'); S(77, 5, 'G'); F(77, 3, 77, 4, '#'); F(77, 6, 77, 7, '#');
  return g.map(r => r.join('')); }
const RIME_PILLARS = [[4, 4], [9, 4], [14, 4], [18, 4], [7, 7], [12, 7], [16, 2], ...[[43, 5], [51, 6], [55, 4]]];
function rimeglass(id, o = {}) {
  const dm = o.drainMul ?? 1.5, evil = o.evil ?? 45, ecl = o.eclipse ?? [0.53, 0.57];
  return makeLevel({
    id, name: `v7 The Rimeglass Crevasse (drainMul ${dm}, evil ${evil})`, goalName: 'Rime Lantern', outro: 'Foto relit the Rime Lantern.',
    intro: 'The Counter-Sun\'s gaze sweeps the ice: move from pillar lee to pillar lee. Turn the prism to the bridge anchor, light the braziers on the ebb, and outlast the last eclipse.',
    origin: [26000, 0], day: 160, night: 40, startF: 0.12, rules: R(o.shade ?? 16, { evil }), drainMul: dm, rows: rimeRows(), pitChars: '=', roofMode: 'zone',
    lampNames: ['Rime Gate Lamp', 'Mid-Shelf Lamp', 'Rim Lamp', 'Brazier Ring Lamp', 'Lantern Steps Lamp'], swInit: [0, 0, 0, 0],
    acts: { a: { sw: 0, kind: 'set', label: 'turn the prism to the anchor' }, b: { sw: 1, kind: 'set', label: 'light brazier 1' }, c: { sw: 2, kind: 'set', label: 'light brazier 2' }, d: { sw: 3, kind: 'set', label: 'light brazier 3' } },
    gates: { '=': { name: 'rime bridge', open: w => platUp(w, 'rimeBridge') } },
    // the gaze: the evil sun, low in the west, sweeping its azimuth back and forth every `gazeP` s; pillars throw a lee
    suns: { good: { intensity: 1, effect: 'charge' }, evil: { color: 0xa040ff, intensity: 1, effect: 'drain', rate: evil, threshold: 0.26, window: [0.04, 0.96],
      motion: (() => { const el = (o.gazeEl ?? 22) * Math.PI / 180, A = (o.gazeAmp ?? 44) * Math.PI / 180, d = a => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
        // pingpong sweep; the gaze is 'off' (i 0) near the south end of each sweep, for gazeOff of the cycle: the gap between sweeps
        const uo = o.gazeOff ?? 0.35;
        return { type: 'keys', period: o.gazeP ?? 16, unit: 'f', mode: 'pingpong', keys: [{ at: 0, p: d(-A), i: 0 }, { at: uo - 0.01, p: d(-A + 2 * A * (uo - 0.01)), i: 0 }, { at: uo, p: d(-A + 2 * A * uo), i: 1 }, { at: 1, p: d(A), i: 1 }] }; })() } },
    // rime walls on the west side of the bridge run and the rim: a lee from the low western gaze (the good sun still reaches over them)
    extraWalls: [{ height: o.rimeWallH ?? 5, thick: 0.8, color: 0xa8c8d8, segments: [[-2.6, 27.5 * CELL, -2.6, 39.5 * CELL], [-10.6, 40.5 * CELL, -10.6, 59.5 * CELL]] }],
    mech: H => {
      { const b = H.rectBox([28, 5, 33, 5]); const m = cycleKeys(H.day, H.night, [[0.30, 0.55]], [b.x, -0.5, b.z], [b.x, -8, b.z]); m.trigger = { sw: 0, on: 1, rest: 0 };
        H.mover({ id: 'rimeBridge', motion: m, target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0x9ad0e8 } }); }
      // the rim front (rect 41..59 x rows 3-7, from the east end): base 13 - 6 n, amp 4, 24 s
      H.front('rimFront', [41, 3, 59, 7], -1, [{ B: 13, Bnext: 7, sw: 1 }, { B: 7, Bnext: 1, sw: 2 }, { B: 1, sw: 3 }], 4, 24);
      // the Rime Lantern front (rect 61..76, dir +1): base -2 amp 5 every 22 s, pushed 6 cells further by the eclipse
      H.front('lanternFront', [61, 3, 76, 7], 1, [{ B: -2 }], 5, 22);
      H.zone('lanternEclipsePush', [61, 3, 61 + Math.ceil(-2 + 5 + 6) - 1, 7], { windows: [ecl] });
      H.zone('rimeVeil', [0, 0, 77, 10], { windows: [ecl], t: 0.45 });
      H.zone('rimeSwell', [62, 3, 75, 7], { windows: [ecl] });
    },
    extraBuild: (K, w, B) => { const m = new K.THREE.MeshStandardMaterial({ color: 0xc8e8f8, roughness: 0.3 });
      for (const [x, z] of RIME_PILLARS) K.box(B.OX + B.lx(z), 0, B.OZ + B.lz(x), 2.4, o.pillarH ?? 6, 2.4, m, 0, {}); },
  });
}

// ---------------------------------------------------------------- Two Suns terrace (v7 L6 R2 idea on the real two-sun model)
// The evil sun crosses the sky opposite the good sun (west in the morning). Low shield walls on the west side of three
// bays shade Foto from it; the bays are lit by the good sun from the east. Between bays the path is open to both suns.
const TS_ROWS = [
  '##############################',
  '#######....#######....######.#',
  '#S...........L..........L....G',
  '#######....#######....######.#',
  '##############################'];
function twoSuns(id, evilRate, drainMul) {
  return makeLevel({
    id, name: `v7 Two Suns test (evil ${evilRate}, drainMul ${drainMul})`, goalName: 'Terrace Bloom',
    intro: 'Draft: the Counter-Sun burns from the west. Walk in the lee of the west walls; cross the open gaps when the Counter-Sun is low.',
    outro: 'Foto crossed the terrace.', origin: [13000, 0], day: 160, night: 40, startF: 0.12,
    rules: { shade: 14, night: 14, dapple: 3, sun: 30, evil: evilRate }, drainMul, rows: TS_ROWS, lampNames: ['Terrace Shrine', 'Mid Lamp', 'Far Lamp'],
    suns: { good: { intensity: 1, effect: 'charge' }, evil: { color: 0xff3a2a, intensity: 1, effect: 'drain', rate: evilRate, threshold: 0.26, window: [0.04, 0.96], motion: { type: 'arc', az: [180, 0], el: 50, window: [0.04, 0.96] } } },
    // shield walls along the west edge of the walkway (x = -2.6), with gaps at the open bays
    extraWalls: [{ height: 6, thick: 0.8, color: 0xa89f96, segments: [[-2.6, 2, -2.6, 26], [-2.6, 46, -2.6, 70], [-2.6, 90, -2.6, 106]] }],
  });
}

export const V7_PORT_LEVELS = [
  firstLight('v7-first-light', 1.0), firstLight('v7-first-light-dm15', 1.5), firstLight('v7-first-light-dm175', 1.75),
  twoSuns('v7-two-suns-22', 22, 1.0), twoSuns('v7-two-suns-62', 62, 1.5), twoSuns('v7-two-suns-40', 40, 1.5),
  elderCanopy('v7-l2'), gloamcap('v7-l3'), prismHollow('v7-l4'), temple('v7-l5'), hourpipe('v7-l6'), isles('v7-l7'), rimeglass('v7-l8'),
];
