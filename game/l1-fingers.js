// Level 1 shade-fingers layout + Stile cutscene (prototype, branch l1-shade-fingers).
// Static hands replace the old umbral wall boxes (umbralIntro, act3UmbralS, act3UmbralN) and give each hero oak its
// ordinary shadow; they are zone shapes { type: 'tris' } so the solver, the drain and the mesh share ONE triangle list.
// Linger hands (dynamic) reach for Foto only when he idles near a source, with a visible stir before they close.
import { makeObstacles, makeOut, buildHand2, indexTris, createShadeFingers } from './fingers.js';
import { L1_BEATS } from './assets/worlds/L1/first-light.world.js';
import { callAudioHook } from './audio-hooks.js';
import { sunPresence, twoSunAt } from './two-sun.js';

const PI = Math.PI;

// Hero sources (local XZ). dir = direction the shade stretches (radians, atan2(dz, dx)); the evil sun sits in the west,
// so most fingers run east across the valley. r0 = trunk clearance (the shade starts at the bark, never inside it).
export const L1_FINGER_SOURCES = [
  // rest: hand params for buildHand2 (palm from the trunk, five fingers). palmR + reachR = how near Foto must linger.
  { id: 'stileOak',  kind: 'oak',  trunk: [9.6, 78.6, 0.55], palmR: 2.3, reachR: 5.0, linger: true, zone: 'fingersStileOak',
    rest: { dir: PI - 0.3, palmLen: 2.8, palmW: 2.1, back: 1.1, splay: 0.6, fw: 1.5, lens: [3.4, 4.0, 4.3, 4.0, 3.4], curl: 1.5 },
    rocks: [[10.8, 78.0], [10.3, 79.7]] },
  { id: 'spineOak',  kind: 'oak',  trunk: [-9.8, 108, 0.55], palmR: 2.4, reachR: 5.2, linger: true, zone: 'fingersSpineOak',
    rest: { dir: 0.05, palmLen: 2.9, palmW: 2.2, back: 1.1, splay: 0.6, fw: 1.55, lens: [3.6, 4.3, 4.6, 4.3, 3.6], curl: 1.5 },
    rocks: [[-11.0, 107.2], [-10.9, 109.1]] },
  { id: 'introOak',  kind: 'oak',  trunk: [-12.2, 144, 0.55], palmR: 2.5, reachR: 5.0, linger: true, zone: 'umbralIntro',
    rest: { dir: 0, palmLen: 2.6, palmW: 1.8, back: 1.0, splay: 0.36, fw: 1.25, lens: [9.0, 11.4, 12.6, 11.4, 9.0], curl: 0.75 },
    rocks: [[-13.4, 143.3], [-13.3, 145.0]] },
  { id: 'meadowOak', kind: 'oak',  trunk: [12.8, 151, 0.55], palmR: 2.2, reachR: 5.0, linger: true, zone: 'fingersMeadowOak',
    rest: { dir: PI, palmLen: 2.8, palmW: 2.1, back: 1.1, splay: 0.6, fw: 1.5, lens: [3.4, 4.1, 4.5, 4.1, 3.4], curl: 1.5 },
    rocks: [[13.9, 150.3], [13.9, 151.9]] },
  { id: 'act3S',     kind: 'oak',  trunk: [-13.2, 220, 0.55], palmR: 2.4, reachR: 5.0, linger: true, zone: 'act3UmbralS',
    rest: { dir: 0, palmLen: 2.5, palmW: 1.7, back: 1.0, splay: 0.16, fw: 1.2, lens: [12.0, 14.6, 15.6, 14.6, 12.0], curl: 0.45 },
    rocks: [[-14.2, 219.2], [-14.2, 221.0]] },
  { id: 'act3N',     kind: 'wall', origin: [5.7, 238], palmR: 1.9, linger: false, zone: 'act3UmbralN',
    rest: { dir: PI, palmLen: 1.9, palmW: 1.6, back: 0.6, splay: 0.22, fw: 1.15, lens: [6.4, 8.0, 8.6, 8.0, 6.4], curl: 0.5 } },
  // l1-two-sun-shade: the hedge palms sit 1.4 m off the hedge face (back 1.3 reaches the bushes), so all five fingers fit
  // in the corridor between the face, the log and the hold spots; rest pose while the suns cast shade: L1_TWO_SUN_REST.hedgeHand.
  // The three Inked Crossing hedges (hedgeS / hedgeN / driftHedgeW) are dressed like the hero oaks: leafy kit bushes sitting
  // straight on the terrain, NO umbral slab / rim / veil under them (zone visual:false). Their everyday shadow is the
  // sun-driven baseline shade (hedgeSunShade below: direction and length follow K.sunDir). These linger hands rest as a
  // small palm tucked against the hedge face (hidden under the bushes' overhang and the baseline shade) and only grow
  // fingers toward Foto when he stands still, exactly like an oak's. The hedge box is an obstacle, so a hand never covers
  // or passes through the bushes. The hedge zones themselves stay kind 'wall' (drain, solver and telegraph unchanged).
  { id: 'hedgeShadeS',  kind: 'hedge', origin: [-1.6, 165.4], palmR: 1.9, reachR: 5.0, linger: true, zone: 'fingersHedgeS',
    rest: { dir: 0,  palmLen: 0.45, palmW: 1.1, back: 1.3, splay: 0.5, fw: 1.25, lens: [0, 0, 0, 0, 0], curl: 1.2 } },
  { id: 'hedgeShadeN',  kind: 'hedge', origin: [1.6, 168.6], palmR: 1.9, reachR: 5.0, linger: true, zone: 'fingersHedgeN',
    rest: { dir: PI, palmLen: 0.45, palmW: 1.1, back: 1.3, splay: 0.5, fw: 1.25, lens: [0, 0, 0, 0, 0], curl: 1.2 } },
  { id: 'driftHedgeShade', kind: 'hedge', origin: [-8.0, 176.6], palmR: 1.9, reachR: 5.0, linger: true, zone: 'fingersDriftHedgeW',
    rest: { dir: -PI / 2, palmLen: 0.45, palmW: 1.1, back: 1.3, splay: 0.5, fw: 1.2, lens: [0, 0, 0, 0, 0], curl: 1.1 } },
];
// full hand params (centre + own trunk / rocks ignored: a tree's shadow starts at its own bark, no ring around it)
export function restPose(s) {
  const [cx, cz] = s.trunk || s.origin;
  return { ...s.rest, cx, cz, shade: 0, ignore: s.trunk ? [`${s.id}_trunk`, `${s.id}_rock`] : null };
}

// l1-two-sun-shade: every object-attached L1 shade (hero oaks, the act3N wall hand, the three hedge hands) is NORMAL shade at
// rest (Paul, Dec 3 5:55 PM: "All shade should be normal except when you get close it should start to extend tendrils").
//   oaks / act3N: a soft projected patch attached at the base: the crown's shadow, an ellipse of radius `r` centred
//     `h * |o|` from the trunk along the two-sun offset o of its spot (two-sun.js), i.e. forward reach  a = r + h * |o|  (capped
//     at maxLen), the patch itself r wide, `back` behind the trunk. No fingers (lens 0). It is the same lobe the palm is built
//     from, so the drawn patch IS the drain zone. Below `blend` |o| (sun overhead, night) it is a round patch around the trunk
//     and keeps the authored heading, so it never spins on a vanishing vector. Heading quantised to qDeg and length to qLen so a
//     rest hand is rebuilt only when it visibly moves.
//   hedges: no resting patch of their own (`none`): their normal shade is the sun-driven baseline (hedgeSunShade), which also
//     drains, so the linger hand adds nothing visible on top of it until it reaches.
// The authored five-finger hand rides along as `grab`: stir / close / hold are built from it (same five fingers, same reach),
// and lerpHand morphs the patch into it, so the tendrils grow out of the resting shade and fold back into it.
export const L1_TWO_SUN_REST = {
  blend: [0.12, 0.35], minPres: 0.05, qDeg: 2, qLen: 0.25, maxLen: 9,
  crown: { oak: { h: 4.6, r: 2.3 }, wall: { h: 2.4, r: 1.5 } },   // oak: Tree_Oak at scale 1.45 is ~6.5 m tall, crown centre ~4.6 m; act3N: the ~3 m standing stone
  hedgeHand: { palmLen: 0.9, palmW: 1.5, back: 1.3, splay: 0.5, fw: 0.9, maxSplay: 0.8, lens: [2.0, 2.4, 2.6, 2.4, 2.0], curl: 1.2 },   // reach shape of a hedge hand (grab)
};
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// tw: { o, pres } from twoSunAt for the source's spot -> { key, pose }
export function sunRest(src, tw, cfg = L1_TWO_SUN_REST) {
  const A = restPose(src);
  if (src.sun === false) return { key: 'authored', pose: A };
  if (src.kind === 'hedge') return { key: 'none', pose: { ...A, ...cfg.hedgeHand, none: true, grab: { ...A, ...cfg.hedgeHand } } };
  const C = src.kind === 'wall' ? cfg.crown.wall : cfg.crown.oak;
  const L = tw.pres < cfg.minPres ? 0 : Math.hypot(tw.o[0], tw.o[1]);
  const k = smooth01(cfg.blend[0], cfg.blend[1], L);
  let dd = Math.atan2(tw.o[1], tw.o[0]) - A.dir;
  while (dd > PI) dd -= 2 * PI; while (dd < -PI) dd += 2 * PI;
  const q = cfg.qDeg * PI / 180, di = Math.round((A.dir + dd * k) / q), dir = di * q;
  const li = Math.round(Math.min(cfg.maxLen, C.r + C.h * L) / cfg.qLen), a = li * cfg.qLen;
  return { key: `${di}|${li}`, pose: { ...A, dir, palmLen: a, palmW: C.r, back: Math.max(1.0, Math.min(C.r, a * 0.5)), splay: 0.3, lens: [0, 0, 0, 0, 0], curl: 0, grab: A } };
}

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

let cache = null;
// Build (once) the static triangle lists and write them into def.zones shapes { type: 'tris' }.
export function prepareL1Fingers(def, groundAt) {
  if (!cache) {
    const obst = l1Obstacles(def, groundAt);
    const parts = [];
    for (const s of L1_FINGER_SOURCES) {
      const out = makeOut();
      buildHand2(out, restPose(s), obst);
      parts.push({ id: s.zone, src: s.id, tris: Float32Array.from(out.tris), geo: out });
    }
    cache = { obst, parts };
  }
  // l1-two-sun-shade: the hedges' baseline shade is an ordinary shade zone too (triangles filled by hedgeSunShade)
  if (!def.zones.find(q => q.id === HEDGE_SUN_SHADE.zone)) def.zones.push({ id: HEDGE_SUN_SHADE.zone, kind: 'shade', mech: 'static', visual: false, baseShade: true, shape: { type: 'tris', tris: new Float32Array(0) } });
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
export const STONE_R = 1.45, STONE_H = 2.1;   // Rock_A collider at scale 1 (levels.js rockSpec)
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
      if (K.lib && K.lib.has('Rock_A')) {
        const ry = K.groundAt(rx, rz);
        K.artInst('Rock_A', { x: rx, y: ry, z: rz, yaw: r[0] * 3.1, s: 0.42 }, { cast: false });
        // a collider that matches the visible stone (Rock_A footprint radius 1.45, height 2.1 at scale 1, as the other rocks)
        K.colCyl(rx, rz, 0.42 * STONE_R, ry - 0.2, ry + 0.42 * STONE_H, { surface: 'stone' });
      }
    }
    K.colCyl(x, z, s.trunk[2], y, y + 6, { noCam: true, camPull: true, surface: 'bark' });
  }
  const runtime = createShadeFingers(K, w, {
    origin: def.origin,
    obstacles: prep.obst,
    parts: Object.fromEntries(prep.parts.map(p => [p.id, p.geo])),
    defZones: def.zones,
    sources: L1_FINGER_SOURCES.map(s => ({ ...s, rest: restPose(s) })),
    holdSpots: L1_HOLD_SPOTS,
    // l1-two-sun-shade: rest hands follow the good and evil suns (see sunRest)
    restFor: (rs) => { const src = L1_FINGER_SOURCES.find(q => q.id === rs.id); const [cx, cz] = src.trunk || src.origin; return sunRest(src, twoSunAt(sunPresence(K, w), def, cx, cz)); },   // authored entry, never the live rest
    lightRings: () => (w.lamps || []).map(l => [l.pos.x - OX, l.pos.z - OZ, l.r]),   // visible edge of each lamp's light (cutscene fingers stop here)
    // low / mobile render without the grade pass (which lifts shadows), so the same decal read near-black there:
    // a lighter, thinner ink keeps it the soft grey-green of the concepts on phones
    ...(K.quality !== 'high' ? { alpha: 0.5, color: 0x34453a, deep: 0x1c2a22 } : {}),
  });
  w.fingers = runtime;
  // the hedges' baseline cast shade: follows the sun every tick, drawn under (never over) the linger hands
  const sunShade = hedgeSunShade(K, w, def, runtime);
  if (sunShade) { const tick0 = runtime.tick; runtime.tick = (dt, P, opts) => { sunShade.update(); return tick0(dt, P, opts); }; runtime.sunShade = sunShade; }
  runtime.dynHitWorld = (x, z) => runtime.dynHit(x - OX, z - OZ);
  runtime.alphaAtWorld = (x, z) => runtime.alphaAt(x - OX, z - OZ);
  runtime.grabbedWorld = (x, z) => runtime.grabbed(x - OX, z - OZ);
  return runtime;
}


// ------------------------------------------------------------------ hedge baseline shade (two-sun driven, drains)
// Paul, Dec 3 4:17 PM: "there should be a baseline level shade from the bushes based on where the sun is"; 4:58 PM: "All
// shade should move based on the movement of the sun and its interplay with the evil sun".
// Every kit bush of hedgeS / hedgeN / driftHedgeW casts a soft capsule from its base to base + crown * h * o, where o is
// the two-sun offset per metre of height (two-sun.js: the good sun pushes shade away, the evil sun pulls it toward
// itself, each weighted by its presence; grazing runs capped at 3.6 m per m). The union is a scalloped shadow attached to
// the bushes. It is painted into a small mask (one canvas, redrawn only when the offset has moved) and drawn on ONE
// terrain-hugging grid with the same colour / alpha uniforms as the ShadeFingers mesh (the oaks' grey-green shadow).
//
// Drawn == drain: the same capsules (body + soft rim, i.e. everything the mask draws) are triangulated into the
// 'hedgeSunShade' zone ({ type: 'tris' }, kind 'shade' = rules.shade, 14 /s in L1). The zone refreshes from the suns the
// engine has applied (live frame or a solver query), so the solver sees the shade where it will be. Hold spots are cut
// out of both the mask and the zone (holes), lamps are safe through the usual lamp rule, and inside a hedge box the
// lethal wall zone wins (zones.query: wall beats shade), so nothing drains twice. It drains only while the shade is
// clearly drawn (presence >= 0.5); fainter dawn / dusk shade is drawn faded and does not drain.
export const HEDGE_SUN_SHADE = { zones: ['hedgeS', 'hedgeN', 'driftHedgeW'], pxPerM: 4, maxRun: 3.6, margin: 1.0, grid: 1.25,
  crown: 0.85, body: 0.92, rim: 0.35, segs: 8, drainPres: 0.5, zone: 'hedgeSunShade' };

// capsules [ax, az, bx, bz, r] (local XZ, r = body radius) for footprints fps and offset-per-metre o (or { [zone]: o })
export function hedgeShadeCapsules(fps, o, cfg = HEDGE_SUN_SHADE) {
  const out = [];
  for (const f of fps) {
    const oz = Array.isArray(o) ? o : o[f.zone];
    if (!oz) continue;
    out.push([f.x, f.z, f.x + oz[0] * f.h * cfg.crown, f.z + oz[1] * f.h * cfg.crown, f.r * cfg.body]);
  }
  return out;
}
// convex stadium polygon per capsule (radius r + pad), fanned into triangles
export function capsuleTris(caps, pad, segs = HEDGE_SUN_SHADE.segs) {
  const T = [];
  for (const [ax, az, bx, bz, r0] of caps) {
    const r = r0 + pad, L = Math.hypot(bx - ax, bz - az), th = L > 1e-4 ? Math.atan2(bz - az, bx - ax) : 0;
    const P = [];
    for (let i = 0; i <= segs; i++) { const a = th - PI / 2 + PI * i / segs; P.push([bx + Math.cos(a) * r, bz + Math.sin(a) * r]); }
    for (let i = 0; i <= segs; i++) { const a = th + PI / 2 + PI * i / segs; P.push([ax + Math.cos(a) * r, az + Math.sin(a) * r]); }
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; T.push(cx, cz, p[0], p[1], q[0], q[1]); }
  }
  return Float32Array.from(T);
}

export function hedgeSunShade(K, w, def, runtime, cfg = HEDGE_SUN_SHADE) {
  const { THREE } = K;
  const [OX, OZ] = def.origin;
  const centres = {};
  for (const z of def.zones || []) if (cfg.zones.includes(z.id) && z.shape && z.shape.type === 'box') centres[z.id] = [z.shape.x, z.shape.z];
  const holes = L1_HOLD_SPOTS.map(h => [h[0], h[1], h[2]]);
  const dz = (def.zones || []).find(z => z.id === cfg.zone);
  let fps = null, cur = null, paintedKey = null, st = null, tries = 0;
  const EMPTY = new Float32Array(0), geoCache = new Map();
  const shapes = () => {
    const out = new Set();
    if (dz && dz.shape) out.add(dz.shape);
    const lz = w.v7 && w.v7.zones && w.v7.zones.list && w.v7.zones.list.find(z => z.id === cfg.zone); if (lz && lz.shape) out.add(lz.shape);
    return out;
  };
  // the current offsets (per hedge zone: each takes the evil presence of its own room) + the drain switch
  function compute() {
    if (!fps) {
      const all = (w.zoneScatterFootprints || []).filter(f => cfg.zones.includes(f.zone));
      if (!all.length) return null;
      fps = all.map(f => ({ zone: f.zone, x: f.x, z: f.z, r: f.r, h: f.h }));   // footprints are level-local (zones.js scatter items)
    }
    const pres = sunPresence(K, w);
    const oz = {}; let p = 0, key = '';
    for (const id of cfg.zones) {
      const c = centres[id] || [0, 0];
      const r = twoSunAt(pres, def, c[0], c[1]);
      oz[id] = r.o; p = Math.max(p, r.pres);
      key += `${Math.round(r.o[0] * 40)},${Math.round(r.o[1] * 40)};`;
    }
    const on = p >= cfg.drainPres;
    key += on ? '1' : '0';
    key += `|${Math.round(p * 20)}`;
    return { oz, pres: p, on, key };
  }
  // the zone triangles follow the suns the engine has applied (called by zones.js before every hit / distance test)
  function refresh() {
    const c = compute();
    if (!c) return;
    if (cur && c.key === cur.key) return;
    cur = c;
    let G = geoCache.get(c.key);
    if (!G) {
      const caps = hedgeShadeCapsules(fps, c.oz, cfg);
      const tris = c.on ? capsuleTris(caps, cfg.rim, cfg.segs) : EMPTY;
      G = { caps, tris, idx: tris.length ? indexTris(tris) : null };
      if (geoCache.size > 600) geoCache.clear();
      geoCache.set(c.key, G);
    }
    cur.caps = G.caps;
    for (const sh of shapes()) { sh.type = 'tris'; sh.tris = G.tris; sh.index = G.idx; sh.holes = holes; }
  }
  if (dz) { dz.shape.refresh = refresh; dz.shape.holes = holes; }

  // ---- drawing (browser only)
  const uni = runtime.mesh.material.uniforms;
  function init() {
    if (!THREE || typeof document === 'undefined') return false;
    if (!fps) refresh();
    if (!fps) return false;
    const hMax = Math.max(...fps.map(f => f.h)), rMax = Math.max(...fps.map(f => f.r));
    const reach = hMax * cfg.maxRun + rMax + cfg.margin;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const f of fps) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
    x0 -= reach; z0 -= reach; x1 += reach; z1 += reach;
    const W = Math.min(256, Math.ceil((x1 - x0) * cfg.pxPerM)), H = Math.min(256, Math.ceil((z1 - z0) * cfg.pxPerM));
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false;   // row 0 = z0 = uv.v 0
    // terrain-hugging grid over the mask rect (uv = mask uv)
    const nx = Math.max(2, Math.ceil((x1 - x0) / cfg.grid)), nz = Math.max(2, Math.ceil((z1 - z0) / cfg.grid));
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i, lx = x0 + (x1 - x0) * i / nx, lz = z0 + (z1 - z0) * j / nz;
      pos[k * 3] = OX + lx; pos[k * 3 + 1] = K.groundAt(OX + lx, OZ + lz) + 0.045; pos[k * 3 + 2] = OZ + lz;
      uv[k * 2] = i / nx; uv[k * 2 + 1] = j / nz;
      if (i < nx && j < nz) { const a = k, b = k + 1, c = k + nx + 1, d = k + nx + 2; idx.push(a, c, b, b, c, d); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const su = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSun: { value: 1 } }]);
    su.uMask = { value: tex };   // not through merge(): it clones textures, and the repainted canvas must be the one bound
    su.uCol = uni.uCol; su.uA = uni.uA; su.uEdge = uni.uEdge;   // shared with the finger hands: same colour, alpha, outline
    const mat = new THREE.ShaderMaterial({
      uniforms: su, fog: true, transparent: true, depthWrite: false, depthTest: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: /* glsl */`
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMask; uniform vec3 uCol; uniform float uA; uniform float uEdge; uniform float uSun; varying vec2 vUv;
        #include <fog_pars_fragment>
        void main(){
          float m = texture2D(uMask, vUv).r;
          if (m < 0.02) discard;
          // the finger hands' profile: a soft outline (uEdge of full strength) rising to one even tone inside
          float a = uA * mix(uEdge, 1.0, smoothstep(0.15, 0.85, m)) * smoothstep(0.02, 0.22, m) * uSun;
          gl_FragColor = vec4(uCol, clamp(a, 0.0, 0.9));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'HedgeSunShade'; mesh.renderOrder = 2; mesh.frustumCulled = true; mesh.castShadow = false; mesh.receiveShadow = false;
    geo.computeBoundingSphere();
    w.group.add(mesh);
    st = { canvas, ctx, tex, mesh, mat, x0, z0, x1, z1, W, H };
    return true;
  }
  function paint() {
    const { ctx, W, H, x0, z0, x1, z1 } = st;
    const sx = W / (x1 - x0), sz = H / (z1 - z0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    if (cur && cur.pres > 0.02) {
      ctx.lineCap = 'round';
      // two passes: a slightly wider faint rim then the solid body, so the linear-filtered mask has a soft outline
      for (const [grow, col] of [[cfg.rim, 'rgb(110,110,110)'], [0, 'rgb(255,255,255)']]) {
        ctx.strokeStyle = col;
        for (const [ax, az, bx, bz, r] of cur.caps) {
          ctx.lineWidth = 2 * (r + grow) * sx;
          ctx.beginPath(); ctx.moveTo((ax - x0) * sx, (az - z0) * sz); ctx.lineTo((bx - x0) * sx + 0.01, (bz - z0) * sz); ctx.stroke();
        }
      }
      // hold spots stay lit (and safe): cut out of the drawing exactly as out of the zone
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
      for (const h of holes) { ctx.beginPath(); ctx.ellipse((h[0] - x0) * sx, (h[1] - z0) * sz, h[2] * sx, h[2] * sz, 0, 0, 2 * PI); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    st.tex.needsUpdate = true;
    st.maskData = null;
  }
  function update() {
    refresh();
    if (!st) { if (tries++ > 600 || !init()) return; }
    if (!cur) return;
    st.mat.uniforms.uSun.value = Math.min(1, cur.pres);
    if (paintedKey === cur.key) return;
    paintedKey = cur.key; paint();
  }
  // test hook: the mask value (0..1, bilinear like the GPU sampler) at local (lx, lz)
  function maskAt(lx, lz) {
    if (!st) return 0;
    if (!st.maskData) st.maskData = st.ctx.getImageData(0, 0, st.W, st.H).data;
    const D = st.maskData, u = (lx - st.x0) / (st.x1 - st.x0) * st.W - 0.5, v = (lz - st.z0) / (st.z1 - st.z0) * st.H - 0.5;
    const px = (i, j) => { i = Math.max(0, Math.min(st.W - 1, i)); j = Math.max(0, Math.min(st.H - 1, j)); const k = (j * st.W + i) * 4; return D[k] * D[k + 3] / 65025; };
    const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    return (px(i0, j0) * (1 - fu) + px(i0 + 1, j0) * fu) * (1 - fv) + (px(i0, j0 + 1) * (1 - fu) + px(i0 + 1, j0 + 1) * fu) * fv;
  }
  return { update, refresh, maskAt,
    get mesh() { return st && st.mesh; },
    get state() { return cur ? { n: fps ? fps.length : 0, rect: st ? [st.x0, st.z0, st.x1, st.z1] : null, px: st ? [st.W, st.H] : null, key: cur.key, o: cur.oz, pres: +cur.pres.toFixed(3), drains: cur.on, caps: cur.caps.length } : null; } };
}

// Cutscene-only sky sprites (concept L1-B): the evil sun as a black disc with a thin violet rim and a few sharp dark
// rays, drawn over the sky and clouds, plus a golden good sun in the same frame. The real suns sit ~128 deg apart at the
// Stile, so the golden one is a cinematic placement (cutscene only; gameplay suns are untouched).
function makeCineSuns(THREE, group) {
  const tex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 512; draw(c.getContext('2d'), 256); const t = new THREE.CanvasTexture(c); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const evilTex = tex((g, C) => {
    const R = 74;
    // faint violet-black halo
    let gr = g.createRadialGradient(C, C, R, C, C, C);
    gr.addColorStop(0, 'rgba(46,20,70,0.55)'); gr.addColorStop(0.35, 'rgba(30,14,48,0.22)'); gr.addColorStop(1, 'rgba(20,10,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    // a few sharp dark rays (uneven lengths, thin needle wedges)
    const rays = [[0.15, 1.0], [0.78, 0.7], [1.3, 0.9], [1.95, 0.6], [2.5, 0.95], [3.1, 0.72], [3.7, 0.98], [4.3, 0.64], [4.85, 0.9], [5.5, 0.75]];
    for (const [a, k] of rays) {
      const L = R + (C - R - 8) * k, hw = 0.09;
      g.beginPath();
      g.moveTo(C + Math.cos(a - hw) * (R - 4), C + Math.sin(a - hw) * (R - 4));
      g.lineTo(C + Math.cos(a) * L, C + Math.sin(a) * L);
      g.lineTo(C + Math.cos(a + hw) * (R - 4), C + Math.sin(a + hw) * (R - 4));
      g.closePath();
      const lg = g.createLinearGradient(C, C, C + Math.cos(a) * L, C + Math.sin(a) * L);
      lg.addColorStop(0, 'rgba(10,4,16,0.95)'); lg.addColorStop(0.7, 'rgba(16,6,26,0.75)'); lg.addColorStop(1, 'rgba(16,6,26,0)');
      g.fillStyle = lg; g.fill();
    }
    // thin violet rim, then the black disc
    g.beginPath(); g.arc(C, C, R + 5, 0, Math.PI * 2); g.fillStyle = 'rgba(176,110,255,1)'; g.fill();
    g.shadowColor = 'rgba(170,100,255,0.9)'; g.shadowBlur = 14;
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.fillStyle = '#050307'; g.fill();
  });
  const goodTex = tex((g, C) => {
    let gr = g.createRadialGradient(C, C, 0, C, C, C);
    gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.16, 'rgba(255,236,170,1)'); gr.addColorStop(0.2, 'rgba(255,214,120,0.75)');
    gr.addColorStop(0.45, 'rgba(255,196,90,0.22)'); gr.addColorStop(1, 'rgba(255,190,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    // soft starburst
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + 0.13, L = C * (i % 2 ? 0.55 : 0.85), hw = 0.035;
      g.beginPath(); g.moveTo(C, C);
      g.lineTo(C + Math.cos(a - hw) * L * 0.3, C + Math.sin(a - hw) * L * 0.3);
      g.lineTo(C + Math.cos(a) * L, C + Math.sin(a) * L);
      g.lineTo(C + Math.cos(a + hw) * L * 0.3, C + Math.sin(a + hw) * L * 0.3);
      g.closePath(); g.fillStyle = 'rgba(255,220,140,0.35)'; g.fill();
    }
  });
  const mk = (map, add) => {
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const sp = new THREE.Sprite(m); sp.renderOrder = 999; sp.frustumCulled = false; sp.visible = false; group.add(sp); return sp;
  };
  return { evil: mk(evilTex, false), good: mk(goodTex, true) };
}

// Stile cutscene: ~6.8 s, skippable. Returns a controller main.js reads via W.cine { active, cam:{pos,look}, skip }.
// It plays once per page session: a level restart or a level-menu re-entry does not replay it (the fingers then wake
// past the Stile, as when cutscenes are off).
let stilePlayedThisPage = false;
const isPortrait = () => typeof innerWidth !== 'undefined' && innerWidth < innerHeight;
export function makeStileCutscene(K, w, def, fingers) {
  const [OX, OZ] = def.origin;
  const { THREE } = K;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ctl = { active: false, done: false, skip: false, t: 0, cam: null, dur: 6.8, ownsEvilSun: true, enabled: !stilePlayedThisPage, pending: false, clearT: 0, post: null };
  const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
  let suns = null;
  ctl.start = () => {
    if (ctl.done || ctl.active) return;
    const P = K.P;
    ctl.active = true; ctl.t = 0; ctl.skip = false; ctl.pending = false; stilePlayedThisPage = true;
    ctl.foto = V(P.pos.x, P.pos.y, P.pos.z);
    fingers.startCine('stileOak', [P.pos.x - OX, P.pos.z - OZ]);
    const ev = w.v7 && w.v7.orbitAt ? w.v7.orbitAt().evil : null;
    // the evil sun's sky direction (west); fall back to due west, 20 deg up
    ctl.evilDir = ev ? V(ev[0], Math.max(0.2, ev[1]), ev[2]).normalize() : V(-0.94, 0.34, 0).normalize();
    const g = ctl.foto;
    const oak = V(OX + 9.6, K.groundAt(OX + 9.6, OZ + 78.6), OZ + 78.6);
    // evil sun lifted clear of the horizon cloud bank; the golden sun sits ~32 deg round toward the true sun's side
    const eAz = Math.atan2(ctl.evilDir.z, ctl.evilDir.x), eEl = Math.max(0.36, Math.asin(ctl.evilDir.y));
    const gd = w.v7 && w.v7.orbitAt ? w.v7.orbitAt().good : null;
    let side = 1;
    if (gd) { const gAz = Math.atan2(gd[2], gd[0]); side = Math.sin(gAz - eAz) >= 0 ? 1 : -1; }
    const sky = (az, el) => V(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    ctl.evilSky = sky(eAz, eEl);
    ctl.goodSky = sky(eAz + side * 0.56, eEl + 0.12);
    const mid = ctl.evilSky.clone().add(ctl.goodSky).normalize();
    mid.y -= 0.17;   // horizon low in frame: the suns ride the upper third
    ctl.shotA = { pos: V(g.x + 4.5, g.y + 9.5, g.z - 6.5), look: V(g.x + 4.5, g.y + 9.5, g.z - 6.5).addScaledVector(mid.normalize(), 60) };   // high enough to see over the West Escarpment
    if (!suns) suns = makeCineSuns(THREE, w.group);
    // shotB: steep high view from behind Foto (concept L1-B: Foto by the lamp in front, the oak beyond,
    // the shadow hand reaching across the grass toward him), clear of the cairn eave wall south of the Stile
    // pass 4: 6.4 m up, 6.5 m to the south side of Foto, looking along the oak -> Foto line (L1-B: oak and Foto across the frame)
    const CAMA = -3.5, CAMB = -6.5;   // pass 4: from the south side, so the oak-to-Foto line runs across the frame and the fingers read as long
    const toOak = V(oak.x - g.x, 0, oak.z - g.z).normalize(), sideB = V(-toOak.z, 0, toOak.x);
    ctl.shotB = { pos: V(g.x, g.y + 6.4, g.z).addScaledVector(toOak, CAMA).addScaledVector(sideB, CAMB),
      look: V(g.x, g.y + 0.4, g.z).addScaledVector(toOak, 4.6) };
    // Portrait phones (narrow, ~29 deg wide view): the two suns stack instead of sitting side by side (the golden one is
    // a cinematic placement anyway), and shot B looks from behind Foto toward the oak, so Foto and the lamp ring sit low in
    // the frame and the hand reaches down the screen at him. Landscape keeps the shots above.
    ctl.goodSkyP = sky(eAz + side * 0.1, eEl + 0.42);
    const midP = sky(eAz + side * 0.05, eEl + 0.1);   // evil sun just below centre, golden one in the upper third, both clear of the captions
    ctl.shotAP = { pos: ctl.shotA.pos.clone(), look: ctl.shotA.pos.clone().addScaledVector(midP, 60) };
    ctl.shotBP = { pos: V(g.x, g.y + 8.8, g.z).addScaledVector(toOak, -4.8),
      look: V(g.x, g.y + 0.3, g.z).addScaledVector(toOak, 2.5) };
    ctl.cam = { pos: ctl.shotA.pos.clone(), look: ctl.shotA.look.clone() };
    if (isPortrait()) { ctl.cam.pos.copy(ctl.shotAP.pos); ctl.cam.look.copy(ctl.shotAP.look); }
    if (K.flashHint) K.flashHint('Something stirs in the west…', 2.4);
  };
  ctl.tick = (dt) => {
    if (!ctl.active) return;
    ctl.t += dt;
    const t = ctl.t;
    if (ctl.skip || t >= ctl.dur) { ctl.end(); return; }
    // A (0-2.3 s): look west as the smudge rises into the evil sun. B (2.3-6.0 s): high angle, the oak's shadow
    // reaches for Foto and pulls pale wisps out of him. 6.0-6.8 s: settle, then the follow camera takes over.
    const kAB = smooth((t - 2.0) / 1.2), por = isPortrait(), A = por ? ctl.shotAP : ctl.shotA, B = por ? ctl.shotBP : ctl.shotB;
    ctl.cam.pos.copy(A.pos).lerp(B.pos, kAB);
    ctl.cam.look.copy(A.look).lerp(B.look, kAB);
    fingers.setCineReach(smooth((t - 2.6) / 2.4));
    if (suns) {
      const fade = smooth(t / 0.5) * (1 - smooth((t - 3.4) / 0.8)), D = 300, cp = ctl.cam.pos;
      suns.evil.visible = suns.good.visible = fade > 0.001;
      suns.evil.position.copy(cp).addScaledVector(ctl.evilSky, D); suns.evil.scale.setScalar(D * 0.3); suns.evil.material.opacity = fade;
      suns.good.position.copy(cp).addScaledVector(por ? ctl.goodSkyP : ctl.goodSky, D); suns.good.scale.setScalar(D * 0.26); suns.good.material.opacity = fade;
    }
    if (t > 2.6 && !ctl._creep) { ctl._creep = true; callAudioHook('onShadeFinger', 'stir', 0.45); }
  };
  ctl.end = () => {
    if (!ctl.active) return;
    ctl.active = false; ctl.done = true; ctl.cam = null;
    if (suns) suns.evil.visible = suns.good.visible = false;
    fingers.endCine();
    fingers.arm();
    ctl.post = { t: 0, shown: false };   // main.js shows the shade line after a short clear gap (one message at a time)
  };
  ctl.shadeLine = 'The shade has woken. If Foto lingers by a shadow, it reaches for him. Lamps and sunlit patches are safe.';
  ctl.busy = () => !!(ctl.pending || ctl.active || ctl.post);
  ctl.reset = () => { if (suns) suns.evil.visible = suns.good.visible = false; if (ctl.active) { ctl.active = false; fingers.endCine(); } ctl.cam = null; ctl.done = false; ctl._creep = false;
    ctl.enabled = !stilePlayedThisPage; ctl.pending = false; ctl.clearT = 0; ctl.post = null; };
  return ctl;
}
