// Lumen v7 draft levels authored against the v7-engine schema (docs/MOVERS.md on v7-engine @ 03f6f5d).
// Level Designer draft. Served from a local lab copy; NOT part of the v7-engine branch.
// The room chains come from design/levels/v7/sim/levels-v7.mjs: one harness cell = 4 m. The harness x axis (along the level)
// becomes local +z (north), and the harness z rows become local x (row 3 = x 0). East is +x, so the morning sun comes from +x.
const CELL = 4;
function makeLevel(spec) {
  const rows = spec.rows, NX = rows[0].length, NZ = rows.length, zc = (NZ - 1) / 2;
  const [OX, OZ] = spec.origin;
  const lx = cz => (cz - zc) * CELL, lz = cx => cx * CELL;
  const at = (cx, cz) => (cz >= 0 && cz < NZ && cx >= 0 && cx < NX) ? rows[cz][cx] : '#';
  const walk = c => c !== '#' && c !== 'W';
  // maze walls: vertical runs of 'W' in each column become one rect each
  const rects = [];
  for (let cx = 0; cx < NX; cx++) { let z0 = -1; for (let cz = 0; cz <= NZ; cz++) { const w = at(cx, cz) === 'W'; if (w && z0 < 0) z0 = cz; if (!w && z0 >= 0) { rects.push([(lx(z0) + lx(cz - 1)) / 2, lz(cx), (cz - z0) * CELL, CELL]); z0 = -1; } } }
  // lamps: S = start lamp, L = lamps, in order of x (harness), named from spec.lampNames
  const lampCells = []; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if ('SL'.includes(at(cx, cz))) lampCells.push([cx, cz, at(cx, cz)]);
  const startCell = lampCells.find(c => c[2] === 'S');
  let goalCell = null; for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (at(cx, cz) === 'G') goalCell = [cx, cz];
  const def = {
    id: spec.id, name: spec.name, sub: spec.sub, goalName: spec.goalName, intro: spec.intro, outro: spec.outro,
    origin: [OX, OZ], day: spec.day, night: spec.night, startF: spec.startF, floorY: -12, killY: -6,
    rules: spec.rules, drainMul: spec.drainMul, theme: spec.theme || { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.55, fogNear: 70, fogFar: 260, hemi: 1.0, sun: 1.1 },
    // the start lamp sits 1.5 m east of its cell centre; Foto spawns on the cell centre (inside the 4.5 m ring)
    startLamp: { x: lx(startCell[1]) + 1.5, z: lz(startCell[0]), y: 0, kind: 'shrine', name: spec.lampNames[0], face: 0, offset: [-1.5, 0] },
    walls: [{ height: spec.wallH ?? 3.6, thick: CELL, color: 0x3a3448, rects }, ...(spec.extraWalls || [])],
    movers: spec.movers || [], suns: spec.suns, marks: spec.marks,
    swInit: () => [],
    build(K, w) {
      const { THREE } = K;
      w.bounds = [OX - (NZ / 2 + 2) * CELL, OX + (NZ / 2 + 2) * CELL, OZ - 2 * CELL, OZ + (NX + 2) * CELL];
      w.floorSurface = 'grass';
      const floorMat = new THREE.MeshStandardMaterial({ color: spec.floorColor ?? 0xb8c89a, roughness: 0.95, map: K.dreamTex('stone', 8), normalMap: K.dreamNormal('stone', 8, 3) });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 });
      // floor: one slab per row run of walkable cells
      for (let cz = 0; cz < NZ; cz++) { let x0 = -1; for (let cx = 0; cx <= NX; cx++) { const ok = walk(at(cx, cz)); if (ok && x0 < 0) x0 = cx; if (!ok && x0 >= 0) { K.box(OX + lx(cz), -2, OZ + (lz(x0) + lz(cx - 1)) / 2, CELL, 2, (cx - x0) * CELL, floorMat, 0, { occlude: false, surface: 'grass' }); x0 = -1; } } }
      // 'W' cells also get floor under the wall
      for (const [x, z, wd, d] of rects) K.box(OX + x, -2, OZ + z, wd, 2, d, floorMat, 0, { occlude: false });
      // roofed cells (r, ^): a roof slab 3.4 m up over each row run
      for (let cz = 0; cz < NZ; cz++) { let x0 = -1; for (let cx = 0; cx <= NX; cx++) { const ok = 'r^'.includes(at(cx, cz)); if (ok && x0 < 0) x0 = cx; if (!ok && x0 >= 0) { const zm = OZ + (lz(x0) + lz(cx - 1)) / 2, len = (cx - x0) * CELL; K.box(OX + lx(cz), 3.4, zm, CELL + 2, 0.6, len, roofMat, 0, {});
        // tunnel side walls where the harness has rock beside the roofed run
        for (const sd of (spec.tunnelOpenWest ? [1] : [-1, 1])) if (at(x0, cz + sd) === '#') K.box(OX + lx(cz) + sd * (CELL / 2 + 0.4), 0, zm, 0.8, 3.4, len, roofMat, 0, {}); x0 = -1; } } }
      // the other lamps (posts), 1.5 m east of their cell centres
      lampCells.filter(c => c[2] === 'L').forEach((c, i) => { K.lamp(OX + lx(c[1]) + 1.5, 0, OZ + lz(c[0]), 'post', spec.lampNames[i + 1]); });
      if (spec.extraBuild) spec.extraBuild(K, w, { OX, OZ, lx, lz, floorMat });
      // goal bloom
      const g = new THREE.Group(); g.position.set(OX + lx(goalCell[1]), 0, OZ + lz(goalCell[0])); w.group.add(g);
      const pm = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffc860, emissiveIntensity: 1.6 });
      const bloom = new THREE.Group(); bloom.position.y = 1.8; g.add(bloom);
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm); p.scale.set(0.5, 0.16, 1.1); const a = i / 6 * Math.PI * 2; p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55); p.rotation.y = a; bloom.add(p); }
      w.bloom = bloom; w.goal = { x: OX + lx(goalCell[1]), y: 0, z: OZ + lz(goalCell[0]), r: 3.0 };
      // nav: a node on every walkable cell centre, 4-neighbour walk edges
      const nodes = [], edges = [], id = {};
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (walk(at(cx, cz))) { const nm = `${cx},${cz}`; id[nm] = nodes.length; nodes.push({ name: nm, p: [OX + lx(cz), 0, OZ + lz(cx)] }); }
      for (let cx = 0; cx < NX; cx++) for (let cz = 0; cz < NZ; cz++) if (walk(at(cx, cz))) { if (walk(at(cx + 1, cz))) edges.push({ a: id[`${cx},${cz}`], b: id[`${cx + 1},${cz}`], kind: 'walk' }); if (walk(at(cx, cz + 1))) edges.push({ a: id[`${cx},${cz}`], b: id[`${cx},${cz + 1}`], kind: 'walk' }); }
      w.nav = { nodes, edges, start: id[`${startCell[0]},${startCell[1]}`], goal: id[`${goalCell[0]},${goalCell[1]}`], id };
    },
    reset(w) { w.sw = []; }, apply() {}, tick(w, K, dt) { if (w.bloom) w.bloom.rotation.y += dt * 0.6; },
  };
  return def;
}

// ---------------------------------------------------------------- v7 L1 First Light (harness map, Sun-Ledge climb simplified to a roofed tunnel)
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
    id, name: `v7 First Light (drainMul ${drainMul})`, sub: 'Level Designer draft on the v7 engine', goalName: 'First Bloom',
    intro: 'Draft: wait at the <b>Dawn Shrine</b> until the sun clears the Spine, walk around the dusk hedges, let the cloud pass, cross the dark tunnel, and read the two cloud lanes.',
    outro: 'Foto reached the First Bloom.',
    origin: [12000, 0], day: 160, night: 40, startF: 0.10, rules: { shade: 14, night: 14, dapple: 3, sun: 30 }, drainMul,
    rows: L1_ROWS, tunnelOpenWest: true, lampNames: ['Dawn Shrine', 'Hedgegate Lamp', 'Meadow Stone', 'Ledge Lamp', 'Bloom Lamp'],
    // the Spine: a tall ridge just east of the dawn passage (cells 2..13) shades it while the sun is low in the east
    extraWalls: [{ height: spineH, thick: 2, color: 0x8a8070, segments: [[3.2, 6, 3.2, 54]] }],
    movers: [
      // Cloud Meadow: one long cloud drifting south (toward Foto) down the meadow, 3 m/s
      { id: 'meadowCloudA', motion: { type: 'path', points: [[0, 9, 196], [0, 9, 96]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } },
      { id: 'meadowCloudB', motion: { type: 'path', points: [[0, 9, 210], [0, 9, 110]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } },
      // First Bloom: one cloud per lane (west lane x -6, east lane x +6), 40 s loops half a period apart
      { id: 'bloomWest', motion: { type: 'path', points: [[-7, 9, 316], [-7, 9, 236]], period: 27, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } },
      { id: 'bloomEast', motion: { type: 'path', points: [[7, 9, 316], [7, 9, 236]], period: 27, phase: 0.5, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } },
    ],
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
    id, name: `v7 Two Suns test (evil ${evilRate}, drainMul ${drainMul})`, sub: 'Level Designer draft on the v7 engine', goalName: 'Terrace Bloom',
    intro: 'Draft: the Counter-Sun burns from the west. Walk in the lee of the west walls; cross the open gaps when the Counter-Sun is low.',
    outro: 'Foto crossed the terrace.', origin: [13000, 0], day: 160, night: 40, startF: 0.12,
    rules: { shade: 14, night: 14, dapple: 3, sun: 30, evil: evilRate }, drainMul, rows: TS_ROWS, lampNames: ['Terrace Shrine', 'Mid Lamp', 'Far Lamp'],
    suns: { good: { intensity: 1, effect: 'charge' }, evil: { color: 0xff3a2a, intensity: 1, effect: 'drain', rate: evilRate, threshold: 0.26, window: [0.04, 0.96], motion: { type: 'arc', az: [180, 0], el: 50, window: [0.04, 0.96] } } },
    // shield walls along the west edge of the walkway (x = -2.6), with gaps at the open bays
    extraWalls: [{ height: 6, thick: 0.8, color: 0xa89f96, segments: [[-2.6, 2, -2.6, 26], [-2.6, 46, -2.6, 70], [-2.6, 90, -2.6, 106]] }],
  });
}

export const V7_PORT_LEVELS = [firstLight('v7-first-light', 1.0), firstLight('v7-first-light-dm15', 1.5), firstLight('v7-first-light-dm175', 1.75), twoSuns('v7-two-suns-22', 22, 1.0), twoSuns('v7-two-suns-62', 62, 1.5), twoSuns('v7-two-suns-40', 40, 1.5)];
