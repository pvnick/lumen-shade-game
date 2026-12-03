// Level 1 shade-fingers layout + Stile cutscene (prototype, branch l1-shade-fingers).
// Static hands replace the old umbral wall boxes (umbralIntro, act3UmbralS, act3UmbralN) and give each hero oak its
// ordinary shadow; they are zone shapes { type: 'tris' } so the solver, the drain and the mesh share ONE triangle list.
// Linger hands (dynamic) reach for Foto only when he idles near a source, with a visible stir before they close.
import { makeObstacles, makeOut, buildHand, fan, indexTris, createShadeFingers } from './fingers.js';
import { L1_BEATS } from './assets/worlds/L1/first-light.world.js';

const PI = Math.PI;

// Hero sources (local XZ). dir = direction the shade stretches (radians, atan2(dz, dx)); the evil sun sits in the west,
// so most fingers run east across the valley. r0 = trunk clearance (the shade starts at the bark, never inside it).
export const L1_FINGER_SOURCES = [
  { id: 'stileOak',  kind: 'oak',  trunk: [9.6, 78.6, 0.55],  palm: { x: 9.6, z: 78.6, r: 2.3 }, r0: 0.75, dir: PI - 0.3,
    rest: { n: 4, spread: 0.5, lens: 3.0, w: 1.05, curl: 0.5 }, linger: true, reachR: 5.0, zone: 'fingersStileOak', rocks: [[10.8, 78.0], [10.3, 79.7]] },
  { id: 'spineOak',  kind: 'oak',  trunk: [-9.8, 108, 0.55],  palm: { x: -9.8, z: 108, r: 2.4 }, r0: 0.75, dir: 0.05,
    rest: { n: 4, spread: 0.5, lens: 3.2, w: 1.05, curl: 0.5 }, linger: true, reachR: 5.2, zone: 'fingersSpineOak', rocks: [[-11.0, 107.2], [-10.9, 109.1]] },
  { id: 'introOak',  kind: 'oak',  trunk: [-12.2, 144, 0.55], palm: { x: -12.2, z: 144, r: 2.5 }, r0: 0.75, dir: 0,
    rest: { n: 5, spread: 0.34, lens: [9.6, 12.2, 13.4, 12.2, 9.6], w: 1.25, curl: 0.55 }, linger: true, reachR: 5.0, zone: 'umbralIntro', rocks: [[-13.4, 143.3], [-13.3, 145.0]] },
  { id: 'meadowOak', kind: 'oak',  trunk: [12.8, 151, 0.55],  palm: { x: 12.8, z: 151, r: 2.2 }, r0: 0.75, dir: PI,
    rest: { n: 4, spread: 0.5, lens: 3.0, w: 1.0, curl: 0.5 }, linger: true, reachR: 5.0, zone: 'fingersMeadowOak', rocks: [[13.9, 150.3], [13.9, 151.9]] },
  { id: 'act3S',     kind: 'oak',  trunk: [-13.2, 220, 0.55], palm: { x: -13.2, z: 220, r: 2.4 }, r0: 0.75, dir: 0,
    rest: { n: 5, spread: 0.17, lens: [12.6, 15.2, 16.2, 15.2, 12.6], w: 1.2, curl: 0.42 }, linger: true, reachR: 5.0, zone: 'act3UmbralS', rocks: [[-14.2, 219.2], [-14.2, 221.0]] },
  { id: 'act3N',     kind: 'wall', palm: { x: 5.7, z: 238, r: 1.9 }, r0: 0, dir: PI,
    rest: { n: 5, spread: 0.24, lens: [7.0, 8.6, 9.2, 8.6, 7.0], w: 1.15, curl: 0.45 }, linger: false, zone: 'act3UmbralN' },
];

// Places the tutorial teaches Foto to stand still: lamps (4.5 m ward), sun patches, puzzle waits, latch/bell.
// They are obstacles for every hand (never covered) and linger never builds up inside them.
export const L1_HOLD_SPOTS = [
  [0, 10, 4.8], [0, 82, 4.8], [0, 135, 4.8], [0, 178, 4.8], [0, 210, 4.8], [0, 254, 4.8],
  [-2.0, 184, 2.6], [0, 229, 2.8],
  [0, 150, 1.6], [0, 160, 1.6], [2.4, 59.5, 2.6], [-7.5, 192, 2.6],
];

export function l1Obstacles(def, groundAt) {
  const L = [];
  for (const wl of def.walls || []) {
    if ((wl.height ?? 1) < 0.5) continue;
    for (const s of wl.segments) L.push({ t: 's', ax: s[0], az: s[1], bx: s[2], bz: s[3], h: (wl.thick ?? 1) / 2, id: wl.id });
  }
  // gates fill the fence gaps (treated as closed: fingers never cross a fence line)
  L.push({ t: 's', ax: -2.2, az: 62, bx: 2.2, bz: 62, h: 0.35, id: 'pastureGate' });
  L.push({ t: 's', ax: -2.3, az: 198, bx: 2.3, bz: 198, h: 0.4, id: 'sluiceGate' });
  for (const z of def.zones || []) {
    if (!/^hedge|^driftHedge/.test(z.id) || !z.shape || z.shape.type !== 'box') continue;
    L.push({ t: 'b', x: z.shape.x, z: z.shape.z, hw: z.shape.w / 2, hd: z.shape.d / 2, yaw: 0, id: z.id });
  }
  for (const b of def.colBoxes || []) L.push({ t: 'b', x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, yaw: b.yaw || 0, id: b.id });
  for (const beat of L1_BEATS) for (const c of beat.clusters) {
    if (!/rocks/.test(c.preset) || Math.abs(c.lx) > 16) continue;
    L.push({ t: 'c', x: c.lx, z: c.lz, r: 1.05 * (c.scale || 1), id: `rocks_${c.seed}` });
  }
  for (const s of L1_FINGER_SOURCES) {
    if (s.trunk) L.push({ t: 'c', x: s.trunk[0], z: s.trunk[1], r: s.trunk[2], id: `${s.id}_trunk` });
    for (const r of s.rocks || []) L.push({ t: 'c', x: r[0], z: r[1], r: 0.32, id: `${s.id}_rock` });
  }
  for (const h of L1_HOLD_SPOTS) L.push({ t: 'c', x: h[0], z: h[1], r: h[2], id: 'hold' });
  return makeObstacles(L, groundAt);
}

export function restHand(s) {
  const r = s.rest;
  return { cx: s.palm.x, cz: s.palm.z, palmR: s.palm.r, r0: s.r0 || 0, elong: 0.4, dir: s.dir, fingers: fan(s.dir, r.n, r.spread, r.lens, r.w, r.curl), shade: 0 };
}

let cache = null;
// Build (once) the static triangle lists and write them into def.zones shapes { type: 'tris' }.
export function prepareL1Fingers(def, groundAt) {
  if (!cache) {
    const obst = l1Obstacles(def, groundAt);
    const parts = [];
    for (const s of L1_FINGER_SOURCES) {
      const out = makeOut();
      buildHand(out, restHand(s), obst);
      parts.push({ id: s.zone, src: s.id, tris: Float32Array.from(out.tris), edge: out.edge, shade: out.shade, lay: out.lay });
    }
    cache = { obst, parts };
  }
  for (const part of cache.parts) {
    let z = def.zones.find(q => q.id === part.id);
    if (!z) { z = { id: part.id, kind: 'shade', mech: 'static', telegraph: { lead: 2.75 }, shape: {} }; def.zones.push(z); }
    z.kind = 'shade';
    z.mech = 'static';
    z.fingers = part.src;
    z.shape = { type: 'tris', tris: part.tris, index: indexTris(part.tris) };
  }
  return cache;
}

// ------------------------------------------------------------------ runtime + Stile cutscene
export function attachL1Fingers(K, w, def) {
  const [OX, OZ] = def.origin;
  const prep = prepareL1Fingers(def, (lx, lz) => K.groundAt(OX + lx, OZ + lz));
  const { THREE } = K;
  // hero oaks + stones (visual only, cast:false; the drawn hand IS their shadow) + trunk colliders
  for (const s of L1_FINGER_SOURCES) {
    if (!s.trunk) continue;
    const [tx, tz] = s.trunk, x = OX + tx, z = OZ + tz, y = K.groundAt(x, z);
    const low = K.quality !== 'high';
    const base = K.lib && (K.lib.has('Tree_Oak_A') ? 'Tree_Oak_A' : K.lib.has('Tree_Oak_B') ? 'Tree_Oak_B' : null);
    const name = base && low && K.lib.has(base + '_LOD1') ? base + '_LOD1' : base;   // mobile / low: LOD1 (cheap)
    if (name) K.artInst(name, { x, y, z, yaw: (tx * 7 + tz) % 6.28, s: 1.45 }, low ? { cast: false } : { cast: false, lod1: base + '_LOD1', lodDist: 50 });
    else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x5a3a24 }));
      trunk.position.set(x, y + 1.6, z); w.group.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), new THREE.MeshStandardMaterial({ color: 0x5f8a3a, flatShading: true }));
      crown.position.set(x, y + 4.4, z); crown.scale.set(1.1, 0.9, 1.1); w.group.add(crown);
    }
    for (const r of s.rocks || []) {
      const rx = OX + r[0], rz = OZ + r[1];
      if (K.lib && K.lib.has('Rock_A')) K.artInst('Rock_A', { x: rx, y: K.groundAt(rx, rz), z: rz, yaw: r[0] * 3.1, s: 0.42 }, { cast: false });
    }
    K.colCyl(x, z, s.trunk[2], y, y + 6, { noCam: true, surface: 'bark' });
  }
  const runtime = createShadeFingers(K, w, {
    origin: def.origin,
    obstacles: prep.obst,
    staticParts: prep.parts,
    sources: L1_FINGER_SOURCES.filter(s => s.linger || s.id === 'stileOak').map(s => ({ ...s, ignore: null, reachRest: 2.2, fingerW: 1.0 })),
    holdSpots: L1_HOLD_SPOTS,
    // low / mobile render without the grade pass (which lifts shadows), so the same decal read near-black there:
    // a lighter, thinner ink keeps it the soft grey-green of the concepts on phones
    ...(K.quality !== 'high' ? { alpha: 0.5, color: 0x2a3a30, deep: 0x16211b } : {}),
  });
  w.fingers = runtime;
  runtime.dynHitWorld = (x, z) => runtime.dynHit(x - OX, z - OZ);
  return runtime;
}

// Stile cutscene: ~6.8 s, skippable. Returns a controller main.js reads via W.cine { active, cam:{pos,look}, skip }.
export function makeStileCutscene(K, w, def, fingers) {
  const [OX, OZ] = def.origin;
  const { THREE } = K;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ctl = { active: false, done: false, skip: false, t: 0, cam: null, dur: 6.8 };
  const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
  ctl.start = () => {
    if (ctl.done || ctl.active) return;
    const P = K.P;
    ctl.active = true; ctl.t = 0; ctl.skip = false;
    ctl.foto = V(P.pos.x, P.pos.y, P.pos.z);
    fingers.startCine('stileOak', [P.pos.x - OX, P.pos.z - OZ]);
    const ev = w.v7 && w.v7.orbitAt ? w.v7.orbitAt().evil : null;
    // the evil sun's sky direction (west); fall back to due west, 20 deg up
    ctl.evilDir = ev ? V(ev[0], Math.max(0.2, ev[1]), ev[2]).normalize() : V(-0.94, 0.34, 0).normalize();
    const g = ctl.foto;
    const oak = V(OX + 9.6, K.groundAt(OX + 9.6, OZ + 78.6), OZ + 78.6);
    ctl.shotA = { pos: V(g.x + 4.5, g.y + 9.5, g.z - 6.5), look: V(g.x, g.y + 9.5, g.z).addScaledVector(ctl.evilDir, 60) };   // high enough to see over the West Escarpment
    // shotB: steep high view from behind Foto (concept L1-B: Foto by the lamp in front, the oak beyond,
    // the shadow hand reaching across the grass toward him), clear of the cairn eave wall south of the Stile
    ctl.shotB = { pos: V(g.x - 6.0, g.y + 14.0, g.z + 0.5), look: V((g.x + oak.x) / 2 + 0.5, g.y + 0.2, (g.z + oak.z) / 2) };
    ctl.cam = { pos: ctl.shotA.pos.clone(), look: ctl.shotA.look.clone() };
    if (K.flashHint) K.flashHint('Something stirs in the west…', 2.4);
  };
  ctl.tick = (dt) => {
    if (!ctl.active) return;
    ctl.t += dt;
    const t = ctl.t;
    if (ctl.skip || t >= ctl.dur) { ctl.end(); return; }
    // A (0-2.3 s): look west as the smudge rises into the evil sun. B (2.3-6.0 s): high angle, the oak's shadow
    // reaches for Foto and pulls pale wisps out of him. 6.0-6.8 s: settle, then the follow camera takes over.
    const kAB = smooth((t - 2.0) / 1.2);
    ctl.cam.pos.copy(ctl.shotA.pos).lerp(ctl.shotB.pos, kAB);
    ctl.cam.look.copy(ctl.shotA.look).lerp(ctl.shotB.look, kAB);
    fingers.setCineReach(smooth((t - 2.6) / 2.4));
    if (t > 2.6 && !ctl._creep) { ctl._creep = true; if (K.sfx) K.sfx('creep'); }
  };
  ctl.end = () => {
    if (!ctl.active) return;
    ctl.active = false; ctl.done = true; ctl.cam = null;
    fingers.endCine();
    fingers.arm();
    if (K.flashHint) K.flashHint('The shade has woken. If Foto lingers by a shadow, it reaches for him. Keep moving.', 4.5);
  };
  ctl.reset = () => { if (ctl.active) { ctl.active = false; fingers.endCine(); } ctl.cam = null; ctl.done = false; ctl._creep = false; };
  return ctl;
}
