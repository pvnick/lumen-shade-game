// Generate 6 compact, physically grounded Level 2 ("The Hushed Village") greybox candidates across
// 3 distinct mechanic buckets on Level 1's shared declarative schema (src/levels/schema.ts):
//   Bucket A (shutter-mirror): shutter-a1, shutter-a2
//   Bucket B (canopy-seal):    canopy-b1, canopy-b2
//   Bucket C (dual-polarity):  polarity-c1, polarity-c2
// Also writes shared flat/gentle meadow heights to levels/village/heights.json and seeds
// levels/village_variants/{a,b,c}.json + levels/village/level.json if missing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const VILLAGE_DIR = path.join(root, 'levels', 'village');
const VARIANTS_DIR = path.join(root, 'levels', 'village_variants');
const CAND_DIR = path.join(VARIANTS_DIR, 'candidates');

fs.mkdirSync(VILLAGE_DIR, { recursive: true });
fs.mkdirSync(CAND_DIR, { recursive: true });

// ------------------------------------------------------------------ Shared heights.json
// Flat architectural courtyard core (y = 0.000 m for z in [16, 54], |x| <= 6) with gentle
// meadow rise (0..0.28 m) at the outer edges and ends. nX=9, nZ=39, res=2, origin=[-8,0], size=[16,76].
function buildHeights() {
  const nX = 9;
  const nZ = 39;
  const res = 2;
  const ox = -8;
  const oz = 0;
  const smoothstep = (a, b, x) => {
    const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const rows = [];
  for (let iz = 0; iz < nZ; iz++) {
    const z = oz + iz * res;
    const row = [];
    for (let ix = 0; ix < nX; ix++) {
      const x = ox + ix * res;
      // Smooth flat mask: 0 inside the puzzle courtyard, ramps gently outside
      const edgeX = smoothstep(5.5, 8.0, Math.abs(x));
      const southEnd = smoothstep(16.0, 2.0, z);
      const northEnd = smoothstep(54.0, 70.0, z);
      const outer = Math.max(edgeX, southEnd, northEnd);
      const wave =
        0.5 +
        0.3 * Math.sin(x * 0.35 + z * 0.12) +
        0.2 * Math.cos(x * 0.22 - z * 0.09);
      const hMeters = outer * (0.08 + 0.18 * wave);
      row.push(Math.round(hMeters * 1000));
    }
    rows.push(row);
  }
  return { unit: 0.001, nX, nZ, rows };
}

function baseLevel({
  candidateId,
  name,
  sub,
  intro,
  outro,
  zMax,
  goalZ,
  startF = 0.08,
  switches,
  lamps,
  walls,
  movers,
  navigation,
  gates,
  trials,
  surfaces = [],
  triggers = [],
}) {
  const goalLamp = lamps.find((l) => l.goal);
  return {
    format: 1,
    id: 'village',
    name,
    sub,
    goalName: goalLamp ? goalLamp.name : 'Village Shrine',
    intro,
    outro,
    origin: [41000, 0],
    day: 160,
    night: 40,
    startF,
    floorY: -12,
    killY: -10,
    theme: 'first-light',
    switches,
    terrain: {
      origin: [-8, 0],
      size: [16, 76],
      res: 2,
      nX: 9,
      nZ: 39,
      heights: 'heights.json',
      surface: 'grass',
      maxSlopeDeg: 50,
      stepHeight: 0.35,
      triangulation: 'v00-v11',
      mesh: true,
      surfaces,
    },
    bounds: {
      walkable: [
        [-8, 0],
        [8, 0],
        [8, zMax],
        [-8, zMax],
      ],
      lips: 0.4,
    },
    startLamp: {
      x: 0,
      z: 4,
      kind: 'post',
      name: 'Entry Lamp',
      face: 0,
      offset: [0, 1.2],
    },
    lamps,
    goal: {
      x: 0,
      z: goalZ,
      r: 2.6,
    },
    colBoxes: [],
    groundBoxes: [],
    walls,
    zones: [],
    movers,
    navigation,
    gates,
    gateBarrier: {
      halfWidth: 9,
      height: 14,
      depth: 0.7,
    },
    interactables: [],
    trials,
    art: {
      models: {
        cloud: { node: 'Cloud_Puff', cast: false },
      },
      walls: {},
      zones: {},
      sky: {},
      swap: {},
      organicTint: true,
    },
    suns: {
      good: { intensity: 1, effect: 'charge' },
      evil: {
        color: 12069119,
        intensity: 1,
        effect: 'drain',
        rate: 27,
        threshold: 0.26,
        window: [0, 1],
        telegraph: { lead: 2.75 },
      },
    },
    marks: [
      { f: 0.25, label: 'Morning', color: '#ffe082', go: true },
      { f: 0.5, label: 'Noon', color: '#a8f0c0', go: true },
      { f: 0.75, label: 'Dusk', color: '#c4a8f0', go: false },
    ],
    rooms: [
      {
        id: `${candidateId}_courtyard`,
        rect: [-8, 0, 8, zMax],
        role: 'courtyard',
        counterSunMode: 'full',
      },
    ],
    events: [],
    triggers,
    dressing: {
      spawn: { x: 0, y: 0, z: 5.2, face: 0 },
      lamps: [],
      acts: [],
      walls: [],
      zones: [],
      rooms: [],
      waterEdges: [],
    },
  };
}

// ------------------------------------------------------------------ Bucket A: Shutter + Mirror
function makeShutterCandidate({
  candidateId,
  title,
  leverAt,
  thinkLampAt,
  cloudPeriod,
  cloudPhase,
  cloudR,
  mirrorDur,
}) {
  const [lx, lz] = leverAt;
  const [tx, tz] = thinkLampAt;
  return baseLevel({
    candidateId,
    name: `The Hushed Village · ${title}`,
    sub: `${candidateId} · Shutter & Mirror Courtyard`,
    intro: 'Slide the stone shutter clear, time the drifting cloud, and aim the Sun Mirror north.',
    outro: 'The courtyard archway opens into warm light.',
    zMax: 68,
    goalZ: 62,
    switches: [
      { sw: 0, name: 'Courtyard Shadow Shutter' },
      { sw: 1, name: 'Solar Receptor (Exit Gate)' },
    ],
    lamps: [
      { x: tx, z: tz, kind: 'post', name: 'Courtyard Lamp' },
      { x: 0, z: 62, kind: 'shrine', name: 'Village Shrine', goal: true },
    ],
    surfaces: [
      { rect: [-2.2, 4, 2.2, 62], surface: 'stone' },
      { rect: [-6.0, 16, 6.0, 46], surface: 'stone' },
    ],
    // Grounded stone frame at z=36: two solid piers y=0..4.2 + lintel y=3.6..4.2 resting directly on both piers
    walls: [
      {
        id: 'frame_pier_w',
        height: 4.2,
        thick: 0.9,
        color: 0x8e867c,
        occlude: true,
        castShadow: true,
        segments: [[-3.2, 35.55, -3.2, 36.45]],
      },
      {
        id: 'frame_pier_e',
        height: 4.2,
        thick: 0.9,
        color: 0x8e867c,
        occlude: true,
        castShadow: true,
        segments: [[3.2, 35.55, 3.2, 36.45]],
      },
      {
        id: 'frame_lintel',
        y: 3.6,
        height: 0.6,
        thick: 0.9,
        color: 0x7a736a,
        occlude: true,
        castShadow: true,
        segments: [[-3.65, 36, 3.65, 36]],
      },
    ],
    movers: [
      {
        id: 'exitGate',
        audioKind: 'gate',
        motion: {
          type: 'keys',
          period: 1,
          unit: 'f',
          mode: 'clamp',
          trigger: { allSw: [1], on: 1, rest: 0 },
          keys: [
            { at: 0, p: [0, 0, 50] },
            { at: 1, p: [0, -4.5, 50] },
          ],
        },
        target: { kind: 'wall', size: [3.4, 3.2, 0.7], occlude: false, color: 0x7c7b74 },
      },
      {
        id: 'courtCloud',
        audioKind: 'cloud',
        telegraph: { lead: 2.5 },
        motion: {
          type: 'path',
          points: [
            [4.5, 29, 44],
            [-4.5, 29, 24],
          ],
          period: cloudPeriod,
          phase: cloudPhase,
          mode: 'pingpong',
          ease: 'smooth',
        },
        target: { kind: 'cloud', r: cloudR, sy: 0.35, t: 0.06, puffs: 5 },
      },
    ],
    navigation: {
      start: [0, 5.2],
      goal: [0, 62],
      anchors: [
        { name: 'lamp_think', at: [tx, tz] },
        {
          name: 'shutter_lever',
          at: [lx, lz],
          act: { sw: 0, kind: 'set', v: 1, label: 'Open Courtyard Shutter' },
        },
        {
          name: 'sun_mirror',
          at: [0, 29],
          act: {
            sw: 1,
            kind: 'set',
            v: 1,
            label: 'Aim Sun Mirror',
            needsSw: [0],
            needsSun: true,
            dur: mirrorDur,
          },
        },
        { name: 'gate_s', at: [0, 48] },
        { name: 'gate_n', at: [0, 52] },
      ],
      lattice: {
        x: [-6, 6],
        z: [6, 62],
        step: 3,
        inBoundsPad: 0.8,
        anchorClear: 2.0,
        link: 5.5,
        sampleStep: 0.5,
      },
      blockers: [
        { from: [-8, 50], to: [8, 50], radius: 0.9, note: 'exit gate line' },
        { from: [-3.65, 36], to: [-2.75, 36], radius: 0.65, note: 'west stone pier' },
        { from: [2.75, 36], to: [3.65, 36], radius: 0.65, note: 'east stone pier' },
      ],
      jumps: [],
      links: [
        ['start', 'lamp_think'],
        ['lamp_think', 'sun_mirror'],
        ['shutter_lever', 'sun_mirror'],
      ],
    },
    gates: [
      {
        id: 'exitGate',
        trial: 'trial1_shutter_mirror',
        nav: ['gate_s', 'gate_n'],
        solverNeeds: [1],
        gameNeeds: [1],
        barrier: { lz: 50, halfOpen: 1.7 },
      },
    ],
    trials: [
      {
        id: 'trial1_shutter_mirror',
        trialNum: 1,
        name: 'Shuttered Archway',
        logic: { sets: [0, 1], reads: [0, 1], unlocks: 'exitGate' },
        gate: {
          id: 'exitGate',
          trialNum: 1,
          name: 'Courtyard Gate',
          lx: 0,
          lz: 50,
          width: 3.4,
          orbs: [{ id: 'exit_sun_orb', polarity: 'sun', swIdx: 1 }],
        },
        shutters: [
          {
            id: 'court_shutter',
            name: 'Courtyard Shutter',
            swIdx: 0,
            lx: 0,
            lz: 36,
            w: 5.4,
            h: 3.55,
            d: 0.65,
            slideOffset: [0, -3.7, 0],
            leverLx: lx,
            leverLz: lz,
            conduitPoints: [
              [lx, lz],
              [lx, 34.4],
              [-1.4, 34.4],
              [0, 35.6],
            ],
          },
        ],
        receptors: [
          {
            id: 'sun_receptor',
            name: 'Solar Receptor',
            polarity: 'sun',
            lx: 0,
            lz: 43,
            swIdx: 1,
            hoodOpenDir: '-z',
            conduitPoints: [
              [0, 43],
              [0, 49.5],
            ],
          },
        ],
        mirrors: [
          {
            id: 'sun_mirror',
            name: 'Courtyard Sun Mirror',
            polarity: 'sun',
            lx: 0,
            lz: 29,
            yawAngles: [0.85, 0, -0.85],
            initialIdx: 0,
            solutionIdx: 1,
            targetReceptorId: 'sun_receptor',
            maxRange: 18,
            swIdx: 1,
          },
        ],
      },
    ],
    triggers: [
      {
        id: 'hint_shutter',
        once: true,
        when: { zMin: 12 },
        prompt: {
          title: 'Shuttered Archway',
          body: 'Pull the west lever to drop the shutter, then aim the Sun Mirror north when the cloud clears.',
          short: 'Drop the shutter, then aim the Sun Mirror north.',
          at: [lx, lz],
          demo: { kind: 'use', from: [0, 20] },
          tone: 'info',
          dur: 6,
        },
      },
    ],
  });
}

// ------------------------------------------------------------------ Bucket B: Pergola Canopy + Sun Seal
function makeCanopyCandidate({
  candidateId,
  title,
  thinkLampAt,
  cleatAt,
  chargeSec,
  cloudPeriod,
  cloudPhase,
  cloudR,
}) {
  const [tx, tz] = thinkLampAt;
  const [cx, cz] = cleatAt;
  return baseLevel({
    candidateId,
    name: `The Hushed Village · ${title}`,
    sub: `${candidateId} · Pergola Canopy & Sun Seal`,
    intro: 'Draw back the pergola canopy, watch the drifting cloud, and hold the Sun Seal in clear light.',
    outro: 'The Sun Seal blazes gold and unbars the gate.',
    zMax: 68,
    goalZ: 62,
    switches: [
      { sw: 0, name: 'Pergola Canopy Cleat' },
      { sw: 1, name: 'Courtyard Sun Seal (Exit Gate)' },
    ],
    lamps: [
      { x: tx, z: tz, kind: 'post', name: 'Pergola Lamp' },
      { x: 0, z: 62, kind: 'shrine', name: 'Village Shrine', goal: true },
    ],
    surfaces: [
      { rect: [-2.2, 4, 2.2, 62], surface: 'stone' },
      { rect: [-5.6, 27, 5.6, 39], surface: 'stone' },
    ],
    // Grounded timber pergola (ZERO floating geometry):
    // 4 solid corner posts at (+-5.2, 28) & (+-5.2, 38), y=0..4.45
    // 2 overhead track rails spanning x=-5.425..5.425 at z=28 & z=38, y=4.1..4.45
    walls: [
      {
        id: 'pergola_post_sw',
        height: 4.45,
        thick: 0.45,
        color: 0x6f5239,
        occlude: true,
        castShadow: true,
        segments: [[-5.2, 27.775, -5.2, 28.225]],
      },
      {
        id: 'pergola_post_se',
        height: 4.45,
        thick: 0.45,
        color: 0x6f5239,
        occlude: true,
        castShadow: true,
        segments: [[5.2, 27.775, 5.2, 28.225]],
      },
      {
        id: 'pergola_post_nw',
        height: 4.45,
        thick: 0.45,
        color: 0x6f5239,
        occlude: true,
        castShadow: true,
        segments: [[-5.2, 37.775, -5.2, 38.225]],
      },
      {
        id: 'pergola_post_ne',
        height: 4.45,
        thick: 0.45,
        color: 0x6f5239,
        occlude: true,
        castShadow: true,
        segments: [[5.2, 37.775, 5.2, 38.225]],
      },
      {
        id: 'pergola_rail_s',
        y: 4.1,
        height: 0.35,
        thick: 0.45,
        color: 0x5c432d,
        occlude: true,
        castShadow: true,
        segments: [[-5.425, 28, 5.425, 28]],
      },
      {
        id: 'pergola_rail_n',
        y: 4.1,
        height: 0.35,
        thick: 0.45,
        color: 0x5c432d,
        occlude: true,
        castShadow: true,
        segments: [[-5.425, 38, 5.425, 38]],
      },
    ],
    movers: [
      {
        id: 'exitGate',
        audioKind: 'gate',
        motion: {
          type: 'keys',
          period: 1,
          unit: 'f',
          mode: 'clamp',
          trigger: { allSw: [1], on: 1, rest: 0 },
          keys: [
            { at: 0, p: [0, 0, 50] },
            { at: 1, p: [0, -4.5, 50] },
          ],
        },
        target: { kind: 'wall', size: [3.4, 3.2, 0.7], occlude: false, color: 0x7c7b74 },
      },
      // Sliding shade canopy riding directly ON the two overhead rails (z=28..38, y=4.2..4.48).
      // Slides from x=0 (covering Sun Seal at (0, 33)) to x=-2.9 (inside [-5.2, 5.2] posts, uncovering Sun Seal).
      {
        id: 'pergolaCanopy',
        audioKind: 'louvre',
        motion: {
          type: 'keys',
          period: 1,
          unit: 'f',
          mode: 'clamp',
          trigger: { sw: 0, on: 1, rest: 0 },
          keys: [
            { at: 0, p: [0, 4.2, 33] },
            { at: 1, p: [-2.9, 4.2, 33] },
          ],
        },
        target: { kind: 'wall', size: [4.6, 0.28, 10.0], occlude: true, color: 0xa4825b },
      },
      {
        id: 'pergolaCloud',
        audioKind: 'cloud',
        telegraph: { lead: 2.5 },
        motion: {
          type: 'path',
          points: [
            [4.8, 29, 44],
            [-4.8, 29, 24],
          ],
          period: cloudPeriod,
          phase: cloudPhase,
          mode: 'pingpong',
          ease: 'smooth',
        },
        target: { kind: 'cloud', r: cloudR, sy: 0.35, t: 0.06, puffs: 5 },
      },
    ],
    navigation: {
      start: [0, 5.2],
      goal: [0, 62],
      anchors: [
        { name: 'lamp_think', at: [tx, tz] },
        {
          name: 'canopy_cleat',
          at: [cx, cz],
          act: { sw: 0, kind: 'set', v: 1, label: 'Pull Canopy Cleat' },
        },
        {
          name: 'sun_seal',
          at: [0, 33],
          act: {
            sw: 1,
            kind: 'set',
            v: 1,
            label: 'Charge Sun Seal',
            needsSun: true,
            dur: chargeSec,
            needsSw: [0],
          },
        },
        { name: 'gate_s', at: [0, 48] },
        { name: 'gate_n', at: [0, 52] },
      ],
      lattice: {
        x: [-6, 6],
        z: [6, 62],
        step: 3,
        inBoundsPad: 0.8,
        anchorClear: 2.0,
        link: 5.5,
        sampleStep: 0.5,
      },
      blockers: [
        { from: [-8, 50], to: [8, 50], radius: 0.9, note: 'exit gate line' },
        { from: [-5.45, 28], to: [-4.95, 28], radius: 0.4, note: 'pergola post sw' },
        { from: [4.95, 28], to: [5.45, 28], radius: 0.4, note: 'pergola post se' },
        { from: [-5.45, 38], to: [-4.95, 38], radius: 0.4, note: 'pergola post nw' },
        { from: [4.95, 38], to: [5.45, 38], radius: 0.4, note: 'pergola post ne' },
      ],
      jumps: [],
      links: [
        ['start', 'lamp_think'],
        ['lamp_think', 'sun_seal'],
        ['canopy_cleat', 'sun_seal'],
      ],
    },
    gates: [
      {
        id: 'exitGate',
        trial: 'trial1_canopy_seal',
        nav: ['gate_s', 'gate_n'],
        solverNeeds: [1],
        gameNeeds: [1],
        barrier: { lz: 50, halfOpen: 1.7 },
      },
    ],
    trials: [
      {
        id: 'trial1_canopy_seal',
        trialNum: 1,
        name: 'Pergola Sun Seal',
        logic: { sets: [0, 1], reads: [0, 1], unlocks: 'exitGate' },
        gate: {
          id: 'exitGate',
          trialNum: 1,
          name: 'Pergola Gate',
          lx: 0,
          lz: 50,
          width: 3.4,
          orbs: [{ id: 'exit_sun_orb', polarity: 'sun', swIdx: 1 }],
        },
        // Small grounded counterweight cleat beside the SE post controlled by the lever at (cx, cz)
        shutters: [
          {
            id: 'canopy_cleat_weight',
            name: 'Canopy Cleat',
            swIdx: 0,
            lx: 5.2,
            lz: 28.8,
            w: 0.44,
            h: 0.72,
            d: 0.44,
            slideOffset: [0, 0.42, 0],
            leverLx: cx,
            leverLz: cz,
            conduitPoints: [
              [cx, cz],
              [5.2, 28.8],
            ],
          },
        ],
        sunSeals: [
          {
            id: 'pergola_sun_seal',
            name: 'Courtyard Sun Seal',
            swIdx: 1,
            lx: 0,
            lz: 33,
            chargeSec,
            radius: 1.6,
            conduitPoints: [
              [0, 33],
              [0, 49.5],
            ],
          },
        ],
      },
    ],
    triggers: [
      {
        id: 'hint_canopy',
        once: true,
        when: { zMin: 12 },
        prompt: {
          title: 'Pergola Sun Seal',
          body: 'Pull the east cleat to slide the pergola canopy back, then stand on the Sun Seal in unbroken light.',
          short: 'Slide the canopy open, then charge the Sun Seal.',
          at: [cx, cz],
          demo: { kind: 'use', from: [0, 22] },
          tone: 'info',
          dur: 6,
        },
      },
    ],
  });
}

// ------------------------------------------------------------------ Bucket C: Dual Polarity (Sun + Eclipse)
function makePolarityCandidate({
  candidateId,
  title,
  sunDur,
  eclipseDur,
  monolithH,
}) {
  return baseLevel({
    candidateId,
    name: `The Hushed Village · ${title}`,
    sub: `${candidateId} · Dual-Polarity Courtyard`,
    intro: 'Catch the Golden Sun on the west prism and wait safely for the Eclipse to charge the east prism.',
    outro: 'Sun and Eclipse lock in harmony — the dual-orb gate descends.',
    zMax: 72,
    goalZ: 66,
    switches: [
      { sw: 0, name: 'West Solar Receptor' },
      { sw: 1, name: 'East Eclipse Receptor' },
    ],
    lamps: [
      { x: -5.2, z: 22, kind: 'post', name: 'West Sanctuary Lamp' },
      { x: 5.2, z: 22, kind: 'post', name: 'East Sanctuary Lamp' },
      { x: 0, z: 66, kind: 'shrine', name: 'Village Shrine', goal: true },
    ],
    surfaces: [
      { rect: [-5.5, 20, -2.0, 52], surface: 'stone' },
      { rect: [2.0, 20, 5.5, 52], surface: 'stone' },
      { rect: [-2.2, 4, 2.2, 66], surface: 'stone' },
    ],
    // Grounded low central sundial plinth dividing the Sun and Eclipse mirror lanes (y=0..monolithH)
    walls: [
      {
        id: 'courtyard_monolith',
        height: monolithH,
        thick: 0.9,
        color: 0x7d7a74,
        occlude: true,
        castShadow: true,
        segments: [[0, 35.2, 0, 36.8]],
      },
    ],
    movers: [
      {
        id: 'exitGate',
        audioKind: 'gate',
        motion: {
          type: 'keys',
          period: 1,
          unit: 'f',
          mode: 'clamp',
          trigger: { allSw: [0, 1], on: 1, rest: 0 },
          keys: [
            { at: 0, p: [0, 0, 52] },
            { at: 1, p: [0, -4.5, 52] },
          ],
        },
        target: { kind: 'wall', size: [3.6, 3.2, 0.7], occlude: false, color: 0x6f687a },
      },
    ],
    navigation: {
      start: [0, 5.2],
      goal: [0, 66],
      anchors: [
        { name: 'lamp_west', at: [-5.2, 22] },
        { name: 'lamp_east', at: [5.2, 22] },
        {
          name: 'sun_mirror',
          at: [-3.8, 29],
          act: {
            sw: 0,
            kind: 'set',
            v: 1,
            label: 'Aim Sun Mirror',
            needsSun: true,
            dur: sunDur,
          },
        },
        {
          name: 'eclipse_mirror',
          at: [3.8, 29],
          act: {
            sw: 1,
            kind: 'set',
            v: 1,
            label: 'Aim Eclipse Mirror',
            needsEclipse: true,
            dur: eclipseDur,
          },
        },
        { name: 'gate_s', at: [0, 50] },
        { name: 'gate_n', at: [0, 54] },
      ],
      lattice: {
        x: [-6, 6],
        z: [6, 66],
        step: 3,
        inBoundsPad: 0.8,
        anchorClear: 2.0,
        link: 5.5,
        sampleStep: 0.5,
      },
      blockers: [
        { from: [-8, 52], to: [8, 52], radius: 0.9, note: 'exit gate line' },
        { from: [0, 33.8], to: [0, 38.2], radius: 0.85, note: 'central monolith' },
      ],
      jumps: [],
      links: [
        ['lamp_west', 'sun_mirror'],
        ['lamp_east', 'eclipse_mirror'],
      ],
    },
    gates: [
      {
        id: 'exitGate',
        trial: 'trial1_dual_polarity',
        nav: ['gate_s', 'gate_n'],
        solverNeeds: [0, 1],
        gameNeeds: [0, 1],
        barrier: { lz: 52, halfOpen: 1.8 },
      },
    ],
    trials: [
      {
        id: 'trial1_dual_polarity',
        trialNum: 1,
        name: 'Twin Polarity Courtyard',
        logic: { sets: [0, 1], reads: [0, 1], unlocks: 'exitGate' },
        gate: {
          id: 'exitGate',
          trialNum: 1,
          name: 'Twin Polarity Gate',
          lx: 0,
          lz: 52,
          width: 3.6,
          orbs: [
            { id: 'exit_sun_orb', polarity: 'sun', swIdx: 0 },
            { id: 'exit_eclipse_orb', polarity: 'eclipse', swIdx: 1 },
          ],
        },
        receptors: [
          {
            id: 'west_sun_rec',
            name: 'West Solar Receptor',
            polarity: 'sun',
            lx: -3.8,
            lz: 43,
            swIdx: 0,
            hoodOpenDir: '-z',
            conduitPoints: [
              [-3.8, 43],
              [-3.8, 48],
              [-1.2, 51.5],
            ],
          },
          {
            id: 'east_eclipse_rec',
            name: 'East Eclipse Receptor',
            polarity: 'eclipse',
            lx: 3.8,
            lz: 43,
            swIdx: 1,
            hoodOpenDir: '-z',
            conduitPoints: [
              [3.8, 43],
              [3.8, 48],
              [1.2, 51.5],
            ],
          },
        ],
        mirrors: [
          {
            id: 'west_sun_mirror',
            name: 'West Sun Mirror',
            polarity: 'sun',
            lx: -3.8,
            lz: 29,
            yawAngles: [-0.85, 0, 0.85],
            initialIdx: 0,
            solutionIdx: 1,
            targetReceptorId: 'west_sun_rec',
            maxRange: 18,
            swIdx: 0,
          },
          {
            id: 'east_eclipse_mirror',
            name: 'East Eclipse Mirror',
            polarity: 'eclipse',
            lx: 3.8,
            lz: 29,
            yawAngles: [0.85, 0, -0.85],
            initialIdx: 0,
            solutionIdx: 1,
            targetReceptorId: 'east_eclipse_rec',
            maxRange: 18,
            swIdx: 1,
          },
        ],
      },
    ],
    triggers: [
      {
        id: 'hint_polarity',
        once: true,
        when: { zMin: 12 },
        prompt: {
          title: 'Twin Polarity',
          body: 'Use the flanking Lamps to wait calmly: fire the West Sun Mirror in daylight and the East Eclipse Mirror during Anti-Sun.',
          short: 'West prism in Sun; East prism in Eclipse.',
          at: [0, 29],
          demo: { kind: 'beacon' },
          tone: 'info',
          dur: 6,
        },
      },
    ],
  });
}

// ------------------------------------------------------------------ Generate all 6 candidates
const candidates = {
  'shutter-a1': makeShutterCandidate({
    candidateId: 'shutter-a1',
    title: 'Shutter A1',
    leverAt: [-4.8, 22],
    thinkLampAt: [4.8, 18],
    cloudPeriod: 28,
    cloudPhase: 0.32,
    cloudR: 5.4,
    mirrorDur: 1.2,
  }),
  'shutter-a2': makeShutterCandidate({
    candidateId: 'shutter-a2',
    title: 'Shutter A2',
    leverAt: [-4.6, 24],
    thinkLampAt: [4.6, 19],
    cloudPeriod: 24,
    cloudPhase: 0.04,
    cloudR: 5.4,
    mirrorDur: 1.5,
  }),
  'canopy-b1': makeCanopyCandidate({
    candidateId: 'canopy-b1',
    title: 'Canopy B1',
    thinkLampAt: [-4.8, 20],
    cleatAt: [4.8, 30],
    chargeSec: 1.2,
    cloudPeriod: 28,
    cloudPhase: 0.30,
    cloudR: 5.4,
  }),
  'canopy-b2': makeCanopyCandidate({
    candidateId: 'canopy-b2',
    title: 'Canopy B2',
    thinkLampAt: [-4.6, 21],
    cleatAt: [4.8, 30],
    chargeSec: 1.5,
    cloudPeriod: 24,
    cloudPhase: 0.21,
    cloudR: 5.4,
  }),
  'polarity-c1': makePolarityCandidate({
    candidateId: 'polarity-c1',
    title: 'Polarity C1',
    sunDur: 0.6,
    eclipseDur: 0.6,
    monolithH: 1.4,
  }),
  'polarity-c2': makePolarityCandidate({
    candidateId: 'polarity-c2',
    title: 'Polarity C2',
    sunDur: 0.6,
    eclipseDur: 0.8,
    monolithH: 1.6,
  }),
};

const heights = buildHeights();
fs.writeFileSync(path.join(VILLAGE_DIR, 'heights.json'), JSON.stringify(heights, null, 2) + '\n');

for (const [id, data] of Object.entries(candidates)) {
  fs.writeFileSync(path.join(CAND_DIR, `${id}.json`), JSON.stringify(data, null, 2) + '\n');
}

// Seed a/b/c + default level.json on first run so TypeScript builds before rank-village-variants.mjs overwrites them.
const seeds = {
  a: candidates['shutter-a1'],
  b: candidates['canopy-b1'],
  c: candidates['polarity-c1'],
};
for (const [slot, data] of Object.entries(seeds)) {
  const p = path.join(VARIANTS_DIR, `${slot}.json`);
  if (!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
}
const defaultPath = path.join(VILLAGE_DIR, 'level.json');
if (!fs.existsSync(defaultPath) || process.argv.includes('--seed-default')) {
  fs.writeFileSync(defaultPath, JSON.stringify(candidates['shutter-a1'], null, 2) + '\n');
}

console.log(
  `[gen-village-greybox] wrote heights.json (9x39) and ${Object.keys(candidates).length} candidates: ${Object.keys(candidates).join(', ')}`
);
