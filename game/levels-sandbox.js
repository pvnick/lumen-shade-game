// Lumen v7 URL-only sandbox level (?level=sandbox-movers).
// Demonstrates: startLamp, maze walls, two suns (good east + evil west), drifting cloud,
// moving gate wall, timed bridging platform over a pit, and drainMul.

const OX = 9000, OZ = 0;

const sandboxMovers = {
  id: 'sandbox-movers',
  name: 'Sandbox: Movers',
  sub: 'Two suns, drifting shade, a sliding gate, and a timed bridge',
  goalName: 'Sandbox Bloom',
  intro: 'Cross the sunlit yard to the <b>Sandbox Bloom</b>. A red <b>west sun</b> burns away Foto\'s light wherever walls do not shield him. Watch the <b>drifting cloud</b>, wait for the <b>sliding gate</b> to open, use the <b>east cover wall</b>, and cross when the <b>bridging slab</b> docks.',
  outro: 'Foto crossed the moving maze and reached the Sandbox Bloom.',
  origin: [OX, OZ],
  day: 120,
  night: 30,
  startF: 0.1,
  floorY: -12,
  killY: -6,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, evil: 22 },
  drainMul: 1.5,
  theme: {
    skyTop: 0x4a86c0,
    skyHor: 0xffe0c0,
    skyMix: 0.5,
    fog: 0xbfd8c8,
    fogMix: 0.55,
    fogNear: 55,
    fogFar: 220,
    hemi: 1.0,
    sun: 1.1,
  },
  startLamp: {
    x: -1.4,
    z: 0,
    y: 0,
    kind: 'shrine',
    name: 'Dawn Bastion',
    face: 0,
    offset: [1.4, 0],
  },
  bounds: [OX - 17.5, OX + 17.5, OZ - 5.5, OZ + 65.5],
  suns: {
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xff3a2a,
      intensity: 1,
      effect: 'drain',
      rate: 40,
      threshold: 0.26,
      window: [0.04, 0.96],
      motion: { type: 'arc', az: [180, 0], el: 50, window: [0.04, 0.96] },
    },
  },
  walls: [
    // Tall west shield walls (block the red western evil sun while staying open to the eastern good sun)
    {
      height: 7.5,
      thick: 1.0,
      color: 0xa89f96,
      segments: [
        [-4.5, -4, -4.5, 18],   // shields start shrine + cloud stretch from west sun
        [3.2, 26.5, 3.2, 42],   // shields the covered east corridor from west sun (open south z=20..26.5 & north z=42..46)
        [-3.2, 38, -3.2, 46],   // shields the pit waiting ledge + south bridge approach from west sun
        [-3.2, 54, -3.2, 63],   // shields the goal island from west sun
      ],
    },
    // Corridor pinch walls around z = 20 (leaving x in [-3, 3] for the sliding gate wall) + perimeter curbs
    {
      height: 4.5,
      thick: 1.0,
      color: 0xb8aea0,
      segments: [
        [-17.5, 20, -3.5, 20],
        [3.5, 20, 17.5, 20],
        [-17.5, -5.5, 17.5, -5.5],
        [17.5, -5.5, 17.5, 46],
        [-17.5, -5.5, -17.5, 46],
      ],
    },
  ],
  movers: [
    // Drifting cloud sweeping across the sunlit stretch around (0, 0, 10)
    {
      id: 'cloud1',
      motion: {
        type: 'path',
        points: [[-8, 6.5, 8], [14, 6.5, 8]],
        period: 20,
        phase: 0,
        mode: 'pingpong',
        ease: 'linear',
      },
      target: { kind: 'cloud', r: 4.8, sy: 0.35, t: 0.1, puffs: 5, color: 0xf4f0ff },
    },
    // Moving gate wall blocking the corridor at z = 20 on an immediate rush, then sliding open
    {
      id: 'gateWall',
      motion: {
        type: 'path',
        points: [[0, 0, 20], [9.5, 0, 20]],
        period: 32,
        phase: 0.53,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'wall', size: [6.4, 4.5, 1.2], color: 0x7e7688, collide: true, occlude: true },
    },
    // Timed bridging platform sliding across the pit (z = 46..54) with dwell
    {
      id: 'bridgePlat',
      motion: {
        type: 'keys',
        period: 24,
        unit: 'f',
        mode: 'loop',
        ease: 'smooth',
        keys: [
          { at: 0.00, p: [11, -0.5, 50] },
          { at: 0.30, p: [11, -0.5, 50] },
          { at: 0.44, p: [0, -0.5, 50] },
          { at: 0.86, p: [0, -0.5, 50] },
          { at: 0.98, p: [11, -0.5, 50] },
          { at: 1.00, p: [11, -0.5, 50] },
        ],
      },
      target: { kind: 'platform', size: [4.2, 0.5, 8.6], color: 0xc8a46e, occlude: false, thin: true },
    },
  ],
  zones: [
    // Shaded approaches flanking the exposed west yard (evil sun + shade stacks to -61/s; yard (-12,35) stays open sun+evil)
    { id: 'yardShadeS', kind: 'shade', mech: 'static', shape: { type: 'box', x: -10.5, z: 26.5, w: 13, d: 8 } },
    { id: 'yardShadeN', kind: 'shade', mech: 'static', shape: { type: 'box', x: -10.5, z: 42.5, w: 13, d: 7 } },
  ],
  marks: [
    { f: 0.22, color: '#9ef7ff', label: 'G' },
    { f: 0.5, color: '#ff6a5a', label: 'R' },
  ],
  swInit: () => [],
  build(K, w) {
    const { THREE } = K;
    w.bounds = sandboxMovers.bounds;
    w.floorSurface = 'stone';

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xc8d0b8,
      roughness: 0.95,
      map: K.dreamTex('stone', 8),
      normalMap: K.dreamNormal('stone', 8, 3),
    });
    const goalMat = new THREE.MeshStandardMaterial({
      color: 0xd4dcb8,
      roughness: 0.92,
      map: K.dreamTex('stone', 4),
      normalMap: K.dreamNormal('stone', 4, 3),
    });

    // Main floor slab (z in [-6, 46], top y = 0)
    K.box(OX + 0, -2, OZ + 20, 36, 2, 52, floorMat, 0, { occlude: false, surface: 'stone' });
    // Goal island slab (z in [54, 66], top y = 0), separated by an 8 m pit (z in [46, 54])
    K.box(OX + 0, -2, OZ + 60, 20, 2, 12, goalMat, 0, { occlude: false, surface: 'stone' });

    // Pit visual chasm backdrop (deep below killY, non-colliding)
    const pitMat = new THREE.MeshBasicMaterial({ color: 0x1a1528 });
    const pitBed = new THREE.Mesh(new THREE.PlaneGeometry(80, 24), pitMat);
    pitBed.rotation.x = -Math.PI / 2;
    pitBed.position.set(OX, -12, OZ + 50);
    w.group.add(pitBed);

    // Goal bloom on the goal island at (0, 0, 60)
    {
      const g = new THREE.Group();
      g.position.set(OX, 0, OZ + 60);
      w.group.add(g);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.16, 1.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a8a4a }),
      );
      stem.position.y = 0.8;
      g.add(stem);
      const bloom = new THREE.Group();
      bloom.position.y = 1.8;
      g.add(bloom);
      const pm = new THREE.MeshStandardMaterial({
        color: 0xfff2c0,
        emissive: 0xffc860,
        emissiveIntensity: 1.6,
      });
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm);
        p.scale.set(0.5, 0.16, 1.1);
        const a = (i / 6) * Math.PI * 2;
        p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55);
        p.rotation.y = a;
        bloom.add(p);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: K.glowTex,
        color: 0xffe0a0,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      glow.scale.setScalar(4);
      bloom.add(glow);
      w.bloom = bloom;
      w.goal = { x: OX, y: 0, z: OZ + 60, r: 3.0 };
    }

    // Navigation graph for the solver
    const nodes = [], edges = [], id = {};
    const N = (name, x, y, z, extra = {}) => {
      id[name] = nodes.length;
      nodes.push({ name, p: [OX + x, y, OZ + z], ...extra });
      return id[name];
    };
    const E = (a, b, kind = 'walk', extra = {}) => {
      edges.push({ a: id[a], b: id[b], kind, ...extra });
    };

    N('start', 0, 0, 0);
    N('cloud_spot', 0, 0, 10);
    N('pre_gate', 0, 0, 17);
    N('post_gate', 0, 0, 23);

    // Covered east corridor (shielded from western evil sun by the wall at x = 3.2)
    N('cover_s', 6.5, 0, 23.5);
    N('cover', 6.5, 0, 35);
    N('cover_n', 6.5, 0, 44);

    // Exposed west yard (open to BOTH good sun and red evil sun; fatal if forced through)
    N('yard_s', -12, 0, 26);
    N('yard', -12, 0, 35);
    N('yard_n', -12, 0, 44);

    // Pit crossing & goal
    N('pit_s', 0, 0, 45);
    N('pit_n', 0, 0, 55);
    N('goal', 0, 0, 60);

    E('start', 'cloud_spot');
    E('cloud_spot', 'pre_gate');
    E('pre_gate', 'post_gate', 'walk', {
      gate: w2 => w2.v7.clear('gateWall', 0, 17, 0, 23, 0.5),
      gateAll: true,
      gateName: 'sliding gate wall',
    });

    // Covered route
    E('post_gate', 'cover_s');
    E('cover_s', 'cover');
    E('cover', 'cover_n');
    E('cover_n', 'pit_s');

    // Exposed yard route (longer & fully exposed to evil sun)
    E('post_gate', 'yard_s');
    E('yard_s', 'yard');
    E('yard', 'yard_n');
    E('yard_n', 'pit_s');

    // Timed bridge across the pit
    E('pit_s', 'pit_n', 'walk', {
      gate: w2 => w2.v7.near('bridgePlat', 0, 50, 1.0),
      gateAll: true,
      gateName: 'bridging platform',
    });
    E('pit_n', 'goal');

    w.nav = { nodes, edges, start: id.start, goal: id.goal, id };
  },
  reset(w) {
    w.sw = sandboxMovers.swInit();
  },
  apply() {},
  tick(w, K, dt) {
    if (w.bloom) w.bloom.rotation.y += dt * 0.6;
  },
};

const ZOX = 9400, ZOZ = 0;

// Second URL-only sandbox (?level=sandbox-zones) demonstrating v7 phase-2 pieces:
// static umbral wall band, swaying band, rotating sector rotor, eclipse window, umbral perimeter walls,
// tug-of-war front + permanent brazier, moving-zone telegraphs, and startLamp by lamp name.
const sandboxZones = {
  id: 'sandbox-zones',
  name: 'Sandbox: Zones',
  sub: 'Umbral wall band, swaying shade, rotor, eclipse, and brazier front',
  goalName: 'Zones Bloom',
  intro: 'Cross the umbral gallery to the <b>Zones Bloom</b>. Route around the <b>static umbral band</b>, time the <b>swaying band</b> and <b>orrery rotor</b>, wait out the <b>eclipse</b> at a lamp, and light the <b>Sun Brazier</b> on the ebb to drive back the dark front.',
  outro: 'Foto mastered the umbral zones and reached the Zones Bloom.',
  origin: [ZOX, ZOZ],
  day: 120,
  night: 30,
  startF: 0.37,
  floorY: -12,
  killY: -6,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50 },
  drainMul: 1.25,
  theme: {
    skyTop: 0x3e6ca8,
    skyHor: 0xf4d8c4,
    skyMix: 0.5,
    fog: 0xb6c4d4,
    fogMix: 0.55,
    fogNear: 55,
    fogFar: 220,
    hemi: 1.0,
    sun: 1.1,
  },
  startLamp: {
    lamp: 'Zone Hearth',
    offset: [0, 1.3],
  },
  bounds: [ZOX - 13.5, ZOX + 13.5, ZOZ - 5.5, ZOZ + 84.5],
  eclipse: {
    windows: [[0.40, 0.47]],
    swell: 4,
    dim: 'dapple',
    lead: 2.75,
  },
  walls: [
    {
      id: 'gallery_perimeter',
      height: 3.6,
      thick: 1.0,
      color: 0x8e869c,
      umbral: true,
      segments: [
        [-13.5, -5.5, -13.5, 84.5],
        [13.5, -5.5, 13.5, 84.5],
        [-13.5, -5.5, 13.5, -5.5],
        [-13.5, 84.5, 13.5, 84.5],
      ],
    },
  ],
  braziers: [
    { id: 'terraceBrazier', x: -5, z: 62.5, y: 0, sw: 0, name: 'Terrace Brazier' },
  ],
  zones: [
    // 1. Static umbral wall band across the center (drains 50/s + half-speed drag)
    {
      id: 'staticBand',
      kind: 'wall',
      mech: 'static',
      shape: { type: 'band', axis: 'x', center: 0, width: 6 },
      rect: [-8, 10, 8, 22],
    },
    // 2. Swaying umbral wall band across the corridor
    {
      id: 'swayBand',
      kind: 'wall',
      shape: { type: 'band', axis: 'z', center: 29, width: 3.5 },
      rect: [-12, 23, 12, 35],
      mech: { type: 'sway', amp: 4.5, period: 12, phase: 2.5 },
      telegraph: { lead: 2.75, text: 'Swaying umbral band approaching' },
    },
    // 3. Rotating two-arm sector rotor
    {
      id: 'orreryRotor',
      kind: 'wall',
      shape: { type: 'sector', cx: 0, cz: 46, r0: 1.2, r1: 9.0, arms: 2, armW: 48 },
      rect: [-12, 36.5, 12, 55.5],
      mech: { type: 'rotor', period: 18, phase: 3.0 },
      telegraph: { lead: 2.75, text: 'Orrery rib sweeping' },
    },
    // 4. Tug-of-war dark front driven back permanently by Terrace Brazier (sw[0])
    {
      id: 'darkFront',
      kind: 'wall',
      rect: [-12, 58, 12, 82],
      mech: {
        type: 'front',
        axis: 'z',
        dir: -1,
        base: 18,
        push: 18,
        braziers: [0],
        amp: 3.5,
        period: 16,
        phase: 0,
        nightPush: 2,
        eclipsePush: 4,
      },
      telegraph: { lead: 2.75, text: 'Dark front surging' },
    },
  ],
  marks: [
    { f: 0.40, color: '#a878ff', label: 'E' },
    { f: 0.47, color: '#ffd34d', label: 'S' },
  ],
  swInit: () => [0],
  build(K, w) {
    const { THREE } = K;
    w.bounds = sandboxZones.bounds;
    w.floorSurface = 'stone';

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xc2c8bc,
      roughness: 0.94,
      map: K.dreamTex('stone', 8),
      normalMap: K.dreamNormal('stone', 8, 3),
    });
    K.box(ZOX, -2, ZOZ + 39.5, 28, 2, 91, floorMat, 0, { occlude: false, surface: 'stone' });

    // Start lamp (referenced by name in def.startLamp) + mid-level lamps (absolute wards)
    K.lamp(ZOX, 0, ZOZ + 0, 'shrine', 'Zone Hearth');
    K.lamp(ZOX, 0, ZOZ + 36, 'post', 'Plaza Lamp');
    K.lamp(ZOX - 5, 0, ZOZ + 56.5, 'post', 'Terrace Lamp');

    // Goal bloom at (0, 0, 77)
    {
      const g = new THREE.Group();
      g.position.set(ZOX, 0, ZOZ + 77);
      w.group.add(g);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.16, 1.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a8a4a }),
      );
      stem.position.y = 0.8;
      g.add(stem);
      const bloom = new THREE.Group();
      bloom.position.y = 1.8;
      g.add(bloom);
      const pm = new THREE.MeshStandardMaterial({
        color: 0xfff2c0,
        emissive: 0xffc860,
        emissiveIntensity: 1.6,
      });
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm);
        p.scale.set(0.5, 0.16, 1.1);
        const a = (i / 6) * Math.PI * 2;
        p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55);
        p.rotation.y = a;
        bloom.add(p);
      }
      w.bloom = bloom;
      w.goal = { x: ZOX, y: 0, z: ZOZ + 77, r: 3.0 };
    }

    // Navigation graph for the solver
    const nodes = [], edges = [], id = {};
    const N = (name, x, y, z, extra = {}) => {
      id[name] = nodes.length;
      nodes.push({ name, p: [ZOX + x, y, ZOZ + z], ...extra });
      return id[name];
    };
    const E = (a, b, kind = 'walk', extra = {}) => {
      edges.push({ a: id[a], b: id[b], kind, ...extra });
    };

    N('start', 0, 0, 1.3);
    N('pre_band', 0, 0, 8);
    // Direct lethal center path through static umbral wall band
    N('band_mid', 0, 0, 16);
    // Safe east detour around the static umbral wall band
    N('detour_s', 7.5, 0, 10);
    N('detour', 7.5, 0, 16);
    N('detour_n', 7.5, 0, 22);
    N('post_band', 0, 0, 24);
    N('sway_mid', 0, 0, 29);
    N('plaza_lamp', 0, 0, 36);
    N('rotor_e', 5.5, 0, 46);
    N('post_rotor', 0, 0, 56);
    N('terrace_lamp', -5, 0, 56.5);
    N('brazier', -5, 0, 62.5, { act: { sw: 0, kind: 'set', label: 'light Terrace Brazier' } });
    N('front_mid', 0, 0, 70);
    N('goal', 0, 0, 77);

    E('start', 'pre_band');
    E('pre_band', 'band_mid');
    E('band_mid', 'post_band');
    E('pre_band', 'detour_s');
    E('detour_s', 'detour');
    E('detour', 'detour_n');
    E('detour_n', 'post_band');
    E('post_band', 'sway_mid');
    E('sway_mid', 'plaza_lamp');
    E('plaza_lamp', 'rotor_e');
    E('rotor_e', 'post_rotor');
    E('post_rotor', 'terrace_lamp');
    E('terrace_lamp', 'brazier');
    E('brazier', 'front_mid');
    E('post_rotor', 'front_mid');
    E('front_mid', 'goal');

    w.nav = { nodes, edges, start: id.start, goal: id.goal, id };
  },
  reset(w) {
    w.sw = sandboxZones.swInit();
  },
  apply() {},
  tick(w, K, dt) {
    if (w.bloom) w.bloom.rotation.y += dt * 0.6;
  },
};

// ================================================================ Sandbox: Terrain (?level=sandbox-terrain)
// Exercises continuous heightfield, gentle slopes (<=20 deg), steep cliff walls (>35 deg),
// auto-step stairs (<=0.45 m), high ledges (>0.6 m), boxes & ramps on terrain, walkable polygon bounds,
// terrain self-occlusion, prop/lamp snapping, box/circle/polygon trigger prompts, and scripted evil-sun rise.
const TOX = 11000, TOZ = 0;

function buildSandboxTerrain() {
  const ox = -32, oz = -4, w = 64, d = 110, res = 1;
  const nx = w / res + 1, nz = d / res + 1;
  const heights = new Float32Array(nx * nz);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let iz = 0; iz < nz; iz++) {
    const z = oz + iz * res;
    for (let ix = 0; ix < nx; ix++) {
      const x = ox + ix * res;
      let y = 0;
      // 1. Gentle walkable hill (~15.6 deg max slope): rises 0 -> 2.4 m over z=12..22, holds, descends z=26..35
      if (z >= 12 && z <= 35 && Math.abs(x) <= 14) {
        const up = ss(12, 22, z);
        const dn = 1 - ss(26, 35, z);
        y = 2.4 * Math.min(up, dn);
      }
      // 2. Auto-step staircase (z=38..45): two 0.36 m steps (each <= 0.45 m auto-step limit)
      if (z >= 38 && z < 41 && Math.abs(x) <= 10) y = 0.36;
      if (z >= 41 && z <= 46 && Math.abs(x) <= 10) y = 0.72;
      // 3. High ledge at z=47..51 (+0.85 m jump step above 0.72 -> 1.57 m; requires jump)
      if (z >= 47 && z <= 51 && Math.abs(x) <= 10) y = 1.57;
      // Gentle descent from ledge back to 0 at z=52..57
      if (z > 51 && z <= 57 && Math.abs(x) <= 10) y = 1.57 * (1 - ss(51, 57, z));
      // 4. Steep ~50-deg test cliff face on east flank x >= 9..13 for z=2..30 (height 0 -> 4.8 m over 4 m)
      if (z >= 2 && z <= 30 && x >= 9) {
        const dx = Math.min(4, x - 9);
        y = Math.max(y, dx * 1.2);
      }
      // 5. Tall eastern ridge for terrain self-occlusion test at z=72..92, x=9..24 (rises to 11 m)
      if (z >= 72 && z <= 92 && x >= 9) {
        const ridgeZ = Math.min(ss(72, 76, z), 1 - ss(88, 92, z));
        const ridgeX = ss(9, 17, x);
        y = Math.max(y, 11.0 * ridgeX * ridgeZ);
      }
      // Outer canyon walls outside |x| > 16
      if (Math.abs(x) > 16) {
        y = Math.max(y, 8.0 * ss(16, 26, Math.abs(x)));
      }
      heights[iz * nx + ix] = +y.toFixed(3);
    }
  }
  return {
    origin: [ox, oz],
    size: [w, d],
    res,
    heights,
    surface: 'grass',
    maxSlopeDeg: 22,
    tex: 'ground_detail',
    tileSize: 8,
    paths: [{ width: 3.0, points: [[0, 4], [0, 96]] }],
  };
}

const SANDBOX_TERRAIN_POLY = [
  [-14, 0], [10, 0], [15, 10], [15, 96], [8, 102], [-8, 102], [-15, 96], [-15, 10],
];

const sandboxTerrain = {
  id: 'sandbox-terrain',
  name: 'Sandbox: Terrain',
  sub: 'Heightfield slopes, steps, ledges, boxes/ramps, polygon bounds, triggers & evil-sun rise',
  goalName: 'Terrain Bloom',
  intro: 'Test grounded terrain physics: gentle hills, auto-steps, ledges, ramps on terrain, steep cliff walls, walkable polygon bounds, diegetic trigger prompts, and a scripted Counter-Sun rise.',
  outro: 'Foto crossed the terrain proving ground.',
  origin: [TOX, TOZ],
  day: 120,
  night: 30,
  startF: 0.14,
  floorY: -12,
  killY: -10,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40 },
  drainMul: 1.5,
  theme: { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.5, fogNear: 60, fogFar: 220, hemi: 1.0, sun: 1.1 },
  terrain: buildSandboxTerrain(),
  bounds: { walkable: SANDBOX_TERRAIN_POLY, lips: 0.5 },
  startLamp: { x: 0, z: 4, kind: 'shrine', name: 'Terrain Dawn Lamp', face: 0, offset: [0, 1.2] },
  suns: {
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xb828ff,
      intensity: 1,
      effect: 'drain',
      rate: 40,
      threshold: 0.26,
      window: [0.02, 0.98],
      trigger: { sw: 0, on: 1 },
      motion: { type: 'arc', az: [180, 180], el: 28, window: [0.02, 0.98] },
    },
  },
  walls: [
    // West cover wall in Act 2 area so player can shelter from the scripted western evil sun
    { id: 'sbCoverWall', height: 5.5, thick: 1.4, color: 0x7d756c, segments: [[-4.5, 76, -4.5, 96]] },
  ],
  triggers: [
    {
      id: 'sb_trig_box',
      area: { type: 'box', x: 0, z: 14, w: 12, d: 5 },
      title: 'Slopes',
      desktop: 'Walk up the gentle hill with WASD (hold Shift to sprint).',
      touch: 'Push the Stick up the gentle hill (hold Sprint to run).',
      dur: 6,
    },
    {
      id: 'sb_trig_circle',
      area: { type: 'circle', x: 0, z: 40, r: 4.5 },
      title: 'Steps & Ledges',
      desktop: 'Low steps auto-climb; press Space to jump the higher ledge ahead.',
      touch: 'Low steps auto-climb; tap Jump for the higher ledge ahead.',
      dur: 6,
    },
    {
      id: 'sb_trig_poly',
      area: { type: 'polygon', points: [[-6, 56], [6, 56], [6, 62], [-6, 62]] },
      title: 'Ramps on Terrain',
      desktop: 'Cross the wooden ramp and stone deck built on top of the terrain.',
      touch: 'Cross the wooden ramp and stone deck built on top of the terrain.',
      dur: 6,
    },
    {
      id: 'sb_evil_rise',
      area: { type: 'box', x: 0, z: 74, w: 18, d: 6 },
      onTrigger: [
        { type: 'evilSunRise', sw: 0, lead: 2.75, announce: true, counterSunMode: 'full', text: 'Counter-Sun rising!' },
        { type: 'skyPreset', preset: 'crimson', fadeSec: 2.5 },
        { type: 'ambience', birds: 0, birdsFade: 1.5, dread: 0.75, dreadFade: 2.0 },
        { type: 'prompt', id: 'sb_evil_prompt', title: 'Counter-Sun', desktop: 'Stay east of the stone cover wall to block the red-violet sun.', touch: 'Stay east of the stone cover wall to block the red-violet sun.', dur: 7 },
      ],
    },
  ],
  swInit: () => [0],
  build(K, w) {
    const { THREE } = K;
    const ter = w.terrain;
    const gAt = (lx, lz) => ter ? ter.groundAt(TOX + lx, TOZ + lz) : 0;

    // Snapped mid-level lamp (y omitted -> auto-snaps to groundAt!)
    K.lamp(TOX + 0, null, TOZ + 72, 'post', 'Ridge Rest Lamp');

    // Box + Ramp seam test on top of terrain (z=59..70):
    // Ramp up from terrain (z=58) to platform top y=2.0 (z=63), stone box deck (z=63..67), ramp down to terrain (z=72)
    K.ramp(TOX + 0, gAt(0, 58), TOZ + 58, TOX + 0, 2.0, TOZ + 63, 3.6, 'wood');
    K.box(TOX + 0, 0, TOZ + 65, 4.2, 2.0, 4.2, K.mat.stone, 0, { surface: 'stone', occlude: false });
    K.ramp(TOX + 0, 2.0, TOZ + 67, TOX + 0, gAt(0, 72), TOZ + 72, 3.6, 'wood');

    // Snapped decorative props (y omitted -> auto-snaps to terrain!)
    K.artInst('Tree_Oak_A', { x: TOX - 12, z: TOZ + 18, yaw: 0.4, s: 1.1 }, { cast: false });
    K.artInst('Rock_A', { x: TOX + 7, z: TOZ + 22, yaw: 1.1, s: 0.8 }, { cast: false });

    // Goal bloom on terrain at (0, 94)
    const gy = gAt(0, 94);
    const g = new THREE.Group();
    g.position.set(TOX, gy, TOZ + 94);
    w.group.add(g);
    const bloom = new THREE.Group();
    bloom.position.y = 1.8;
    g.add(bloom);
    const pm = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffc860, emissiveIntensity: 1.6 });
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm);
      p.scale.set(0.5, 0.16, 1.1);
      const a = (i / 6) * Math.PI * 2;
      p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55);
      p.rotation.y = a;
      bloom.add(p);
    }
    w.bloom = bloom;
    w.goal = { x: TOX, y: gy, z: TOZ + 94, r: 3.0 };

    // Nav graph for solver verification (includes walkable hill, auto-steps, jump ledge, ramp/box, steep cliff negative, out-of-bounds negative, and evil-sun cover route)
    const nodes = [], edges = [], id = {};
    const N = (name, lx, lz, yOverride = null) => {
      id[name] = nodes.length;
      nodes.push({ name, p: [TOX + lx, yOverride != null ? yOverride : gAt(lx, lz), TOZ + lz] });
    };
    const E = (a, b, kind = 'walk', extra = {}) => { edges.push({ a: id[a], b: id[b], kind, ...extra }); };

    N('start', 0, 5.2);
    N('hill_foot', 0, 12);
    N('hill_top', 0, 23);
    N('hill_down', 0, 35);
    N('step1', 0, 39.5);
    N('step2', 0, 43.5);
    N('ledge_foot', 0, 46);
    N('ledge_top', 0, 49);
    N('ramp_s', 0, 57);
    N('deck_mid', 0, 65, 2.0);
    N('lamp_mid', 0, 72);
    N('valley_mid', 0, 84);
    N('goal', 0, 94);
    // Negative test nodes: up steep 50-deg cliff (should be rejected by solver!) & out-of-bounds
    N('cliff_top', 13, 14);
    N('oob_node', 20, 14);

    E('start', 'hill_foot');
    E('hill_foot', 'hill_top');
    E('hill_top', 'hill_down');
    E('hill_down', 'step1');
    E('step1', 'step2');
    E('step2', 'ledge_foot');
    E('ledge_foot', 'ledge_top', 'jump');
    E('ledge_top', 'ramp_s');
    E('ramp_s', 'deck_mid');
    E('deck_mid', 'lamp_mid');
    E('lamp_mid', 'valley_mid');
    E('valley_mid', 'goal');
    // Unwalkable test edges (solver should reject these)
    E('hill_foot', 'cliff_top');
    E('cliff_top', 'oob_node');

    w.nav = { nodes, edges, start: id.start, goal: id.goal, id };
    w.sw = sandboxTerrain.swInit();
  },
  reset(w) { w.sw = sandboxTerrain.swInit(); },
  apply() {},
  tick(w, K, dt) { if (w.bloom) w.bloom.rotation.y += dt * 0.6; },
};

export const SANDBOX_LEVELS = [sandboxMovers, sandboxZones, sandboxTerrain];
