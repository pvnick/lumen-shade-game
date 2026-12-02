const L1_ROWS = [
  '##############################################################################',
  '###############...WW..........###############################................#',
  '###############...WW...WW.....#...............###############................#',
  '#S............L...WW...WW.....L...............Lrrrrrrrrrr^^^L.WWWWWW..WWWWWW.G',
  '###############...WW...WW.....#...............###############................#',
  '###############........WW.....###############################................#',
  '##############################################################################',
];

const L1_FIRST_LIGHT = makeLevel({
  id: 'v7-first-light',
  name: 'First Light',
  sub: 'Tutorial — Dawn Shrine, umbral hedges, drifting clouds, evening tunnel',
  goalName: 'First Bloom',
  intro: 'Wait at the <b>Dawn Shrine</b> (press <b>E</b> at any lamp) until the sun clears the Spine, walk around the umbral hedges, let the cloud pass, wait for the evening sun into the tunnel, and read the two cloud lanes.',
  outro: 'Foto reached the First Bloom.',
  origin: [21000, 0],
  day: 160,
  night: 40,
  startF: 0.10,
  rules: R(14),
  drainMul: 1.5,
  floorSurface: 'grass',
  floorColor: 0xb8c89a,
  rows: L1_ROWS,
  roofMode: 'slab',
  tunnelOpenWest: true,
  lampNames: ['Dawn Shrine', 'Hedgegate Lamp', 'Meadow Stone', 'Ledge Lamp', 'Bloom Lamp'],
  marks: [
    { f: 0.27, label: 'Spine', color: '#ffd98a' },
    { f: 0.72, label: 'Ledge', color: '#ffae6e' },
  ],
  rooms: [
    { id: 'r1_spine', cellRect: [1, 1, 14, 5], role: 'default' },
    { id: 'r2_hedges', cellRect: [15, 1, 30, 5], role: 'default' },
    { id: 'r3_meadow', cellRect: [31, 1, 46, 5], role: 'default' },
    { id: 'r4_ledge', cellRect: [47, 1, 60, 5], role: 'default' },
    { id: 'r5_bloom', cellRect: [61, 1, 77, 5], role: 'combine' },
  ],
  extraWalls: [{ height: 3, thick: 2, color: 0x8a8070, segments: [[3.2, 20, 3.2, 54]] }],
  mech: H => {
    H.mover({ id: 'meadowCloudA', audioKind: 'cloud', motion: { type: 'path', points: [[0, 9, 196], [0, 9, 96]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } });
    H.mover({ id: 'meadowCloudB', audioKind: 'cloud', motion: { type: 'path', points: [[0, 9, 210], [0, 9, 110]], period: 33, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 7, sy: 0.35, t: 0.08, puffs: 5 } });
    H.mover({ id: 'bloomWest', audioKind: 'cloud', motion: { type: 'path', points: [[-7, 9, 316], [-7, 9, 236]], period: 27, phase: 0.0, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } });
    H.mover({ id: 'bloomEast', audioKind: 'cloud', motion: { type: 'path', points: [[7, 9, 316], [7, 9, 236]], period: 27, phase: 0.5, mode: 'loop' }, target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 } });
  },
  extraBuild: (K, w, B) => {
    // Meadow props from Vale pack (placed outside corridors so they never block nav or sun)
    B.placeArt(K, w, 'Tree_Oak_A', B.OX - 12, 0, B.OZ + 16, { s: 1.2, cast: false });
    B.placeArt(K, w, 'Tree_Oak_B', B.OX + 14, 0, B.OZ + 150, { s: 1.2, cast: false });
    B.placeArt(K, w, 'Cottage_Small', B.OX - 14, 0, B.OZ + 4, { yaw: 0.4, s: 1.1, cast: false });
  },
});

