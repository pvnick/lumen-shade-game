#!/usr/bin/env node
// Deterministic generator for merged A+B+C Level 2 ("The Hushed Village").
// Reads /workspace/lumen-blueprints/level2-hushed-village/level2_hushed_village_parametric_spec.json
// and writes levels/village/heights.json and levels/village/level.json.
// Running it twice produces byte-identical output.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SPEC_PATH = '/workspace/lumen-blueprints/level2-hushed-village/level2_hushed_village_parametric_spec.json';
const VILLAGE_DIR = path.join(ROOT, 'levels', 'village');

const spec = JSON.parse(fs.readFileSync(SPEC_PATH, 'utf8'));

// ========================================================================= Geometry Helpers

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-12 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function distToPolyEdge(x, z, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

// ========================================================================= 1. Heightfield Generation

const ORIGIN_X = -66;
const ORIGIN_Z = -54;
const SIZE_X = 132;
const SIZE_Z = 112;
const RES = 1;
const NX = SIZE_X / RES + 1; // 133
const NZ = SIZE_Z / RES + 1; // 113

const terrainData = spec.terraces_and_terrain;
const boundaryPoly = terrainData.level_boundary.engine;
const terraces = terrainData.terraces.map((t) => ({
  id: t.id,
  elev: t.elevation_m,
  poly: t.polygon.engine,
}));
const bowlOuter = terrainData.sunken_beacon_courtyard_bowl.polygon.engine;
const bowlFloor = terrainData.sunken_beacon_courtyard_bowl.floor_polygon.engine;
const bowlElev = terrainData.sunken_beacon_courtyard_bowl.elevation_m; // 1.5
const bowlRimElev = terrainData.sunken_beacon_courtyard_bowl.rim_elevation_m; // 3.0
const ravinePoly = terrainData.sunken_quarry_ravine.polygon.engine;
const ravineElev = terrainData.sunken_quarry_ravine.elevation_m; // -4.0
const trenchPoly = terrainData.shade_cart_trench.polygon.engine;
const trenchLow = terrainData.shade_cart_trench.elevation_low_m; // 1.5
const trenchHigh = terrainData.shade_cart_trench.elevation_high_m; // 3.5
const nwNorthBand = terrainData.nw_forest_edge_slope.north_band_polygon.engine;
const nwWestBand = terrainData.nw_forest_edge_slope.west_band_polygon.engine;
const nwRange = terrainData.nw_forest_edge_slope.elevation_range_m; // [9.0, 11.0]

// Shade-cart rail axis from (26,-22) -> (29,1)
const cartRail = spec.puzzle_verbs_and_beats.verbs.shade_cart.rail_polyline.engine;
const railA = cartRail[0];
const railB = cartRail[cartRail.length - 1];
const railDx = railB[0] - railA[0];
const railDz = railB[1] - railA[1];
const railLen = Math.hypot(railDx, railDz);
const railUx = railDx / railLen;
const railUz = railDz / railLen;

function trenchFloorAtS(s) {
  // Smooth entry ramp from T0 (0.0) at south mouth s = -4 up to 1.5 at s = 2 (6 m run, ~14 deg),
  // gentle incline 1.5 -> 3.5 along trench s = 2..21 (~6 deg),
  // smooth exit back to T3 (3.0) over s = 21..24 (~9.5 deg).
  if (s <= -4.0) return 0.0;
  if (s < 2.0) return lerp(0.0, trenchLow, (s + 4.0) / 6.0);
  if (s <= 21.0) return lerp(trenchLow, trenchHigh, (s - 2.0) / 19.0);
  if (s < 24.0) return lerp(trenchHigh, 3.0, (s - 21.0) / 3.0);
  return 3.0;
}

// Precompute ramp rectangles from spec
const ramps = spec.ramps.map((r) => {
  const [ax, az] = r.low_end.engine;
  const [bx, bz] = r.high_end.engine;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  return {
    id: r.id,
    ax,
    az,
    bx,
    bz,
    ux: dx / len,
    uz: dz / len,
    len,
    hw: r.width_m * 0.5 + 0.5, // slight margin so full width_m is smooth on 1m grid
    lo: r.low_elevation_m,
    hi: r.high_elevation_m,
  };
});

// Approach landings bridging spec ramp endpoints that lie just past a jagged terrace seam
const approachCorridors = [
  // R1 high end (-47, -12) -> bowl mouth (-40, -6) along S_WEST_ARM_BOWL at +1.5
  { pts: [[-47.0, -12.0], [-44.0, -9.0], [-40.0, -6.0]], halfW: 3.4, elev: 1.5 },
  // R2 high end (-23, 8) -> Prism 2 / S_RIM_EXIT (-20, 6) -> R7 low end (-20, 11) at +3.0
  { pts: [[-23.0, 8.0], [-20.0, 6.0], [-20.0, 11.0]], halfW: 3.2, elev: 3.0 },
  // Bowl north rim walkway (-41, 6.5) -> (-33, 6.8) -> (-23, 8.0) at +3.0 (south of B27 at z >= 8.54)
  { pts: [[-41.0, 6.2], [-36.0, 7.0], [-28.0, 7.2], [-23.0, 8.0]], halfW: 2.0, elev: 3.0 },
  // R3 low approach (-41.0, 5.2) -> (-41.0, 8.0) at +3.0 (clears BEACON at (-43, 1))
  { pts: [[-41.0, 5.2], [-41.0, 8.0]], halfW: 2.8, elev: 3.0 },
  // Prism 1 rim perch at (-27, -7.5) connected SE to the +3.0 courtyard rim
  { pts: [[-27.0, -7.5], [-23.5, -8.5]], halfW: 1.8, elev: 3.0 },
];

// Building footprints that flank the trench (avoid beveling trench slopes into B11/B17)
const trenchFlankBldgs = spec.buildings
  .filter((b) => b.id === 'B11' || b.id === 'B17')
  .map((b) => b.footprint.engine);

// Synced v37 spatial overrides (matching src/mechanics/escort.ts; B23 preserved verbatim for Prism 3 beam clearance)
const LP6_POS = [-26.0, 22.0];
const BRIDGE_RECEPTOR_POS = [-14.2, 3.2];
const SOUTH_ROW_STAGGER = {
  B02: { angleDeg: 7, centroid: [30, -41.7], poly: [[23.36, -45.03], [37.25, -43.32], [36.64, -38.37], [22.75, -40.08]] },
  B03: { angleDeg: -181, centroid: [10.33, -42.88], poly: [[17.93, -47.02], [1.93, -46.73], [2, -42.74], [11, -42.9], [11.07, -38.89], [18.07, -39.02]] },
  B04: { angleDeg: -10, centroid: [-10, -40.4], poly: [[-16.42, -42.31], [-4.61, -44.4], [-3.58, -38.49], [-15.39, -36.4]] },
  B05: { angleDeg: 8, centroid: [-28, -43.4], poly: [[-34.51, -47.34], [-20.65, -45.4], [-21.49, -39.46], [-35.35, -41.4]] },
  B06: { angleDeg: -8, centroid: [-48, -40.1], poly: [[-54.42, -42.73], [-42.54, -44.4], [-41.58, -37.47], [-53.46, -35.8]] },
};
// Verify every staggered south-row footprint stays inside the playable boundary
for (const [bid, b] of Object.entries(SOUTH_ROW_STAGGER)) {
  for (const [px, pz] of b.poly) {
    if (!pointInPoly(px, pz, boundaryPoly)) {
      throw new Error(`Staggered building ${bid} vertex [${px},${pz}] lies outside boundaryPoly!`);
    }
  }
}

function baseTerraceElevation(x, z) {
  for (let i = 0; i < terraces.length; i++) {
    if (pointInPoly(x, z, terraces[i].poly)) return terraces[i].elev;
  }
  let bestD = Infinity;
  let bestE = 0;
  for (let i = 0; i < terraces.length; i++) {
    const d = distToPolyEdge(x, z, terraces[i].poly);
    if (d < bestD) {
      bestD = d;
      bestE = terraces[i].elev;
    }
  }
  return bestE;
}

function sampleHeight(x, z) {
  // 1. Base terrace elevation
  let h = baseTerraceElevation(x, z);

  // 2. NW forest edge bands: gentle rise from +9 toward +11
  if (pointInPoly(x, z, nwNorthBand)) {
    const dOut = pointInPoly(x, z, boundaryPoly) ? 0 : distToPolyEdge(x, z, boundaryPoly);
    const frac = clamp(dOut / 6.0, 0, 1);
    h = Math.max(h, lerp(nwRange[0], nwRange[1], smoothstep(frac)));
  } else if (pointInPoly(x, z, nwWestBand)) {
    const dOut = pointInPoly(x, z, boundaryPoly) ? 0 : distToPolyEdge(x, z, boundaryPoly);
    const frac = clamp(dOut / 4.0, 0, 1);
    h = h + 2.0 * smoothstep(frac);
  }

  // 3. Sunken Beacon Courtyard bowl (+1.5 flat floor, smooth rim blend to +3.0)
  if (pointInPoly(x, z, bowlFloor)) {
    h = bowlElev;
  } else if (pointInPoly(x, z, bowlOuter)) {
    const dFloor = distToPolyEdge(x, z, bowlFloor);
    const dOuter = distToPolyEdge(x, z, bowlOuter);
    const t = dFloor + dOuter > 1e-6 ? dFloor / (dFloor + dOuter) : 1;
    h = lerp(bowlElev, bowlRimElev, smoothstep(t));
  }

  // 4. Shade-Cart trench (+1.5 -> +3.5 incline with walkable south mouth, north exit & flanks)
  const rpx = x - railA[0];
  const rpz = z - railA[1];
  const sRail = rpx * railUx + rpz * railUz;
  const latRail = Math.abs(-rpx * railUz + rpz * railUx);
  const inTrenchPoly = pointInPoly(x, z, trenchPoly);
  const inSouthMouth = sRail >= -4.5 && sRail <= 3.0 && latRail <= 3.5;
  const inNorthExit = sRail >= 19.5 && sRail <= 24.5 && latRail <= 3.5;
  if (inTrenchPoly || inSouthMouth || inNorthExit) {
    h = trenchFloorAtS(sRail);
  } else if (sRail >= -5.0 && sRail <= 25.0 && latRail <= 7.5) {
    const inFlankBldg = trenchFlankBldgs.some((p) => pointInPoly(x, z, p));
    if (!inFlankBldg) {
      const dTrench = Math.min(
        distToPolyEdge(x, z, trenchPoly),
        sRail >= -4.5 && sRail <= 24.5 ? Math.max(0, latRail - 3.5) : Infinity
      );
      if (dTrench < 2.2) {
        h = lerp(trenchFloorAtS(sRail), h, smoothstep(dTrench / 2.2));
      }
    }
  }

  // 5. Flat transition landings where spec ramp endpoints cross a jagged retaining-wall edge
  for (let i = 0; i < approachCorridors.length; i++) {
    const c = approachCorridors[i];
    if (distToPolyline(x, z, c.pts) <= c.halfW) {
      h = c.elev;
    }
  }

  // 6. Ramps R1..R7 (override terrace edges, bowl lip & trench sides; extend 1.5 m past each end)
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const px = x - r.ax;
    const pz = z - r.az;
    const s = px * r.ux + pz * r.uz;
    const lat = Math.abs(-px * r.uz + pz * r.ux);
    if (lat <= r.hw && s >= -1.5 && s <= r.len + 1.5) {
      const t = clamp(s / r.len, 0, 1);
      h = lerp(r.lo, r.hi, t);
    }
  }

  // 7. Quarry ravine (-4.0 sheer walls, applied last so ravine stays sheer and impassable)
  if (pointInPoly(x, z, ravinePoly)) {
    h = ravineElev;
  }

  return h;
}

const rows = [];
for (let iz = 0; iz < NZ; iz++) {
  const lz = ORIGIN_Z + iz * RES;
  const row = new Array(NX);
  for (let ix = 0; ix < NX; ix++) {
    const lx = ORIGIN_X + ix * RES;
    row[ix] = Math.round(sampleHeight(lx, lz) * 1000);
  }
  rows.push(row);
}

const heightsJson = {
  unit: 0.001,
  nX: NX,
  nZ: NZ,
  rows,
};

// Verify ramp smoothness on the generated height grid
function gridGroundAt(lx, lz) {
  const gx = clamp((lx - ORIGIN_X) / RES, 0, NX - 1);
  const gz = clamp((lz - ORIGIN_Z) / RES, 0, NZ - 1);
  const ix = Math.min(NX - 2, Math.floor(gx));
  const iz = Math.min(NZ - 2, Math.floor(gz));
  const fx = gx - ix;
  const fz = gz - iz;
  const h00 = rows[iz][ix] / 1000;
  const h10 = rows[iz][ix + 1] / 1000;
  const h01 = rows[iz + 1][ix] / 1000;
  const h11 = rows[iz + 1][ix + 1] / 1000;
  return fz >= fx
    ? h00 + (h11 - h01) * fx + (h01 - h00) * fz
    : h00 + (h10 - h00) * fx + (h11 - h10) * fz;
}

for (const r of ramps) {
  let maxStep = 0;
  let prev = gridGroundAt(r.ax - r.ux * 1.0, r.az - r.uz * 1.0);
  const steps = Math.ceil((r.len + 2.0) * 2);
  for (let k = 1; k <= steps; k++) {
    const s = -1.0 + ((r.len + 2.0) * k) / steps;
    const cur = gridGroundAt(r.ax + r.ux * s, r.az + r.uz * s);
    const d = Math.abs(cur - prev);
    if (d > maxStep) maxStep = d;
    prev = cur;
  }
  if (maxStep > 0.34) {
    throw new Error(`Ramp ${r.id} has step ${maxStep.toFixed(3)} m > 0.34 m!`);
  }
}

// ========================================================================= 2. level.json Generation

// Stone surface rects derived from districts_and_streets.streets_and_plazas + ramps
const stoneSurfaces = [];
const addStoneRect = (x0, z0, x1, z1) => {
  stoneSurfaces.push({
    rect: [+Math.min(x0, x1).toFixed(2), +Math.min(z0, z1).toFixed(2), +Math.max(x0, x1).toFixed(2), +Math.max(z0, z1).toFixed(2)],
    surface: 'stone',
  });
};

for (const sp of spec.districts_and_streets.streets_and_plazas) {
  if (sp.polygon) {
    const pts = sp.polygon.engine;
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    addStoneRect(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
  } else if (sp.polyline) {
    const pts = sp.polyline.engine;
    const hw = (sp.width_m || 5.5) * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const nSub = Math.max(1, Math.ceil(segLen / 7.0));
      for (let k = 0; k < nSub; k++) {
        const t0 = k / nSub;
        const t1 = (k + 1) / nSub;
        const p0x = lerp(ax, bx, t0);
        const p0z = lerp(az, bz, t0);
        const p1x = lerp(ax, bx, t1);
        const p1z = lerp(az, bz, t1);
        addStoneRect(Math.min(p0x, p1x) - hw * 0.65, Math.min(p0z, p1z) - hw * 0.65, Math.max(p0x, p1x) + hw * 0.65, Math.max(p0z, p1z) + hw * 0.65);
      }
    }
  }
}
for (const r of ramps) {
  addStoneRect(Math.min(r.ax, r.bx) - 2.5, Math.min(r.az, r.bz) - 2.5, Math.max(r.ax, r.bx) + 2.5, Math.max(r.az, r.bz) + 2.5);
}

// Spawn, lamps, shrine & goal from spec
const spawnPos = spec.light_posts_and_creatures.spawn.position.engine; // [43, -43]
const shrinePos = spec.light_posts_and_creatures.light_shrine.position.engine; // [-14, 36]
const greatTreePos = spec.light_posts_and_creatures.great_tree.position.engine; // [-36, 41]
// Face NW from spawn toward Great Tree
const spawnFace = +Math.atan2(greatTreePos[0] - spawnPos[0], greatTreePos[1] - spawnPos[1]).toFixed(3); // -0.755
// Place startLamp at [43.8, -43.8] with offset [-0.8, 0.8] -> spawn [43, -43], dist 1.131 <= 1.5
const startLamp = {
  x: +(spawnPos[0] + 0.8).toFixed(2),
  z: +(spawnPos[1] - 0.8).toFixed(2),
  kind: 'post',
  name: 'Entry Gate Lamp',
  face: spawnFace,
  offset: [-0.8, 0.8],
};

const lamps = [
  ...spec.light_posts_and_creatures.light_posts.map((lp) => {
    const pos = lp.id === 'LP6' ? LP6_POS : lp.position.engine;
    return {
      x: pos[0],
      z: pos[1],
      kind: 'post',
      name: `${lp.id} ${lp.location}`,
    };
  }),
  {
    x: shrinePos[0],
    z: shrinePos[1],
    kind: 'shrine',
    name: 'Light Shrine',
    goal: true,
  },
];

// Navigation blockers: retaining walls, ravine perimeter, trench shutter, shortcut shutter.
// Blocking the +3->+6 line in the solver nav graph (leaving gated bridge_s->bridge_n and shortcut_s->shortcut_n)
// ensures the smart solver solves the puzzle gates while the dumb greedy bot cannot bypass them.
const navBlockers = [];
for (const rw of terrainData.retaining_wall_drop_edges) {
  const pts = rw.polyline.engine;
  for (let i = 0; i < pts.length - 1; i++) {
    // On RW_0_3 keep R1 (-48..-46) and trench mouth (24..31) open; on RW_6_9 keep R5 (-28..-23) and R6 (24..30) open;
    // on RW_3_6 keep the full line blocked so solver must cross the gated Ravine Bridge or Shortcut Shutter.
    const a = pts[i];
    const b = pts[i + 1];
    if (rw.id === 'RW_0_3') {
      if ((a[0] <= -44 && b[0] <= -44) || (a[0] >= 14 && b[0] <= 42)) continue;
    }
    if (rw.id === 'RW_6_9') {
      if ((a[0] >= -32 && b[0] <= -16) || (a[0] >= 12 && b[0] <= 40)) continue;
    }
    navBlockers.push({ from: a, to: b, radius: 1.1, note: `${rw.id} seg ${i}` });
  }
}
// Ravine perimeter blockers
for (let i = 0; i < ravinePoly.length; i++) {
  navBlockers.push({
    from: ravinePoly[i],
    to: ravinePoly[(i + 1) % ravinePoly.length],
    radius: 1.0,
    note: `ravine edge ${i}`,
  });
}
// Trench shutter & shortcut shutter lines
const trenchShutterSpec = spec.puzzle_verbs_and_beats.verbs.shadow_shutters.find((s) => s.id === 'TRENCH_SHUTTER');
const shortcutShutterSpec = spec.puzzle_verbs_and_beats.verbs.shadow_shutters.find((s) => s.id === 'SHORTCUT_SHUTTER');
navBlockers.push({
  from: [trenchShutterSpec.from.engine[0] - 4, trenchShutterSpec.from.engine[1]],
  to: [trenchShutterSpec.to.engine[0] + 4, trenchShutterSpec.to.engine[1]],
  radius: 1.1,
  note: 'trench shutter line',
});
navBlockers.push({
  from: [shortcutShutterSpec.from.engine[0] - 2, shortcutShutterSpec.from.engine[1] - 0.8],
  to: [shortcutShutterSpec.to.engine[0] + 2, shortcutShutterSpec.to.engine[1] + 0.8],
  radius: 1.1,
  note: 'shortcut shutter line',
});

const verbs = spec.puzzle_verbs_and_beats.verbs;
const brazierPos = verbs.brass_brazier_socket.position.engine; // [-36, -3]
const beaconPos = verbs.reclamation_beacon.position.engine; // [-43, 1]
const prism1Pos = verbs.prism_mirrors.find((p) => p.id === 'PRISM_1').position.engine; // [-27, -7.5]
const prism2Pos = verbs.prism_mirrors.find((p) => p.id === 'PRISM_2').position.engine; // [-21, 6]
const prism3Pos = verbs.prism_mirrors.find((p) => p.id === 'PRISM_3').position.engine; // [28, 23]
const cartStart = verbs.shade_cart.start_position.engine; // [27.5, -11]
const trenchSensor = trenchShutterSpec.sensor.engine; // [28, -6]
const shortcutSensor = shortcutShutterSpec.sensor.engine; // [-11, 19.5]

const levelJson = {
  format: 1,
  id: 'village',
  name: 'The Hushed Village',
  sub: 'Terraced Village · Lantern, Beacon, Bridge & Light Shrine',
  goalName: 'Light Shrine',
  intro: 'Carry the lantern across the terraced village, shelter every creature in warm light, and lead all thirteen companions home to the Light Shrine.',
  outro: 'Beneath the Great Tree, the hushed village gathers in warm light once more.',
  origin: [41000, 0],
  day: 180,
  night: 40,
  startF: 0.25,
  floorY: -12,
  killY: -3.2,
  theme: 'first-light',
  switches: [
    { sw: 0, name: 'Trench Shadow Shutter' },
    { sw: 1, name: 'Ravine Light-Solid Bridge' },
    { sw: 2, name: 'Shortcut Shadow Shutter' },
  ],
  terrain: {
    origin: [ORIGIN_X, ORIGIN_Z],
    size: [SIZE_X, SIZE_Z],
    res: RES,
    nX: NX,
    nZ: NZ,
    heights: 'heights.json',
    surface: 'grass',
    maxSlopeDeg: 50,
    stepHeight: 0.35,
    triangulation: 'v00-v11',
    mesh: false,
    surfaces: stoneSurfaces,
  },
  bounds: {
    walkable: boundaryPoly,
    lips: 0.4,
  },
  startLamp,
  lamps,
  goal: {
    x: shrinePos[0],
    z: shrinePos[1],
    r: 3.4,
  },
  colBoxes: [],
  groundBoxes: [],
  walls: [],
  zones: [],
  // Schema-required gate movers (real diagonal/trench shutter & bridge visuals/colliders are owned by escort.ts)
  movers: [
    {
      id: 'trenchShutter',
      audioKind: 'gate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { allSw: [0], on: 1, rest: 0 },
        keys: [
          { at: 0, p: [trenchSensor[0], -30, trenchSensor[1]] },
          { at: 1, p: [trenchSensor[0], -35, trenchSensor[1]] },
        ],
      },
      target: {
        kind: 'wall',
        size: [0.5, 0.5, 0.5],
        occlude: false,
        color: 8158068,
      },
    },
    {
      id: 'ravineBridge',
      audioKind: 'gate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { allSw: [1], on: 1, rest: 0 },
        keys: [
          { at: 0, p: [-6, -30, 6] },
          { at: 1, p: [-6, -35, 6] },
        ],
      },
      target: {
        kind: 'wall',
        size: [0.5, 0.5, 0.5],
        occlude: false,
        color: 8158068,
      },
    },
    {
      id: 'shortcutShutter',
      audioKind: 'gate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { allSw: [2], on: 1, rest: 0 },
        keys: [
          { at: 0, p: [shortcutSensor[0], -30, shortcutSensor[1]] },
          { at: 1, p: [shortcutSensor[0], -35, shortcutSensor[1]] },
        ],
      },
      target: {
        kind: 'wall',
        size: [0.5, 0.5, 0.5],
        occlude: false,
        color: 8158068,
      },
    },
  ],
  navigation: {
    start: spawnPos,
    goal: shrinePos,
    anchors: [
      { name: 'lantern_court', at: spec.light_posts_and_creatures.carryable_lantern.position.engine },
      { name: 'lp1', at: [-26, -30] },
      { name: 'lp2', at: [40, -29] },
      { name: 'r1_low', at: [-48.5, -20] },
      { name: 'r1_high', at: [-47, -12] },
      { name: 'brazier', at: brazierPos },
      { name: 'beacon', at: beaconPos },
      { name: 'prism1', at: prism1Pos },
      { name: 'r2_low', at: [-29, 3] },
      { name: 'r2_high', at: [-23, 8] },
      {
        name: 'trench_cart',
        at: cartStart,
        act: { sw: 0, kind: 'set', v: 1, label: 'Push Shade-Cart with Lantern' },
      },
      { name: 'trench_s', at: [27.5, -9] },
      { name: 'trench_n', at: [28.5, -2] },
      { name: 'lp3', at: [14, -3] },
      { name: 'lp4', at: [48, -3] },
      {
        name: 'prism2',
        at: prism2Pos,
        act: { sw: 1, kind: 'set', v: 1, label: 'Aim Prism 2 to Lock Bridge' },
      },
      { name: 'bridge_s', at: [-15.5, -0.5] },
      { name: 'bridge_n', at: [-2.0, 12.0] },
      { name: 'lp5', at: [20, 19] },
      { name: 'lp6', at: LP6_POS },
      { name: 'lp7', at: [36, 20] },
      {
        name: 'prism3',
        at: prism3Pos,
        act: { sw: 2, kind: 'set', v: 1, label: 'Aim Prism 3 at Shortcut Shutter' },
      },
      { name: 'shortcut_s', at: [-18, 14] },
      { name: 'shortcut_n', at: [-12, 23] },
      { name: 'r5_low', at: [-28, 25] },
      { name: 'r5_high', at: [-23, 33] },
    ],
    lattice: {
      x: [-60, 58],
      z: [-46, 46],
      step: 6,
      inBoundsPad: 0.8,
      anchorClear: 2.0,
      link: 9.0,
      sampleStep: 0.8,
    },
    blockers: navBlockers,
    jumps: [],
    links: [
      ['start', 'lantern_court'],
      ['lantern_court', 'lp2'],
      ['lantern_court', 'lp1'],
      ['lp1', 'r1_low'],
      ['r1_low', 'r1_high'],
      ['r1_high', 'brazier'],
      ['brazier', 'beacon'],
      ['brazier', 'r2_low'],
      ['r2_low', 'r2_high'],
      ['r2_high', 'prism2'],
      ['prism2', 'bridge_s'],
      ['lantern_court', 'trench_cart'],
      ['trench_cart', 'trench_s'],
      ['trench_n', 'lp3'],
      ['trench_n', 'lp4'],
      ['bridge_n', 'lp5'],
      ['bridge_n', 'lp6'],
      ['lp5', 'prism3'],
      ['lp5', 'lp7'],
      ['prism2', 'shortcut_s'],
      ['shortcut_n', 'lp6'],
      ['lp6', 'r5_low'],
      ['r5_low', 'r5_high'],
      ['r5_high', 'goal'],
    ],
  },
  gates: [
    {
      id: 'trenchShutter',
      trial: 'trial_trench',
      nav: ['trench_s', 'trench_n'],
      solverNeeds: [0],
      gameNeeds: [0],
      barrier: { lx: trenchSensor[0], lz: trenchSensor[1], halfOpen: 4.0, halfWidth: 4.2 },
    },
    {
      id: 'ravineBridge',
      trial: 'trial_bridge',
      nav: ['bridge_s', 'bridge_n'],
      solverNeeds: [1],
      gameNeeds: [1],
      barrier: { lx: -6, lz: 6, halfOpen: 0.25, halfWidth: 0.35 },
    },
    {
      id: 'shortcutShutter',
      trial: 'trial_shortcut',
      nav: ['shortcut_s', 'shortcut_n'],
      solverNeeds: [2],
      gameNeeds: [2],
      barrier: { lx: -15.2, lz: 18.0, halfOpen: 0.2, halfWidth: 0.3 },
    },
  ],
  gateBarrier: {
    halfWidth: 40,
    height: 4.5,
    depth: 0.6,
  },
  interactables: [],
  trials: [
    {
      id: 'trial_trench',
      trialNum: 1,
      name: 'Shade-Cart Trench Shutter',
      logic: { sets: [0], reads: [0], unlocks: 'trenchShutter' },
      gate: {
        id: 'trenchShutter',
        trialNum: 1,
        name: 'Trench Shadow Shutter',
        lx: trenchSensor[0],
        lz: trenchSensor[1],
        width: 8.0,
        orbs: [{ id: 'trench_shutter_orb', polarity: 'sun', swIdx: 0 }],
      },
      shutters: [
        {
          id: 'trench_shutter',
          name: 'Trench Shadow Shutter',
          swIdx: 0,
          lx: trenchSensor[0],
          lz: trenchSensor[1],
          w: 8.0,
          h: 3.6,
          d: 0.6,
          slideOffset: [0, -4.0, 0],
          leverLx: cartStart[0],
          leverLz: cartStart[1],
        },
      ],
    },
    {
      id: 'trial_bridge',
      trialNum: 2,
      name: 'Quarry Ravine Light-Solid Bridge',
      logic: { sets: [1], reads: [1], unlocks: 'ravineBridge' },
      gate: {
        id: 'ravineBridge',
        trialNum: 2,
        name: 'Ravine Light-Solid Bridge',
        lx: -6,
        lz: 6,
        width: 4.5,
        orbs: [{ id: 'ravine_bridge_orb', polarity: 'sun', swIdx: 1 }],
      },
      shutters: [
        {
          id: 'bridge_lock',
          name: 'Bridge Receptor Lock',
          swIdx: 1,
          lx: BRIDGE_RECEPTOR_POS[0],
          lz: BRIDGE_RECEPTOR_POS[1],
          w: 4.5,
          h: 2.0,
          d: 0.6,
          slideOffset: [0, -4.0, 0],
          leverLx: prism2Pos[0],
          leverLz: prism2Pos[1],
        },
      ],
    },
    {
      id: 'trial_shortcut',
      trialNum: 3,
      name: 'Shortcut Shadow Shutter',
      logic: { sets: [2], reads: [2], unlocks: 'shortcutShutter' },
      gate: {
        id: 'shortcutShutter',
        trialNum: 3,
        name: 'Shortcut Shadow Shutter',
        lx: shortcutSensor[0],
        lz: shortcutSensor[1],
        width: 7.6,
        orbs: [{ id: 'shortcut_shutter_orb', polarity: 'sun', swIdx: 2 }],
      },
      shutters: [
        {
          id: 'shortcut_shutter',
          name: 'Shortcut Shadow Shutter',
          swIdx: 2,
          lx: shortcutSensor[0],
          lz: shortcutSensor[1],
          w: 7.6,
          h: 3.6,
          d: 0.6,
          slideOffset: [0, -4.0, 0],
          leverLx: prism3Pos[0],
          leverLz: prism3Pos[1],
        },
      ],
    },
  ],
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
      rate: 24,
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
    { id: 'lower_gate_court', rect: [-62, -50, 62, -16], role: 'plaza', counterSunMode: 'faint' },
    { id: 'mid_village_loop', rect: [-62, -16, 62, 6], role: 'square', counterSunMode: 'smudge' },
    { id: 'upper_bell_court', rect: [-62, 6, 62, 26], role: 'market', counterSunMode: 'smudge' },
    { id: 'shrine_overlook', rect: [-62, 26, 62, 50], role: 'shrine', counterSunMode: 'faint' },
  ],
  events: [],
  triggers: [
    {
      id: 'village_beat1_hint',
      once: true,
      when: { zMin: -46 },
      prompt: {
        title: 'The Hushed Village',
        body: 'Pick up the lantern in Lantern Court — creatures only follow while you carry the lantern. Park it in the courtyard brazier so you can climb the rim and aim Prism 1 at the Reclamation Beacon.',
        short: 'Carry the lantern — creatures only follow while you carry it.',
        at: spec.light_posts_and_creatures.carryable_lantern.position.engine,
        demo: { kind: 'use', from: spawnPos },
        tone: 'info',
        dur: 6,
      },
    },
    {
      id: 'village_beat2_hint',
      once: true,
      when: { zMin: -24 },
      prompt: {
        title: 'The Unattended Rail',
        body: 'Dock the lantern in the Shade-Cart cradle on the east incline and push it up the rail to trip the mid-trench Shadow Shutter.',
        short: 'Dock the lantern in the Shade-Cart and push it through the shutter sensor.',
        at: cartStart,
        demo: { kind: 'use', from: [26, -22] },
        tone: 'info',
        dur: 6,
      },
    },
    {
      id: 'village_beat3_hint',
      once: true,
      when: { zMin: -6 },
      prompt: {
        title: 'The Split-Flock Ravine',
        body: 'Aim Prism 2 from the lit Reclamation Beacon into the Light-Solid Bridge receptor to lock the span permanently, then carry the lantern across with your companions.',
        short: 'Bounce the lit Beacon through Prism 2 to lock the bridge solid.',
        at: prism2Pos,
        demo: { kind: 'use', from: [-23, 8] },
        tone: 'info',
        dur: 6,
      },
    },
    {
      id: 'village_beat4_hint',
      once: true,
      when: { zMin: 14 },
      prompt: {
        title: 'Victory Loop & Shrine Ascent',
        body: 'Aim Prism 3 at the Shortcut Shadow Shutter to open the return ramp, gather all thirteen companions, and lead them up to the Light Shrine beneath the Great Tree.',
        short: 'Aim Prism 3 at the Shortcut Shutter, gather all 13, and climb to the Shrine.',
        at: prism3Pos,
        demo: { kind: 'use', from: [20, 19] },
        tone: 'info',
        dur: 6,
      },
    },
  ],
  dressing: {
    spawn: { x: spawnPos[0], y: 0, z: spawnPos[1], face: spawnFace },
    lamps: [],
    acts: [],
    walls: [],
    zones: [],
    rooms: [],
    waterEdges: [],
  },
};

fs.mkdirSync(VILLAGE_DIR, { recursive: true });
fs.writeFileSync(path.join(VILLAGE_DIR, 'heights.json'), JSON.stringify(heightsJson) + '\n');
fs.writeFileSync(path.join(VILLAGE_DIR, 'level.json'), JSON.stringify(levelJson, null, 2) + '\n');

console.log(
  `[gen-village-merged] wrote heights.json (${NX}x${NZ}, res=${RES}m, origin=[${ORIGIN_X},${ORIGIN_Z}]) and level.json (${lamps.length} lamps, ${stoneSurfaces.length} stone rects, ${navBlockers.length} nav blockers)`
);
