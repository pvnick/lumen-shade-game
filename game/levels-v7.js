// Lumen v7 redesigned levels (L1 First Light .. L8 The Rimeglass Crevasse).
// Built on the real v7 engine (game/movers.js, game/zones.js, game/audio-hooks.js) with no stubs/shims.
// Map convention: 1 cell = 4 m; harness x (along level) -> local +z (north), harness row z -> local x (middle row = 0).
import { buildWorld as buildFirstLightWorld, L1_THEME } from './assets/worlds/L1/first-light.world.js';

const CELL = 4;
const OFF = -60;
const ZONE_H = 1.4;

// v7.2: drain suns default to the inverse look in the engine. Flip this to true (and you can drop
// look: { kind: 'legacy' } on later levels) when Paul opens the look past Level 1.
const V72_INVERSE_DRAIN_ON_L2_L8 = false;
function laterDrainLook() {
  return V72_INVERSE_DRAIN_ON_L2_L8 ? { kind: 'inverse', bloom: false } : { kind: 'legacy' };
}
function withLaterDrainLook(suns) {
  if (!suns || !suns.evil) return suns;
  if (suns.evil.look) return suns;
  return { ...suns, evil: { ...suns.evil, look: laterDrainLook() } };
}

// Keys that are "on" during day-fraction windows over the whole cycle (period 'cycle')
function cycleKeys(day, night, wins, onP, offP, eps = 0.003) {
  const C = day + night;
  const ks = [{ at: 0, p: offP }];
  const ws = wins.map(([a, b]) => [a * day / C, b * day / C]).sort((x, y) => x[0] - y[0]);
  for (const [A, B] of ws) {
    const a0 = Math.max(ks[ks.length - 1].at + 1e-4, A - eps);
    ks.push(
      { at: a0, p: offP },
      { at: Math.max(a0 + 1e-4, A), p: onP },
      { at: B, p: onP },
      { at: Math.min(0.9999, B + eps), p: offP },
    );
  }
  ks.push({ at: 1, p: offP });
  if (ws.length && ws[0][0] <= 0) ks.splice(0, 3, { at: 0, p: onP });
  return { type: 'keys', period: 'cycle', unit: 'f', mode: 'loop', keys: ks };
}

// Keys "on" for u in [u0, u1) of a short period (seconds); u0 may be > u1 (wraps)
function pulseKeys(period, u0, u1, onP, offP, phase = 0, eps = 0.01) {
  const n = x => ((x % 1) + 1) % 1;
  const a = n(u0), b = n(u1);
  let ks;
  if (a < b) {
    ks = [
      { at: 0, p: offP },
      { at: Math.max(0.0001, a - eps), p: offP },
      { at: a, p: onP },
      { at: b, p: onP },
      { at: Math.min(0.9999, b + eps), p: offP },
      { at: 1, p: offP },
    ];
  } else {
    ks = [
      { at: 0, p: onP },
      { at: b, p: onP },
      { at: Math.min(b + eps, a - 1e-4), p: offP },
      { at: Math.max(b + eps + 1e-4, a - eps), p: onP },
      { at: a, p: onP },
      { at: 1, p: onP },
    ];
  }
  return { type: 'keys', period, unit: 'f', mode: 'loop', phase: n(phase), keys: ks };
}

const doorOpen = (w, id) => {
  const a = w.v7 && w.v7.at(id);
  return !!a && a.p[1] < -1;
};

const R = (shade, extra = {}) => ({ shade, night: shade, dapple: 3, sun: 30, wall: 50, ...extra });

// Optional prop placement via AssetLib (art names from lumen-v7.glb & existing pack), with cheap fallback
function placeArt(K, w, name, x, y, z, o = {}) {
  if (K.lib && K.lib.has(name)) {
    if (o.clone) return K.placeClone(name, x, y, z, o);
    K.artInst(name, { x, y, z, yaw: o.yaw || 0, s: o.s ?? 1, sx: o.sx, sy: o.sy, sz: o.sz }, { cast: o.cast !== false });
    return true;
  }
  if (o.fallback) o.fallback(K, w, x, y, z, o);
  return false;
}

function makeLevel(spec) {
  const rows = spec.rows.slice();
  const NX = rows[0].length;
  const NZ = rows.length;
  const zc = (NZ - 1) / 2;
  const [OX, OZ] = spec.origin;
  const day = spec.day;
  const night = spec.night;
  const lx = cz => (cz - zc) * CELL;
  const lz = cx => cx * CELL;
  const at = (cx, cz) => (cz >= 0 && cz < NZ && cx >= 0 && cx < NX) ? rows[cz][cx] : '#';
  const walk = c => c !== '#';
  const pit = c => (spec.pitChars || '').includes(c);
  const gates = spec.gates || {};
  const acts = spec.acts || {};

  // Local box / rect [x0, z0, x1, z1] in engine metres (local x = harness row, local z = harness col)
  const rectBox = ([x0, z0, x1, z1]) => ({
    x: (lx(z0) + lx(z1)) / 2,
    z: (lz(x0) + lz(x1)) / 2,
    w: (z1 - z0 + 1) * CELL,
    d: (x1 - x0 + 1) * CELL,
  });
  const localRect = ([x0, z0, x1, z1]) => [
    lx(z0) - CELL / 2,
    lz(x0) - CELL / 2,
    lx(z1) + CELL / 2,
    lz(x1) + CELL / 2,
  ];

  // Art decision (b): where a lamp ring (4.5 m around the post, 1.4 m east of its cell centre) overlaps a W band, lamp wins
  const lampPos = [];
  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      if ('SL'.includes(at(cx, cz))) lampPos.push([lx(cz) + 1.4, lz(cx)]);
    }
  }
  const inLampRing = (cx, cz) => lampPos.some(([x, z]) =>
    Math.hypot(Math.max(0, Math.abs(x - lx(cz)) - CELL / 2), Math.max(0, Math.abs(z - lz(cx)) - CELL / 2)) < 4.5
  );
  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      if (at(cx, cz) === 'W' && inLampRing(cx, cz)) {
        rows[cz] = rows[cz].slice(0, cx) + '.' + rows[cz].slice(cx + 1);
      }
    }
  }

  // Merge static umbral wall W cells into axis-aligned static 'wall' zones (walkable, 50/s drain, 0.5x drag, eclipse swell)
  const zones = [];
  let wZoneIdx = 0;
  for (let cz = 0; cz < NZ; cz++) {
    let x0 = -1;
    for (let cx = 0; cx <= NX; cx++) {
      const isW = at(cx, cz) === 'W';
      if (isW && x0 < 0) x0 = cx;
      if (!isW && x0 >= 0) {
        const b = rectBox([x0, cz, cx - 1, cz]);
        zones.push({
          id: `wZone_${wZoneIdx++}`,
          kind: 'wall',
          mech: 'static',
          shape: { type: 'box', x: b.x, z: b.z, w: b.w, d: b.d },
        });
        x0 = -1;
      }
    }
  }

  // Roofed shade cells ('zone' mode uses exact-volume static 'shade' zones; 'slab' mode builds real roof + walls)
  const roofChars = spec.roofChars ?? 'r^';
  if (spec.roofMode !== 'slab') {
    let rZoneIdx = 0;
    for (let cz = 0; cz < NZ; cz++) {
      let x0 = -1;
      for (let cx = 0; cx <= NX; cx++) {
        const ok = roofChars.includes(at(cx, cz));
        if (ok && x0 < 0) x0 = cx;
        if (!ok && x0 >= 0) {
          const b = rectBox([x0, cz, cx - 1, cz]);
          zones.push({
            id: `roofZone_${rZoneIdx++}`,
            kind: 'shade',
            mech: 'static',
            visual: false,
            shape: { type: 'box', x: b.x, z: b.z, w: b.w, d: b.d },
          });
          x0 = -1;
        }
      }
    }
  }

  const movers = [];
  const braziers = [];
  const moonpetals = [];

  const H = {
    day, night, lx, lz, rectBox, localRect, CELL, OFF,
    windows: (wins, onP, offP) => cycleKeys(day, night, wins, onP, offP),
    pulse: pulseKeys,
    zone(z) { zones.push(z); },
    mover(m) { movers.push(m); },
    brazier(b) { braziers.push(b); },
    moonpetal(mp) { moonpetals.push(mp); },
    // Timed day-window wall or shade zone over a harness cell rect
    windowZone(id, rect, windows, o = {}) {
      const b = rectBox(rect);
      zones.push({
        id,
        kind: o.kind || 'wall',
        audioKind: o.audioKind,
        mech: 'static',
        windows,
        shape: { type: 'box', x: b.x, z: b.z, w: b.w, d: b.d },
        telegraph: o.telegraph !== undefined ? o.telegraph : false,
      });
    },
    // Moving door wall (drops underground when open)
    door(id, cell, wins, trig, o = {}) {
      const b = rectBox(cell);
      const on = [b.x, OFF, b.z];
      const off = [b.x, 0, b.z];
      const m = cycleKeys(day, night, wins, on, off);
      if (trig) m.trigger = trig;
      movers.push({
        id,
        audioKind: o.audioKind,
        motion: m,
        target: { kind: 'wall', size: [CELL, 3.6, o.thick ?? 1.0], color: o.color ?? 0x6a5a7a },
      });
    },
  };
  if (spec.mech) spec.mech(H);

  // Collect lamp cells, start, goal, and braziers from acts
  const lampCells = [];
  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      if ('SL'.includes(at(cx, cz))) lampCells.push([cx, cz, at(cx, cz)]);
    }
  }
  const startCell = lampCells.find(c => c[2] === 'S');
  let goalCell = null;
  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      if (at(cx, cz) === 'G') goalCell = [cx, cz];
      const a = acts[at(cx, cz)];
      if (a && a.brazier) {
        braziers.push({
          id: a.id || `brazier_${a.sw}`,
          x: lx(cz),
          z: lz(cx),
          sw: a.sw,
          name: a.name || a.label || `Sun Brazier ${a.sw}`,
          say: a.say,
        });
      }
    }
  }

  // Convert room specs from harness cell rects [x0, z0, x1, z1] to local metre rects
  const rooms = (spec.rooms || []).map(rm => ({
    ...rm,
    rect: rm.cellRect ? localRect(rm.cellRect) : rm.rect,
  }));

  const def = {
    id: spec.id,
    name: spec.name,
    sub: spec.sub || '',
    goalName: spec.goalName,
    intro: spec.intro,
    outro: spec.outro,
    origin: [OX, OZ],
    day,
    night,
    startF: spec.startF,
    floorY: -12,
    killY: -6,
    rules: spec.rules,
    drainMul: spec.drainMul,
    theme: spec.theme || { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.55, fogNear: 70, fogFar: 260, hemi: 1.0, sun: 1.1 },
    startLamp: {
      x: lx(startCell[1]) + 1.4,
      z: lz(startCell[0]),
      y: 0,
      kind: 'shrine',
      name: spec.lampNames[0],
      face: 0,
      offset: [-1.4, 0],
    },
    walls: spec.extraWalls || undefined,
    movers,
    zones,
    eclipse: spec.eclipse,
    braziers: braziers.length ? braziers : undefined,
    moonpetals: moonpetals.length ? moonpetals : undefined,
    rooms: rooms.length ? rooms : undefined,
    rimeLantern: !!spec.rimeLantern,
    suns: withLaterDrainLook(spec.suns),
    marks: spec.marks,
    swInit: () => (spec.swInit || []).slice(),
    build(K, w) {
      const { THREE } = K;
      w.bounds = [OX - (NZ / 2 + 2) * CELL, OX + (NZ / 2 + 2) * CELL, OZ - 2 * CELL, OZ + (NX + 2) * CELL];
      w.floorSurface = spec.floorSurface || 'stone';
      const floorMat = new THREE.MeshStandardMaterial({
        color: spec.floorColor ?? 0xb8c89a,
        roughness: 0.95,
        map: K.dreamTex(spec.floorTex || 'stone', 8),
        normalMap: K.dreamNormal(spec.floorTex || 'stone', 8, 3),
      });
      if (K.v7EvilTint) K.v7EvilTint.patch(floorMat);
      const roofMat = new THREE.MeshStandardMaterial({ color: spec.roofColor ?? 0x4a4038, roughness: 0.9 });
      const solidFloor = c => walk(c) && !pit(c);

      // Merged floor runs along +z per row (keeps draw calls very low)
      const floorGeos = [];
      for (let cz = 0; cz < NZ; cz++) {
        let x0 = -1;
        for (let cx = 0; cx <= NX; cx++) {
          const ok = solidFloor(at(cx, cz));
          if (ok && x0 < 0) x0 = cx;
          if (!ok && x0 >= 0) {
            const zm = OZ + (lz(x0) + lz(cx - 1)) / 2;
            const len = (cx - x0) * CELL;
            K.colBox(OX + lx(cz), -2, zm, CELL, 2, len, 0, { occlude: false, surface: w.floorSurface });
            const g = K.boxGeo(CELL, 2, len, 4);
            g.translate(OX + lx(cz), -1, zm);
            floorGeos.push(g);
            x0 = -1;
          }
        }
      }
      if (floorGeos.length) {
        const fm = new THREE.Mesh(K.mergeGeos(floorGeos), floorMat);
        fm.receiveShadow = true;
        w.group.add(fm);
      }

      // Low non-occluding boundary colliders on '#' cells directly bordering walkable non-pit floor
      // (keeps Foto on the path during live play and real-physics replay without casting unintended shadows)
      for (let cz = 0; cz < NZ; cz++) {
        let x0 = -1;
        for (let cx = 0; cx <= NX; cx++) {
          const isEdgeRock = cx < NX && at(cx, cz) === '#' && (
            solidFloor(at(cx - 1, cz)) || solidFloor(at(cx + 1, cz)) ||
            solidFloor(at(cx, cz - 1)) || solidFloor(at(cx, cz + 1))
          );
          if (isEdgeRock && x0 < 0) x0 = cx;
          if (!isEdgeRock && x0 >= 0) {
            const zm = OZ + (lz(x0) + lz(cx - 1)) / 2;
            const len = (cx - x0) * CELL;
            K.colBox(OX + lx(cz), 0, zm, CELL, 2.6, len, 0, { occlude: false, noCam: true });
            x0 = -1;
          }
        }
      }

      // Roofed cells
      const roofGeos = [];
      for (let cz = 0; cz < NZ; cz++) {
        let x0 = -1;
        for (let cx = 0; cx <= NX; cx++) {
          const ok = roofChars.includes(at(cx, cz));
          if (ok && x0 < 0) x0 = cx;
          if (!ok && x0 >= 0) {
            const zm = OZ + (lz(x0) + lz(cx - 1)) / 2;
            const len = (cx - x0) * CELL;
            if (spec.roofMode === 'slab') {
              K.colBox(OX + lx(cz), 3.4, zm, CELL + 2, 0.6, len, 0, { occlude: true });
              const rg = K.boxGeo(CELL + 2, 0.6, len, 4);
              rg.translate(OX + lx(cz), 3.7, zm);
              roofGeos.push(rg);
              for (const sd of (spec.tunnelOpenWest ? [1] : [-1, 1])) {
                if (at(x0, cz + sd) === '#') {
                  const wx = OX + lx(cz) + sd * (CELL / 2 + 0.4);
                  K.colBox(wx, 0, zm, 0.8, 3.4, len, 0, { occlude: true });
                  const wg = K.boxGeo(0.8, 3.4, len, 4);
                  wg.translate(wx, 1.7, zm);
                  roofGeos.push(wg);
                }
              }
            } else {
              const rg = K.boxGeo(CELL + 1, 0.4, len, 4);
              rg.translate(OX + lx(cz), 3.6, zm);
              roofGeos.push(rg);
            }
            x0 = -1;
          }
        }
      }
      if (roofGeos.length) {
        const rm = new THREE.Mesh(K.mergeGeos(roofGeos), roofMat);
        rm.castShadow = spec.roofMode === 'slab';
        rm.receiveShadow = true;
        w.group.add(rm);
      }

      // Dapple alcoves (enclosing 45% transmittance occluder)
      for (let cx = 0; cx < NX; cx++) {
        for (let cz = 0; cz < NZ; cz++) {
          if (at(cx, cz) === 'd' || (spec.dappleChars || '').includes(at(cx, cz))) {
            K.colBox(OX + lx(cz), 0, OZ + lz(cx), CELL, ZONE_H, CELL, 0, { collide: false, t: 0.45 });
          }
        }
      }

      // Room lamps (L); start lamp (S) is built by attachV7 via def.startLamp
      lampCells.filter(c => c[2] === 'L').forEach((c, i) => {
        K.lamp(OX + lx(c[1]) + 1.4, 0, OZ + lz(c[0]), 'post', spec.lampNames[i + 1] || `Lamp ${i + 1}`);
      });

      if (spec.extraBuild) spec.extraBuild(K, w, { OX, OZ, lx, lz, floorMat, roofMat, CELL, placeArt });

      // Goal bloom (or Rime Lantern on L8)
      const gx = OX + lx(goalCell[1]), gz = OZ + lz(goalCell[0]);
      const g = new THREE.Group();
      g.position.set(gx, 0, gz);
      w.group.add(g);
      const pm = new THREE.MeshStandardMaterial({
        color: spec.rimeLantern ? 0xc8f0ff : 0xfff2c0,
        emissive: spec.rimeLantern ? 0x80d8ff : 0xffc860,
        emissiveIntensity: 1.6,
      });
      const bloom = new THREE.Group();
      bloom.position.y = 1.8;
      g.add(bloom);
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), pm);
        p.scale.set(0.5, 0.16, 1.1);
        const a = (i / 6) * Math.PI * 2;
        p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55);
        p.rotation.y = a;
        bloom.add(p);
      }
      w.bloom = bloom;
      w.goal = { x: gx, y: 0, z: gz, r: 3.0 };
      if (spec.rimeLantern) {
        const rl = placeArt(K, w, 'Rime_Lantern', gx, 0, gz, { s: 1.0, clone: true });
        if (rl) {
          const crys = rl.getObjectByName('Rime_Lantern_Crystal');
          w._rimeCrystal = crys || null;
          if (crys && K.v7fx) K.v7fx.glow(crys, 0.15);
          bloom.visible = false;
        }
      }

      // Live interactables for non-brazier act cells (braziers are created via def.braziers)
      w.inter = w.inter || [];
      w._bells = [];
      for (let cx = 0; cx < NX; cx++) {
        for (let cz = 0; cz < NZ; cz++) {
          const a = acts[at(cx, cz)];
          if (!a || a.brazier) continue;
          const ix = OX + lx(cz), iz = OZ + lz(cx);
          let bellNode = null;
          if (a.prop === 'Bell_Root') {
            const bm = placeArt(K, w, a.prop, ix, 0, iz, { s: 1.0, clone: true });
            bellNode = bm ? bm.getObjectByName('Bell_Root_Bell') : null;
          } else if (a.prop) {
            placeArt(K, w, a.prop, ix, 0, iz, { s: 1.0 });
          }
          const bellRec = bellNode ? { node: bellNode, t: -1 } : null;
          if (bellRec) w._bells.push(bellRec);
          w.inter.push({
            pos: new K.V3(ix, 0, iz),
            r: 2.4,
            sfx: a.sfx || 'lever',
            label: () => a.label,
            use: () => {
              w.sw[a.sw] = a.kind === 'toggle' ? 1 - w.sw[a.sw] : (a.v ?? 1);
              if (bellRec) bellRec.t = 0;
            },
            say: () => a.say || '',
          });
        }
      }

      // Nav graph: 1 node per walkable cell; real one-way 'set' acts (Gap 4)
      const nodes = [];
      const edges = [];
      const id = {};
      for (let cx = 0; cx < NX; cx++) {
        for (let cz = 0; cz < NZ; cz++) {
          if (!walk(at(cx, cz))) continue;
          const nm = `${cx},${cz}`;
          id[nm] = nodes.length;
          const n = { name: nm, p: [OX + lx(cz), 0, OZ + lz(cx)] };
          const a = acts[at(cx, cz)];
          if (a) {
            n.act = { sw: a.sw, kind: a.kind || 'set', v: a.v ?? 1, label: a.label };
          }
          const ch = at(cx, cz);
          if (pit(ch) && gates[ch]) {
            const gt = gates[ch];
            n.waitGate = (w2, sw) => gt.open(w2, sw, K);
          }
          nodes.push(n);
        }
      }
      const E = (a, b) => {
        const ca = at(...a), cb = at(...b);
        const gs = [gates[ca], gates[cb]].filter(Boolean);
        const e = { a: id[`${a[0]},${a[1]}`], b: id[`${b[0]},${b[1]}`], kind: 'walk' };
        if (gs.length) {
          e.gate = (w2, sw) => gs.every(gt => gt.open(w2, sw, K));
          e.gateAll = true;
          e.gateName = gs.map(g2 => g2.name).join(' + ');
        }
        edges.push(e);
      };
      for (let cx = 0; cx < NX; cx++) {
        for (let cz = 0; cz < NZ; cz++) {
          if (!walk(at(cx, cz))) continue;
          if (walk(at(cx + 1, cz))) E([cx, cz], [cx + 1, cz]);
          if (walk(at(cx, cz + 1))) E([cx, cz], [cx, cz + 1]);
        }
      }
      w.nav = { nodes, edges, start: id[`${startCell[0]},${startCell[1]}`], goal: id[`${goalCell[0]},${goalCell[1]}`], id };
      w.sw = def.swInit();
    },
    reset(w) { w.sw = def.swInit(); },
    apply() {},
    tick(w, K, dt, t) {
      if (w.bloom) w.bloom.rotation.y += dt * 0.6;
      if (w._rimeCrystal) {
        w._rimeCrystal.rotation.y += dt * 1.1;
        if (K.v7fx && w._rimeLit) K.v7fx.glow(w._rimeCrystal, 1.5);
      }
      if (w._bells) {
        for (const b of w._bells) {
          if (b.t >= 0) {
            b.t += dt;
            b.node.rotation.x = Math.sin(b.t * 9) * Math.exp(-b.t * 1.6) * 0.45;
            if (b.t > 3.5) { b.node.rotation.x = 0; b.t = -1; }
          }
        }
      }
      if (w._orreryRotor && typeof t === 'number') {
        w._orreryRotor.rotation.y = -((t % 30) / 30) * Math.PI * 2;
      }
      if (spec.tick) spec.tick(w, K, dt, t);
    },
  };
  return def;
}

// ================================================================ L1 First Light (grounded dawn-meadow tutorial + 3-act Counter-Sun)
function buildL1Terrain() {
  const ox = -40, oz = -10, w = 80, d = 280, res = 2;
  const nX = w / res + 1, nZ = d / res + 1;
  const heights = new Float32Array(nX * nZ);
  const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let iz = 0; iz < nZ; iz++) {
    const z = oz + iz * res;
    // Valley floor spine elevation (all ramps <= 20 deg; Bloom Knoll is a smooth 7-deg rise, not a cliff)
    const floor = 1.0
      + 1.0 * ss(74, 84, z)
      + 1.0 * ss(166, 176, z)
      + 0.5 * ss(200, 208, z)
      + 1.0 * ss(242, 250, z);
    for (let ix = 0; ix < nX; ix++) {
      const x = ox + ix * res;
      let y = floor;
      // Meadow Brook bed z=36..38. Banks eased over 3 m (0.8/3 ≈ 14.9°) so jump landings are walkable under the 20° clamp.
      if (z >= 36 && z <= 38 && Math.abs(x) <= 10) y = 0.2;
      if (z >= 33 && z < 36 && Math.abs(x) <= 10) y = 0.2 + 0.8 * (36 - z) / 3;
      if (z > 38 && z <= 41 && Math.abs(x) <= 10) y = 0.2 + 0.8 * (z - 38) / 3;
      // West walk-out (slightly longer, still ~14°)
      if (z >= 32 && z < 36 && x >= -8 && x <= -5) y = 0.2 + 0.8 * (36 - z) / 4;
      if (z > 38 && z <= 42 && x >= -8 && x <= -5) y = 0.2 + 0.8 * (z - 38) / 4;
      // Sluice Ditch: bed 189..191, both banks over 3 m
      if (z >= 189 && z <= 191 && x >= -12 && x <= -5) y = 2.2;
      if (z >= 186 && z < 189 && x >= -12 && x <= -5) y = 2.2 + 0.8 * (189 - z) / 3;
      if (z > 191 && z <= 194 && x >= -12 && x <= -5) y = 2.2 + 0.8 * (z - 191) / 3;
      // Bloom Knoll east walk-up (floor already ramps)
      if (z >= 242 && z < 246 && x >= 5 && x <= 8) y = Math.max(y, 3.5 + 0.8 * (z - 242) / 4);
      // East lip of the ditch bed (x=-5 -> -2) eased over 3 m so the bed edge is <= 20 deg (LD patch 2)
      if (z >= 186 && z <= 194 && x > -5 && x <= -2) {
        const bedY = z < 189 ? 2.2 + 0.8 * (189 - z) / 3 : z > 191 ? 2.2 + 0.8 * (z - 191) / 3 : 2.2;
        y = bedY + (floor - bedY) * (x + 5) / 3;
      }
      // Walkable corridor half-width (narrows smoothly at Spine Hollow 86..136 and Inked Crossing 158..174, LD patch 2)
      let hw = (z >= 86 && z <= 136) ? 8.5 : (z < 86 ? 12 : 14);
      if (z >= 150 && z <= 182) {
        const pinch = ss(150, 158, z) * (1 - ss(174, 182, z));
        hw = 14 - 5.5 * pinch;
      }
      // West Escarpment (high in Act 1-2 to block 20-deg Counter-Sun; notched in Act 3 burn windows)
      if (x < -hw) {
        const dx = -hw - x;
        const notch = (z >= 215 && z <= 225) || (z >= 233 && z <= 245);
        const maxRise = notch ? 0.5 : (z <= 198 ? 11.0 : 6.0);
        y += maxRise * ss(0, 14, dx);
      }
      // East Flank (low in Act 1 so dawn sun floods spawn; gentle rise in Act 2-3)
      if (x > hw) {
        const dx = x - hw;
        const maxRise = z < 66 ? 1.5 : 6.5;
        y += maxRise * ss(0, 16, dx);
      }
      heights[iz * nX + ix] = +y.toFixed(3);
    }
  }
  return {
    origin: [ox, oz],
    size: [w, d],
    res,
    heights,
    surface: 'grass',
    maxSlopeDeg: 20,
    stepHeight: 0.5,
    triangulation: 'v00-v11',
    mesh: false, // rendered by Art's 5-surface WebP splat terrain in first-light.world.js
    surfaces: [
      { rect: [-2.2, 7, 2.2, 13], surface: 'stone' },
      { rect: [-4, 246, 4, 260], surface: 'stone' },
      { rect: [-10, 35.5, 10, 38.5], surface: 'stone' },
      { rect: [-12, 188.5, -5, 191.5], surface: 'stone' },
    ],
  };
}

// L1 Western Gaze (LD ORBIT-L1.md, design/levels de6e298): the counter-sun's pendulum, 20 deg above the western
// horizon, azimuth 180 +/- 34 on a 20 s ping-pong; intensity 0 for the first quarter of each leg. Unchanged from v7.1.
const L1_EVIL_MOTION = (() => {
  const el = 20 * Math.PI / 180, A = 34 * Math.PI / 180, uo = 0.25;
  const dir = a => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
  return {
    type: 'keys', period: 20, unit: 'f', mode: 'pingpong',
    keys: [
      { at: 0, p: dir(-A), i: 0 },
      { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 },
      { at: uo, p: dir(-A + 2 * A * uo), i: 1 },
      { at: 1, p: dir(A), i: 1 },
    ],
  };
})();

const L1_WALKABLE_POLY = [[-12, 0], [12, 0], [12, 34], [10, 34], [10, 56], [12, 56], [12, 86], [8, 86], [8, 138], [14, 138], [14, 154], [8, 158], [8, 174], [14, 178], [14, 246], [10, 246], [10, 264], [-10, 264], [-10, 246], [-14, 246], [-14, 178], [-8, 174], [-8, 158], [-14, 154], [-14, 138], [-8, 138], [-8, 86], [-12, 86], [-12, 56], [-10, 56], [-10, 34], [-12, 34]
];

const L1_FIRST_LIGHT = {
  id: 'v7-first-light',
  name: 'First Light',
  sub: 'Dawn meadow valley — tutorial & two-sun basin',
  goalName: 'First Bloom',
  intro: "Follow the morning sun north and kindle the First Bloom.",
  outro: 'Foto kindled the First Bloom — yet the red-violet sun still hangs on the western ridge.',
  origin: [21000, 0],
  day: 160,
  night: 40,
  startF: 0.08,
  floorY: -12,
  killY: -10,
  drainMul: 1.5,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40 },
  theme: { ...L1_THEME },
  swInit: () => [0, 0],
  terrain: buildL1Terrain(),
  bounds: { walkable: L1_WALKABLE_POLY, lips: 0.5 },
  startLamp: { x: 0, z: 10, kind: 'shrine', name: 'Dawn Shrine', face: 0, offset: [1.4, 0.4] },  // v7.1.1: east of the shrine (LD de6e298); off the default camera axis
  colBoxes: [
    // v7.1.2: lip (not standable) + water kill/respawn in the bed so hop-spam cannot cross.
    // sluiceWater extends west to close x=-12.5; sluiceEastClose is a tall lip on the dry
    // plateau so (0,184)->(-3,191) cannot walk around the ditch to the bell.
    { id: 'brookWater',      x:  0,    y: 0.2, z: 37,  w: 20.0, h: 1.15, d: 2.2, yaw: 0, occlude: false, noCam: true, lip: true, water: true, bankY: 1.0, surface: 'stone' },
    { id: 'sluiceWater',     x: -8.5,  y: 2.2, z: 190, w: 10.0, h: 1.15, d: 2.2, yaw: 0, occlude: false, noCam: true, lip: true, water: true, bankY: 3.0, surface: 'stone' },
    { id: 'sluiceEastClose', x:  5.0,  y: 3.0, z: 190, w: 18.0, h: 3.0,  d: 2.2, yaw: 0, occlude: false, noCam: true, lip: true },
  ],
  walls: [
    {"id": "cairnEave", "height": 2.4, "thick": 1.6, "color": 9143156, "segments": [[6, 68, 6, 74]]},
    {"id": "spineWall", "height": 4, "thick": 1.6, "color": 8024680, "segments": [[3.6, 88, 3.6, 130]]},
    {"id": "eastRidgeWall", "height": 8.5, "thick": 1.6, "color": 7104095, "segments": [[7.5, 212, 7.5, 244]]},
    {"id": "leeMonolith", "height": 5.5, "thick": 1.6, "color": 6446426, "segments": [[-6.5, 226, -6.5, 232]]},
    {"id": "westEscarpment", "height": 12, "thick": 4, "color": 6056018, "segments": [[-20, 0, -20, 196]], "y": 1.0},
    {"id": "spineStepA", "height": 0.2, "thick": 1.0, "occlude": false, "color": 10130052, "segments": [[-8.4, 88.5, 8.4, 88.5]]},
    {"id": "spineStepB", "height": 0.4, "thick": 1.0, "occlude": false, "color": 10130052, "segments": [[-8.4, 89.5, 8.4, 89.5]]},
    {"id": "spineStepC", "height": 0.2, "thick": 1.0, "occlude": false, "color": 10130052, "segments": [[-8.4, 90.5, 8.4, 90.5]]},
    {"id": "jumpLogs", "height": 0.8, "thick": 1.2, "occlude": false, "color": 7163703, "segments": [[-10.6, 47, 10.6, 47], [-2.5, 167, 2.5, 167]]},
    {"id": "fences", "height": 2.4, "thick": 0.7, "occlude": false, "color": 8086347, "segments": [[-13, 62, -2.1, 62], [2.1, 62, 13, 62], [-14, 198, -2.2, 198], [2.2, 198, 14, 198]]},
  ],
  zones: [
    {"id": "umbralIntro", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": -2.5, "z": 144, "w": 7, "d": 2.4}},
    {"id": "hedgeS", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": -7.5, "z": 167, "w": 9.0, "d": 12.0}},
    {"id": "hedgeN", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": 7.5, "z": 167, "w": 9.0, "d": 12.0}},
    {"id": "driftHedgeW", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": -3.5, "z": 191, "w": 3.2, "d": 11.0}},
    {"id": "driftCloudFront", "kind": "wall", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "mech": {"type": "cloud", "axis": "z", "from": 208, "dir": -1, "speed": 2.0, "len": 26, "period": 26, "phase": 10, "count": 1}, "shape": {"type": "band", "axis": "z"}, "rect": [-14.5, 179.5, 14.5, 206.5]},
    {"id": "act3UmbralS", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": -5.5, "z": 220, "w": 17.0, "d": 2.4}},
    {"id": "act3UmbralN", "kind": "wall", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": 5.5, "z": 238, "w": 17.0, "d": 2.4}},
    {"id": "act3RidgeShade", "kind": "shade", "mech": "static", "windows": [[0, 0.52], [0.62, 0.84]], "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": 0, "z": 230.5, "w": 30.0, "d": 38.0}},
    {"id": "act3LateGate", "kind": "wall", "mech": "static", "windows": [[0.86, 0.925]], "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": 0, "z": 230.5, "w": 30.0, "d": 38.0}},
    {"id": "act3WestShade", "kind": "shade", "mech": "static", "telegraph": {"lead": 2.75}, "shape": {"type": "box", "x": -8.0, "z": 230.5, "w": 6.0, "d": 38.0}},
  ],
  movers: [
    {"id": "pastureGate", "motion": {"type": "keys", "period": 1, "unit": "f", "mode": "clamp", "trigger": {"sw": 0, "on": 1, "rest": 0}, "keys": [{"at": 0, "p": [0, 1, 62]}, {"at": 1, "p": [0, -6, 62]}]}, "target": {"kind": "wall", "size": [4.2, 2.2, 0.6], "occlude": false, "color": 9268818}},
    {"id": "sluiceGate", "motion": {"type": "keys", "period": 1, "unit": "f", "mode": "clamp", "trigger": {"sw": 1, "on": 1, "rest": 0}, "keys": [{"at": 0, "p": [0, 3, 198]}, {"at": 1, "p": [0, -6, 198]}]}, "target": {"kind": "wall", "size": [4.4, 2.8, 0.8], "occlude": false, "color": 7297652}},
    {"id": "hedgeVeil", "telegraph": {"lead": 2.75}, "motion": {"type": "keys", "period": "cycle", "unit": "f", "mode": "loop", "keys": [{"at": 0, "p": [0, 2.5, 167]}, {"at": 0.246, "p": [0, 2.5, 167]}, {"at": 0.248, "p": [0, -10, 167]}, {"at": 0.68, "p": [0, -10, 167]}, {"at": 0.682, "p": [0, 2.5, 167]}, {"at": 1, "p": [0, 2.5, 167]}]}, "target": {"kind": "drainZone", "size": [6.4, 1.4, 12.0], "rate": 50, "drag": 0.5}},
    {"id": "driftSunPatch", "motion": {"type": "static", "p": [-2.0, 3.06, 184]}, "target": {"kind": "light", "r": 2.2, "safe": true, "value": 0.85, "color": 16770716, "pointLight": true, "intensity": 4}},
    {"id": "leeSunPatch", "motion": {"type": "static", "p": [0.0, 3.56, 229]}, "target": {"kind": "light", "r": 2.4, "safe": true, "value": 0.85, "color": 16770716, "pointLight": true, "intensity": 4}},
    {"id": "meadowCloudIntro", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "motion": {"type": "path", "points": [[-12, 10.5, 154], [12, 10.5, 154]], "period": 20, "phase": 0, "mode": "pingpong"}, "target": {"kind": "cloud", "r": 6, "sy": 0.35, "t": 0.08, "puffs": 5}},
    {"id": "hedgeCloud", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "motion": {"type": "path", "points": [[12, 10.5, 167], [-12, 10.5, 167]], "period": 22, "phase": 0, "mode": "pingpong"}, "target": {"kind": "cloud", "r": 6.5, "sy": 0.35, "t": 0.08, "puffs": 5}},
    {"id": "driftCloud1", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "motion": {"type": "path", "points": [[-7.5, 11.0, 221], [-7.5, 11.0, 169]], "period": 26, "phase": 0.385, "mode": "loop"}, "target": {"kind": "cloud", "r": 6.5, "sy": 0.35, "t": 0.08, "puffs": 5}},
    {"id": "driftCloud2", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "motion": {"type": "path", "points": [[3.5, 11.0, 221], [3.5, 11.0, 169]], "period": 26, "phase": 0.385, "mode": "loop"}, "target": {"kind": "cloud", "r": 6.5, "sy": 0.35, "t": 0.08, "puffs": 5}},
    {"id": "act3Cloud", "audioKind": "cloud", "telegraph": {"lead": 2.75}, "motion": {"type": "path", "points": [[12, 11.5, 237], [-12, 11.5, 237]], "period": 20, "phase": 0.25, "mode": "pingpong"}, "target": {"kind": "cloud", "r": 6.5, "sy": 0.35, "t": 0.08, "puffs": 5}},
  ],
  // Art hook points (game/art-hooks.js, docs/ORBITS.md), pre-wired to the node names in LD ORBIT-L1.md's model list.
  // Until Art ships them in a loaded pack, every name falls back to today's visual. Skins only: colliders/occluders unchanged.
  art: {
    models: { pastureGate: 'Gate_Pasture', sluiceGate: 'Gate_Sluice', cloud: 'Cloud_Puff' },
    walls: { fences: { node: 'Fence_Meadow', section: 2.1 }, jumpLogs: { node: 'Log_Oak' } },
    zones: { hedgeS: { node: 'Hedge_Row', section: 4.2 }, hedgeN: { node: 'Hedge_Row', section: 4.2 }, driftHedgeW: { node: 'Hedge_Row', section: 4.2 } },
    sky: { cloudBank: { node: 'Cloud_Bank', fit: 'none', slots: [[-42, 26, 70], [-50, 30, 170], [38, 28, 130]] } },
    swap: {},
    organicTint: true,   // Art: burn tint drawn as ragged violet darkening, not a flat magenta 2 m grid (playtest v7.1)
  },
  suns: {
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xb828ff,
      intensity: 1,
      effect: 'drain',
      rate: 40,
      threshold: 0.26,
      window: [0.24, 0.96],
      motion: L1_EVIL_MOTION,
      telegraph: { lead: 2.75 },
      sector: [{ pivot: [-38, 229], halfAngle: 20, rect: [-16, 206, 16, 256], from: 180 }],
    },
  },
  marks: [
    {"f": 0.31, "label": "Crossing", "color": "#ffd98a"},
    {"f": 0.47, "label": "East Ridge", "color": "#ffae6e"},
  ],
  rooms: [
    { id: 'act1_meadow', rect: [-16,   0, 16,  84], role: 'default', counterSunMode: 'faint' },
    { id: 'act2_spine',  rect: [-16,  84, 16, 138], role: 'default', counterSunMode: 'smudge', from: 180 },
    { id: 'act2_hedges', rect: [-16, 138, 16, 206], role: 'default', counterSunMode: 'smudge', from: 180 },
    { id: 'act3_basin',  rect: [-16, 206, 16, 266], role: 'combine', counterSunMode: 'full',   from: 180 },
  ],
  events: [
    { id: 'b1_dawn',            once: true, when: { f: 0.08 },                         fx: { birds: 1.0, dread: 0.0, skyHor: 0xffe0c0, counterSunMode: 'faint' } },
    { id: 'b2_first_shade',     once: true, when: { zMin: 68 },                        fx: { lampHint: 'Stile Lamp' } },
    { id: 'b3_quiet_rise',      once: true, when: { or: [{ f: 0.24 }, { zMin: 84 }] }, fx: { birds: 0.0, birdsFade: 1.5, dread: 0.35, dreadFade: 3.0, skyHor: 0xd6b0c4, fog: 0xaab0be, counterSunMode: 'smudge', announce: false } },
    { id: 'b4_creeping_dark',   once: true, when: { zMin: 135 },                       fx: { dread: 0.65, dreadFade: 2.0, skyHor: 0xc298b8 } },
    { id: 'b5_gaze_opens',      once: true, when: { zMin: 206 },                       fx: { dread: 0.90, dreadFade: 1.5, skyHor: 0xb682b0, counterSunMode: 'full' } },
    { id: 'b6_relight_resolve', once: true, when: { goal: 'First Bloom' },             fx: { bloomPulse: true, umbralDim: 0.45, birds: 0.35, dread: 0.20, skyHor: 0xf0cfa8, keepCounterSunHorizon: true, counterSunMode: 'faint', audio: 'onRelightResolve' } },
  ],
  triggers: [
    {"id": "tut_move", "area": {"type": "circle", "x": 0, "z": 16, "r": 7}, "marker": {"x": 0, "z": 18}, "title": "Walk", "desktop": "WASD to walk. Move the mouse to look.", "touch": "Left stick to walk. Drag to look.", "dur": 5},
    {"id": "tut_jump", "area": {"type": "box", "x": 0, "z": 32, "w": 22, "d": 6}, "marker": {"x": 0, "z": 34.5}, "title": "Jump", "desktop": "Space to jump. Clear the brook and the log.", "touch": "Tap Jump. Clear the brook and the log.", "dur": 5},
    {"id": "tut_interact", "area": {"type": "circle", "x": 1.8, "z": 57, "r": 6}, "marker": {"x": 2.4, "z": 59.5}, "title": "Use", "desktop": "Press F at the latch to open the gate.", "touch": "Tap Use at the latch to open the gate.", "dur": 5},
    {"id": "tut_shade_hud", "area": {"type": "box", "x": 0, "z": 71, "w": 24, "d": 7}, "title": "Light", "desktop": "Shade drains your light. Sunlight refills it.", "touch": "Shade drains your light. Sunlight refills it.", "dur": 5},
    {"id": "tut_lamp", "area": {"type": "circle", "x": 0, "z": 82, "r": 5.5}, "marker": {"x": 0, "z": 82, "y": 4.4}, "title": "Lamps", "desktop": "Lamps refill your light and save your place. Hold E to rest.", "touch": "Lamps refill your light and save your place. Hold Rest to wait.", "dur": 5},
    {"id": "tut_rest", "area": {"type": "circle", "x": 0, "z": 135, "r": 5.5}, "marker": {"x": 0, "z": 135, "y": 4.4}, "title": "Rest", "desktop": "The hedge lane is ink until the Crossing mark. Hold E at this lamp until it clears.", "touch": "The hedge lane is ink until the Crossing mark. Hold Rest at this lamp until it clears.", "dur": 6.5},
    {"id": "tut_umbral", "area": {"type": "box", "x": 0, "z": 142, "w": 28, "d": 3}, "title": "Ink", "desktop": "Ink drinks your light and slows you. Go around it.", "touch": "Ink drinks your light and slows you. Go around it.", "dur": 5},
    {"id": "tut_clouds", "area": {"type": "box", "x": 0, "z": 150, "w": 28, "d": 4}, "title": "Clouds", "desktop": "Cloud shadows move. Step out after one passes.", "touch": "Cloud shadows move. Step out after one passes.", "dur": 5},
    {"id": "tut_log2", "area": {"type": "box", "x": 0, "z": 167, "w": 8, "d": 4}, "marker": {"x": 0, "z": 167, "y": 4.2}, "title": "Jump", "desktop": "Space to jump the log.", "touch": "Tap Jump to clear the log.", "dur": 4},
    {"id": "tut_drift", "area": {"type": "circle", "x": 0, "z": 178, "r": 5.5}, "marker": {"x": 0, "z": 178, "y": 5.4}, "title": "Drift", "desktop": "A dark front sweeps the drift. Rest in the lit patch ahead, then follow behind it to ring the bell.", "touch": "A dark front sweeps the drift. Rest in the lit patch ahead, then follow behind it to ring the bell.", "dur": 6.5},
    {"id": "tut_sunpatch", "area": {"type": "circle", "x": -2, "z": 184, "r": 4.5}, "marker": {"x": -2, "z": 184, "y": 5.2}, "title": "Safe Light", "desktop": "Stay in this light until the front passes, then go ring the bell.", "touch": "Stay in this light until the front passes, then go ring the bell.", "dur": 6},
    {"id": "tut_two_suns", "area": {"type": "circle", "x": 0, "z": 210, "r": 5.5}, "marker": {"x": 0, "z": 210, "y": 5.9}, "title": "Ridge", "desktop": "Rest here until the East Ridge mark, then take the lee of the standing stone.", "touch": "Rest here until the East Ridge mark, then take the lee of the standing stone.", "dur": 6},
    {"id": "tut_red_sun", "area": {"type": "box", "x": 0, "z": 216, "w": 28, "d": 4}, "marker": {"x": 0, "z": 229, "y": 5.5}, "title": "Violet Sun", "desktop": "The violet sun drinks the open ground. Shelter behind the stone, then go.", "touch": "The violet sun drinks the open ground. Shelter behind the stone, then go.", "dur": 5.5},
  ],
  build(K, w) {
    const { THREE } = K;
    const [OX, OZ] = L1_FIRST_LIGHT.origin;
    const physTerrain = w.terrain;
    const gAt = (lx, lz) => physTerrain ? physTerrain.groundAt(OX + lx, OZ + lz) : 0;

    // Integrate Art's grounded Dawn Meadow world (5-surface Neon WebP splat terrain, far skirt,
    // skyline, groundcover, kit set-dressing cast:false, stream ribbons, First Bloom beacon, 3-act lighting)
    buildFirstLightWorld(K, w, { OX, OZ }, { quality: K.rawQuality || K.quality, art: L1_FIRST_LIGHT.art });
    // Restore engine physics/solver terrain instance (with resolvePlayer, inBounds, raycastSun, v00->v11 groundAt)
    w.terrain = physTerrain;

    // 5 non-start lamps (Dawn Shrine is created by attachV7 via startLamp; First Bloom is goal shrine)
    const lampDefs = [
      { x: 0, z: 82,  kind: 'post',   name: 'Stile Lamp' },
      { x: 0, z: 135, kind: 'post',   name: 'Spinegate Lamp' },
      { x: 0, z: 178, kind: 'post',   name: 'Hedgewatch Lamp' },
      { x: 0, z: 210, kind: 'post',   name: 'Crestwatch Lamp' },
      { x: 0, z: 254, kind: 'shrine', name: 'First Bloom', goal: true },
    ];
    for (const ld of lampDefs) {
      K.lamp(OX + ld.x, gAt(ld.x, ld.z), OZ + ld.z, ld.kind, ld.name);
    }
    w.goal = { x: OX, y: gAt(0, 254), z: OZ + 254, r: 3.4 };

    // Interactables: Pasture Latch (sw 0) and Sluice Bell (sw 1)
    w.inter = w.inter || [];
    w._bells = [];
    w._gateCues = [];   // seconds until each gate-open cue (sfx 'open' = open.mp3); counted down in wall time, cleared by reset()
    {
      const lx1 = 2.4, lz1 = 59.5, ly1 = gAt(lx1, lz1);
      const post = new THREE.Group();
      post.position.set(OX + lx1, ly1, OZ + lz1);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.15, 8), K.mat.darkwood);
      base.position.y = 0.58;
      post.add(base);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xaa7420, emissiveIntensity: 0.7 }));
      handle.position.set(0, 1.05, 0);
      handle.rotation.z = -0.4;
      post.add(handle);
      w.group.add(post);
      w._pastureHandle = handle;
      w.inter.push({
        pos: new K.V3(OX + lx1, ly1, OZ + lz1),
        r: 2.5,
        sfx: 'lever',
        label: () => w.sw[0] ? 'Pasture Gate (open)' : 'Open Pasture Gate',
        use: () => { const first = !w.sw[0]; w.sw[0] = 1; handle.rotation.z = 0.45; if (first) w._gateCues.push(0.35); },   // the gate's open chime follows the latch click
        say: () => 'The wooden latch clicks; the Pasture Gate opens.',
      });
    }
    {
      const lx2 = -7.5, lz2 = 192, ly2 = gAt(lx2, lz2);
      let bellNode = null;
      const bm = placeArt(K, w, 'Bell_Root', OX + lx2, ly2, OZ + lz2, { s: 1.0, clone: true, cast: false });
      bellNode = bm ? bm.getObjectByName('Bell_Root_Bell') : null;
      if (!bm) {
        const bg = new THREE.Group();
        bg.position.set(OX + lx2, ly2, OZ + lz2);
        const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.6, 8), K.mat.darkwood);
        frame.position.y = 0.8;
        bg.add(frame);
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 10), new THREE.MeshStandardMaterial({ color: 0xe6c870, emissive: 0x705418, roughness: 0.35, metalness: 0.65 }));
        bell.position.y = 1.35;
        bg.add(bell);
        w.group.add(bg);
        bellNode = bell;
      }
      const bellRec = bellNode ? { node: bellNode, t: -1 } : null;
      if (bellRec) w._bells.push(bellRec);
      w.inter.push({
        pos: new K.V3(OX + lx2, ly2, OZ + lz2),
        r: 2.5,
        sfx: 'bell',    // the toll (bell.mp3, synth fallback in sfx.js); was 'lever', which has no toll
        label: () => w.sw[1] ? 'Sluice Bell (rung)' : 'Ring Sluice Bell',
        use: () => { const first = !w.sw[1]; w.sw[1] = 1; if (bellRec) bellRec.t = 0; if (first) w._gateCues.push(1.1); },   // gate chime lands after the strike
        say: () => 'The Sluice Bell rings across the meadow; the gate ahead lowers.',
      });
    }

    // Navigation graph: walkable valley lattice + exact anchor nodes + 5 jump edges + 2 gate edges
    const ter = physTerrain;
    const nodes = [], edges = [], id = {};
    const addNode = (name, lx, lz, extra = {}) => {
      if (id[name] !== undefined) return id[name];
      id[name] = nodes.length;
      nodes.push({ name, p: [OX + lx, gAt(lx, lz), OZ + lz], lx, lz, ...extra });
      return id[name];
    };
    const edgeSet = new Set();
    const addEdge = (aIdx, bIdx, kind = 'walk', extra = {}) => {
      if (aIdx === undefined || bIdx === undefined || aIdx === bIdx) return;
      const k = aIdx < bIdx ? `${aIdx}_${bIdx}` : `${bIdx}_${aIdx}`;
      if (edgeSet.has(k)) return;
      edgeSet.add(k);
      edges.push({ a: aIdx, b: bIdx, kind, ...extra });
    };

    // Static blocker segments (local XZ) that walk edges must not cross directly
    const segBlocker = [
      // Cairn eave, spine wall, east ridge wall, lee monolith
      [6.0, 67.2, 6.0, 74.8, 1.3],
      [3.6, 87.2, 3.6, 130.8, 1.3],
      [7.5, 213.2, 7.5, 232.8, 1.3],
      [-6.5, 225.2, -6.5, 232.8, 1.3],
      // Jump logs (must use jump edge over logs)
      [-8.5, 47.0, 8.5, 47.0, 1.05],
      [-2.8, 167.0, 2.8, 167.0, 1.05],
      // Fences + closed gates (must use explicit gate edge)
      [-14, 62.0, 14, 62.0, 0.9],
      [-15, 198.0, 15, 198.0, 0.9],
      // Meadow brook (z=36..38), Sluice ditch (z=189..191, x=-12..-5), Bloom knoll step (z=246, x=-10..5)
      [-11, 37.0, 11, 37.0, 1.1],
      [-14, 190.0, 14, 190.0, 1.1],
      [-10.5, 246.0, 5.0, 246.0, 0.85],
    ];
    const segDist2 = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    };
    const hitsBlocker = (ax, az, bx, bz) => {
      const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = ax + (bx - ax) * u, z = az + (bz - az) * u;
        for (let bi = 0; bi < segBlocker.length; bi++) {
          const [x1, z1, x2, z2, rad] = segBlocker[bi];
          if (segDist2(x, z, x1, z1, x2, z2) < rad) return true;
        }
      }
      return false;
    };

    // Named key waypoints along the valley (start, lamps, acts, jumps, gates, puzzle waits, goal)
    const startIdx = addNode('start', 0, 11.2);
    const goalIdx = addNode('goal', 0, 254);

    // Explicit jump & gate endpoint nodes + key puzzle & lamp anchors
    const anchors = [
      ['brook_s', 0, 35], ['brook_n', 0, 39],
      ['log1_s', 0, 45], ['log1_n', 0, 49],
      ['latch', 2.4, 59.5, { act: { sw: 0, kind: 'set', v: 1, label: 'Open Pasture Gate' } }],
      ['pgate_s', 0, 60], ['pgate_n', 0, 64],
      ['cairn', 0, 71],
      ['stile_lamp', 0, 82],
      ['spine_w1', -2.5, 96], ['spine_w2', -2.5, 108], ['spine_w3', -2.5, 122],
      ['spinegate_lamp', 0, 135],
      ['umbral_e', 5.0, 144], ['meadow_wait', 0, 150],
      ['p1_wait', 0, 160], ['p1_e', 5.5, 163],
      ['log2_s', 0, 165], ['log2_n', 0, 169],
      ['p1_w', -5.5, 171], ['hedgewatch_lamp', 0, 178],
      ['p2_wait', -2.0, 184],
      ['ditch_s', -7.5, 188],
      ['ditch_n', -7.5, 192, { act: { sw: 1, kind: 'set', v: 1, label: 'Ring Sluice Bell' } }],
      ['sgate_s', 0, 196], ['sgate_n', 0, 200],
      ['crestwatch_lamp', 0, 210],
      ['act3_e1', 4.2, 220], ['lee_sanctuary', 0, 229], ['act3_w1', -4.2, 238],
      ['knoll_s', 0, 245], ['knoll_n', 0, 248],
      // Direct/rush center nodes so solver & naiveCheck can test straight-through umbral cuts
      ['rush_umbral', -2.0, 144], ['rush_hedgeS', -2.0, 163], ['rush_hedgeN', 2.0, 171],
      ['rush_drift', -3.5, 191], ['rush_act3S', -1.5, 220], ['rush_act3N', 2.0, 238],
    ];
    for (const [nm, lx, lz, ex] of anchors) addNode(nm, lx, lz, ex || {});

    // Add 4 m lattice nodes across the walkable valley interior (skipping points inside wall blockers or too close to anchors)
    for (let lz = 8; lz <= 258; lz += 4) {
      for (let lx = -12; lx <= 12; lx += 4) {
        if (!ter.inBounds(OX + lx, OZ + lz, 0.8)) continue;
        if (hitsBlocker(lx, lz, lx, lz)) continue;
        if (nodes.some(nd => Math.hypot(nd.lx - lx, nd.lz - lz) < 2.2)) continue;
        addNode(`g_${lx}_${lz}`, lx, lz);
      }
    }

    // Connect nearby walkable nodes (within 6.4 m) when clear of wall/brook/fence blockers
    for (let i = 0; i < nodes.length; i++) {
      const A = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const B = nodes[j];
        const d = Math.hypot(B.lx - A.lx, B.lz - A.lz);
        if (d > 6.4) continue;
        if (hitsBlocker(A.lx, A.lz, B.lx, B.lz)) continue;
        addEdge(i, j, 'walk');
      }
    }

    // Explicit jump edges (from CODER-L1.md)
    addEdge(id.brook_s, id.brook_n, 'jump');
    addEdge(id.log1_s, id.log1_n, 'jump');
    addEdge(id.log2_s, id.log2_n, 'jump');
    addEdge(id.ditch_s, id.ditch_n, 'jump');
    addEdge(id.knoll_s, id.knoll_n, 'jump');

    // Explicit gated edges (require latch sw[0] and sluice bell sw[1])
    addEdge(id.pgate_s, id.pgate_n, 'walk', { gate: (w2, sw) => !!sw[0], gateAll: true, gateName: 'pastureGate' });
    addEdge(id.sgate_s, id.sgate_n, 'walk', { gate: (w2, sw) => !!sw[1], gateAll: true, gateName: 'sluiceGate' });

    // Key spine & puzzle corridor direct links (kept well within replay steering clarity)
    addEdge(id.stile_lamp, id.spine_w1, 'walk');
    addEdge(id.spine_w1, id.spine_w2, 'walk');
    addEdge(id.spine_w2, id.spine_w3, 'walk');
    addEdge(id.spine_w3, id.spinegate_lamp, 'walk');
    addEdge(id.p1_wait, id.p1_e, 'walk');
    addEdge(id.p1_e, id.log2_s, 'walk');
    addEdge(id.log2_n, id.p1_w, 'walk');
    addEdge(id.p1_w, id.hedgewatch_lamp, 'walk');
    addEdge(id.p2_wait, id.ditch_s, 'walk');
    addEdge(id.ditch_n, id.sgate_s, 'walk');
    addEdge(id.crestwatch_lamp, id.act3_e1, 'walk');
    addEdge(id.act3_e1, id.lee_sanctuary, 'walk');
    addEdge(id.lee_sanctuary, id.act3_w1, 'walk');
    addEdge(id.act3_w1, id.knoll_s, 'walk');
    addEdge(id.knoll_n, id.goal, 'walk');

    w.nav = { nodes, edges, start: startIdx, goal: goalIdx, id };
    w.sw = L1_FIRST_LIGHT.swInit();
  },
  reset(w) {
    w.sw = L1_FIRST_LIGHT.swInit();
    if (w._gateCues) w._gateCues.length = 0;
    if (w._pastureHandle) w._pastureHandle.rotation.z = -0.4;
  },
  apply() {},
  tick(w, K, dt, t, wallDt) {
    if (w._groundedWorld) w._groundedWorld.tick(dt, t);
    // B12: count gate-open cues in wall time so interact hit-stop (simDt = 0.45 dt) does not land them late
    const cueDt = (wallDt != null && wallDt > 0) ? wallDt : dt;
    if (w._gateCues && w._gateCues.length && cueDt > 0) {
      for (let i = w._gateCues.length - 1; i >= 0; i--) {
        w._gateCues[i] -= cueDt;
        if (w._gateCues[i] <= 0) { w._gateCues.splice(i, 1); if (K.sfx) K.sfx('open'); }
      }
    }
    if (w.bloom) w.bloom.rotation.y += dt * 0.6;
    if (w._bells) {
      for (const b of w._bells) {
        if (b.t >= 0) {
          b.t += dt;
          b.node.rotation.x = Math.sin(b.t * 9) * Math.exp(-b.t * 1.6) * 0.45;
          if (b.t > 3.5) { b.node.rotation.x = 0; b.t = -1; }
        }
      }
    }
  },
};

// ================================================================ L2 The Elder Canopy
const L2_ROWS = [
  '########################################################################',
  '###################.##########........####a#############################',
  '###################.##########.######.####d#############################',
  '#S................L.##########L######.L.......====....L................G',
  '###################.##########.#########################################',
  '###################............#########################################',
  '########################################################################',
];

const L2_ELDER_CANOPY = makeLevel({
  id: 'v7-elder-canopy',
  name: 'The Elder Canopy',
  sub: 'Swaying boughs, Elder sun swing, root-bell bridge',
  goalName: 'Heartwood Bloom',
  intro: 'Cross each swaying bough as it swings away. Go up the east span, wait at the Noon Bough Lantern, ring the root-bell, then cross the Heartwood early and in rhythm.',
  outro: 'Foto reached the Heartwood.',
  origin: [22000, 0],
  day: 160,
  night: 40,
  startF: 0.12,
  rules: R(14),
  drainMul: 1.5,
  floorSurface: 'wood',
  floorColor: 0x8e7c64,
  theme: { skyTop: 0x3b6e5c, skyHor: 0xd8e0b8, skyMix: 0.52, fog: 0x9ab89e, fogMix: 0.55, fogNear: 65, fogFar: 240, hemi: 0.95, sun: 1.1 },
  rows: L2_ROWS,
  pitChars: '=',
  roofMode: 'zone',
  lampNames: ['Rootlamp', 'East Bough Lantern', 'Noon Bough Lantern', 'Root-bell Lamp', 'Heartwood Lamp'],
  swInit: [0],
  marks: [
    { f: 0.47, label: 'Noon', color: '#ffd98a' },
    { f: 0.55, label: 'East', color: '#c4a6ff' },
    { f: 0.72, label: 'Heart', color: '#ff8a7a' },
  ],
  rooms: [
    { id: 'r1_rootlamp', cellRect: [1, 1, 18, 5], role: 'default' },
    { id: 'r2_elderwall', cellRect: [19, 1, 38, 5], role: 'default' },
    { id: 'r3_rootbell', cellRect: [39, 1, 53, 5], role: 'default' },
    { id: 'r4_heartwood', cellRect: [54, 1, 71, 5], role: 'combine' },
  ],
  acts: {
    a: { sw: 0, kind: 'set', v: 1, label: 'ring the root-bell', prop: 'Bell_Root', say: 'A deep bell tolls; the Heartwood bridge lowers.' },
  },
  gates: {
    '=': { name: 'Heartwood bridge', open: (w, sw) => !!sw[0] },
  },
  mech: H => {
    const sway = (id, x0, x1, amp, width, period, phaseFrac) => {
      H.zone({
        id,
        kind: 'wall',
        audioKind: 'bough-hiss',
        mech: { type: 'sway', amp: amp * CELL, period, phase: phaseFrac * period },
        shape: { type: 'band', axis: 'x', center: 0, width: width * CELL },
        rect: H.localRect([x0, 3, x1, 3]),
        telegraph: { lead: 2.75, text: 'Swaying bough approaching' },
      });
    };
    sway('boughA', 4, 6, 2.5, 2.5, 12, 0);
    sway('boughB', 8, 10, 2.5, 2.5, 12, 0.21);
    sway('boughC', 12, 14, 2.5, 2.5, 12, 0.42);
    // Elder trunk shadow: west span shaded until noon, east span from f 0.55
    H.windowZone('elderMorning', [31, 1, 37, 1], [[0, 0.47]], { kind: 'wall', audioKind: 'sunswing' });
    H.windowZone('elderAfternoon', [20, 5, 29, 5], [[0.55, 1.0]], { kind: 'wall', audioKind: 'sunswing' });
    sway('boughBell', 44, 45, 2.5, 2, 10, 0.1);
    H.windowZone('heartShadow', [60, 3, 64, 3], [[0.72, 0.97]], { kind: 'wall', audioKind: 'sunswing' });
    sway('boughH1', 57, 58, 2.5, 2, 9, 0);
    sway('boughH2', 67, 68, 2.5, 2, 9, 0.5);
    // Heartwood bridge: platform that lowers when the root-bell rings
    const b = H.rectBox([46, 3, 49, 3]);
    H.mover({
      id: 'heartBridge',
      audioKind: 'bridge',
      motion: {
        type: 'keys', period: 1e9, phase: 0.5, unit: 'f', mode: 'clamp',
        keys: [{ at: 0, p: [b.x, -8, b.z] }, { at: 0.1, p: [b.x, -0.5, b.z] }, { at: 1, p: [b.x, -0.5, b.z] }],
        trigger: { sw: 0, on: 1, rest: 0 },
      },
      target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0x8a6a48, surface: 'wood' },
    });
  },
  extraBuild: (K, w, B) => {
    B.placeArt(K, w, 'Tree_Elder_A', B.OX - 16, 0, B.OZ + 110, { s: 1.4, cast: false });
    B.placeArt(K, w, 'Tree_Elder_B', B.OX + 16, 0, B.OZ + 160, { s: 1.3, cast: false });
    B.placeArt(K, w, 'Tree_Elder_C', B.OX - 16, 0, B.OZ + 250, { s: 1.4, cast: false });
  },
});

// ================================================================ L3 Gloamcap Hollow
const L3_ROWS = [
  '##########################################################################',
  '##########################################################################',
  '##....WW..........########################################################',
  '#S....WW...WW.....L.................LrrmrrmrrmrrmrrmrrmrLrrmrrrmrrrmrrrmrG',
  '##.........WW.....########################################################',
  '##########################################################################',
  '##########################################################################',
];
const PETAL_L3 = [39, 42, 45, 48, 51, 54, 59, 63, 67, 71];
const TIDE1_STONES_L3 = new Set([20, 24, 28, 32]);
const TIDE2_STONES_L3 = new Set([59, 63, 67, 71]);

const L3_GLOAMCAP = makeLevel({
  id: 'v7-gloamcap-hollow',
  name: 'Gloamcap Hollow',
  sub: 'Dusk clouds, dark tide flats, moonpetal sanctuary at night',
  goalName: 'Moonpool Bloom',
  intro: 'Weave around the umbral hedges between clouds. Stand on the tide-stones and cross each flat on the ebb. At dusk the moonpetals open: go petal to petal.',
  outro: 'Foto crossed the Moonpool by moonlight.',
  origin: [23000, 0],
  day: 140,
  night: 60,
  startF: 0.58,
  rules: R(16, { night: 12 }),
  drainMul: 1.5,
  floorSurface: 'moss',
  floorColor: 0x5c6878,
  roofColor: 0x362e42,
  theme: { skyTop: 0x263254, skyHor: 0x8a789c, skyMix: 0.55, fog: 0x4a4868, fogMix: 0.6, fogNear: 55, fogFar: 220, hemi: 0.85, sun: 0.95 },
  rows: L3_ROWS,
  roofMode: 'zone',
  lampNames: ['Threshold Ward', 'Tide Stone Lamp', 'Gloam Ward', 'Moonpool Lamp'],
  marks: [
    { f: 0.93, label: 'Petals', color: '#9fd8ff' },
  ],
  rooms: [
    { id: 'r1_threshold', cellRect: [1, 1, 18, 5], role: 'default' },
    { id: 'r2_tideflats', cellRect: [19, 1, 36, 5], role: 'default' },
    { id: 'r3_gloam', cellRect: [37, 1, 56, 5], role: 'default' },
    { id: 'r4_moonpool', cellRect: [57, 1, 73, 5], role: 'combine' },
  ],
  mech: H => {
    for (const [i, ph] of [[0, 0], [1, 0.45]]) {
      H.mover({
        id: `thrCloud${i}`,
        audioKind: 'train',
        motion: { type: 'path', points: [[0, 9, -20], [0, 9, 90]], period: 45, phase: ph, mode: 'loop' },
        target: { kind: 'cloud', r: 6, sy: 0.35, t: 0.08, puffs: 5 },
      });
    }
    // Real exact-volume tide zones (50/s wall when tide > ground elev; stones stay dry above tide)
    H.zone({
      id: 'tideFlats',
      kind: 'wall',
      audioKind: 'tide-swell',
      mech: { type: 'tide', base: 0.8, amp: 1.2, period: 20, phase: 0, nightRise: 0.8 },
      shape: {
        type: 'height',
        elev: (lx, lz) => {
          const cx = Math.round(lz / CELL);
          return TIDE1_STONES_L3.has(cx) ? 2.8 : 1.0;
        },
      },
      rect: H.localRect([19, 3, 35, 3]),
      telegraph: { lead: 3.0, text: 'Dark tide rising' },
    });
    H.zone({
      id: 'tideMoonpool',
      kind: 'wall',
      audioKind: 'tide-swell',
      mech: { type: 'tide', base: 0.8, amp: 1.2, period: 20, phase: 5, nightRise: 0.8 },
      shape: {
        type: 'height',
        elev: (lx, lz) => {
          const cx = Math.round(lz / CELL);
          return TIDE2_STONES_L3.has(cx) ? 2.8 : 1.0;
        },
      },
      rect: H.localRect([57, 3, 72, 3]),
      telegraph: { lead: 3.0, text: 'Moonpool tide rising' },
    });
    // Real moonpetal pools (r = 3.0, +12/s at dusk/night, beats tide, PointLight <= 1.3 * r = 3.9)
    for (const cx of PETAL_L3) {
      H.moonpetal({
        id: `moonpetal_${cx}`,
        x: H.lx(3),
        z: H.lz(cx),
        r: 3.0,
        openF: 0.93,
        rate: 12,
        lightRange: 3.9,
      });
    }
  },
  extraBuild: (K, w, B) => {
    for (const cx of TIDE1_STONES_L3) {
      B.placeArt(K, w, 'Stepping_Stones', B.OX + B.lx(3), 0.04, B.OZ + B.lz(cx), { s: 0.9, cast: false });
    }
    B.placeArt(K, w, 'Tree_Gloom', B.OX - 10, 0, B.OZ + 100, { s: 1.2, cast: false });
    B.placeArt(K, w, 'Tree_Gloom', B.OX + 10, 0, B.OZ + 180, { s: 1.2, cast: false });
  },
});

// ================================================================ L4 Prism Hollow
function prismRows() {
  const g = Array.from({ length: 11 }, () => Array(67).fill('#'));
  const S = (x, z, c) => { g[z][x] = c; };
  const F = (x0, z0, x1, z1, c) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) S(x, z, c); };
  F(1, 5, 15, 5, 'r'); S(1, 5, 'S'); for (const x of [4, 7, 10, 13]) S(x, 5, 'p');
  S(16, 5, 'L'); F(17, 5, 18, 5, '.');
  for (let z = 0; z < 11; z++) for (let x = 18; x <= 30; x++) if (Math.hypot(x - 24, z - 5) <= 5.6) S(x, z, '.');
  F(30, 5, 32, 5, '.'); S(33, 5, 'L'); F(34, 5, 36, 5, '.'); S(35, 5, 'a');
  F(36, 2, 36, 8, 'r'); S(36, 5, '.'); F(37, 2, 48, 2, 'r'); S(49, 2, 'E'); F(50, 2, 50, 5, 'r');
  F(37, 8, 42, 8, 'r'); S(43, 8, 'D'); F(44, 8, 50, 8, 'r'); F(50, 6, 50, 8, 'r'); S(50, 5, '.');
  S(51, 5, 'L'); F(52, 5, 66, 5, '.'); S(54, 5, 'b'); F(55, 5, 59, 5, 'r'); S(60, 5, 'H'); F(61, 5, 65, 5, '.'); S(66, 5, 'G');
  return g.map(r => r.join(''));
}

const L4_PRISM_HOLLOW = makeLevel({
  id: 'v7-prism-hollow',
  name: 'Prism Hollow',
  sub: 'Crystal pools, Orrery Crown ribs, Sun-Eye prism doors',
  goalName: 'Heart Bloom',
  intro: 'Hop pool to pool. Walk in behind a rib of the turning crown. While the sun-eye is lit, the prism sends one beam: the Long Way or the east lock. Then aim the heart prism between ribs.',
  outro: 'Foto lit the Heart Prism.',
  origin: [24000, 0],
  day: 160,
  night: 40,
  startF: 0.12,
  rules: R(12),
  drainMul: 1.5,
  floorSurface: 'stone',
  floorColor: 0x7a88a8,
  roofColor: 0x30364a,
  theme: { skyTop: 0x2a4072, skyHor: 0xb8d4f0, skyMix: 0.48, fog: 0x6a7ca8, fogMix: 0.55, fogNear: 60, fogFar: 240, hemi: 0.95, sun: 1.05 },
  rows: prismRows(),
  roofMode: 'zone',
  roofChars: 'rpEDH',
  lampNames: ['Prism Gate Shrine', 'Orrery Lamp', 'Beam Lamp', 'Heart Lamp'],
  swInit: [0, 0],
  marks: [
    { f: 0.42, label: 'Eye', color: '#8ad8ff' },
    { f: 0.66, label: 'Lock', color: '#ffd98a' },
    { f: 0.75, label: 'Heart', color: '#ff9a8a' },
  ],
  rooms: [
    { id: 'r1_pools', cellRect: [1, 4, 15, 6], role: 'default' },
    { id: 'r2_orrery', cellRect: [16, 0, 32, 10], role: 'default' },
    { id: 'r3_beams', cellRect: [33, 1, 50, 9], role: 'default' },
    { id: 'r4_heart', cellRect: [51, 4, 66, 6], role: 'combine' },
  ],
  acts: {
    a: { sw: 0, kind: 'toggle', label: 'turn the prism', prop: 'Prism_Base', say: 'The prism turns, shifting the sun-eye beam.' },
    b: { sw: 1, kind: 'set', v: 1, label: 'aim the heart prism', prop: 'Prism_Base', say: 'The heart prism aligns with the crystal door.' },
  },
  gates: {
    E: { name: 'Long Way door', open: w => doorOpen(w, 'doorE') },
    D: { name: 'Short Way door', open: w => doorOpen(w, 'doorD') },
    H: { name: 'Heart door', open: w => doorOpen(w, 'doorH') && doorOpen(w, 'doorHcrown') },
  },
  mech: H => {
    // Crystal pools as data-driven safe light movers (+12/s)
    for (const cx of [4, 7, 10, 13]) {
      H.mover({
        id: `crystalPool_${cx}`,
        motion: { type: 'static', p: [H.lx(5), 0, H.lz(cx)] },
        target: { kind: 'light', r: 2.6, value: 0.75, safe: true, rate: 12, color: 0x78dcff },
      });
    }
    // Orrery Crown: real exact-volume rotor zone (2 ribs, 80 deg each, 30 s rotation, 50/s wall)
    H.zone({
      id: 'orreryCrown',
      kind: 'wall',
      audioKind: 'orrery',
      mech: { type: 'rotor', period: 30, phase: 0 },
      shape: { type: 'sector', cx: H.lx(5), cz: H.lz(24), r0: 6.4, r1: 22.4, arms: 2, armW: 80 },
      telegraph: { lead: 2.75, text: 'Orrery rib sweeping' },
    });
    // Sun-Eye doors
    const eye = [[0.42, 0.66]];
    H.door('doorE', [49, 2, 49, 2], eye, { sw: 0, on: 0, rest: 0 });
    H.door('doorD', [43, 8, 43, 8], eye, { sw: 0, on: 1, rest: 0 });
    H.door('doorH', [60, 5, 60, 5], [[0.42, 0.75]], { sw: 1, on: 1, rest: 0 });
    {
      const b = H.rectBox([60, 5, 60, 5]);
      H.mover({
        id: 'doorHcrown',
        motion: pulseKeys(12, 0.14, 1.0, [b.x, OFF, b.z], [b.x, 0, b.z], 0, 0.004),
        target: { kind: 'wall', size: [CELL, 3.6, 0.6], color: 0x8a7aa0 },
      });
    }
    // Beam-lit halls as data-driven light movers (replacing flag + def.light stubs)
    {
      const b = H.rectBox([36, 2, 48, 4]);
      const m = cycleKeys(H.day, H.night, eye, [b.x, 0, b.z], [b.x, OFF, b.z]);
      m.trigger = { sw: 0, on: 0, rest: 0 };
      H.mover({ id: 'beamLong', motion: m, target: { kind: 'light', shape: 'box', size: [b.w, 1, b.d], value: 0.75, color: 0xffe490 } });
    }
    {
      const b = H.rectBox([55, 5, 59, 5]);
      const m = cycleKeys(H.day, H.night, [[0.42, 0.75]], [b.x, 0, b.z], [b.x, OFF, b.z]);
      m.trigger = { sw: 1, on: 1, rest: 0 };
      H.mover({ id: 'beamHeart', motion: m, target: { kind: 'light', shape: 'box', size: [b.w, 1, b.d], value: 0.45, color: 0x98d4ff } });
    }
  },
  extraBuild: (K, w, B) => {
    const crown = B.placeArt(K, w, 'Orrery_Crown', B.OX + B.lx(5), 12.0, B.OZ + B.lz(24), { s: 2.2, cast: false, clone: true });
    if (crown) w._orreryRotor = crown.getObjectByName('Orrery_Crown_Rotor') || null;
    for (const cx of [4, 7, 10, 13]) {
      B.placeArt(K, w, 'Crystal_Cluster_A', B.OX + B.lx(5) - 1.6, 0, B.OZ + B.lz(cx), { s: 0.7, cast: false });
    }
  },
});

// ================================================================ L5 Temple of the Sundial
const L5_ROWS = [
  '########################################################################################',
  '#########################################################...............################',
  '#########################################################.WWWWWWWWWWWWW.################',
  '#S..............L.................L...U.....V..L..X.....L...............L.Y............G',
  '#########################################################.WWWWWWWWWWWWW.################',
  '#########################################################...............################',
  '########################################################################################',
];
const L5_GATES = { U: [0.19, 0.48], V: [0.30, 0.54], X: [0.50, 0.74], Y: [0.70, 0.86] };
const L5_GATE_CX = { U: 38, V: 44, X: 50, Y: 74 };

const L5_TEMPLE_SUNDIAL = makeLevel({
  id: 'v7-temple-sundial',
  name: 'Temple of the Sundial',
  sub: 'Dawn porch, louvre waves, hour-gates, and the Eclipse Court',
  goalName: 'Sun Altar',
  intro: 'Wait for the porch to leave the dawn shadow. Walk with the louvre wave. Pass the hour-gates in their windows. When the black sun crosses the sun, wait out the eclipse at the ward.',
  outro: 'Foto reached the Sun Altar.',
  origin: [25000, 0],
  day: 160,
  night: 40,
  startF: 0.16,
  rules: R(12),
  drainMul: 1.5,
  floorSurface: 'sand',
  floorColor: 0xd4be92,
  roofColor: 0x7c6a52,
  theme: { skyTop: 0x3a6fa8, skyHor: 0xffd89c, skyMix: 0.52, fog: 0xd8c8a0, fogMix: 0.5, fogNear: 70, fogFar: 260, hemi: 1.0, sun: 1.15 },
  rows: L5_ROWS,
  roofMode: 'zone',
  lampNames: ['Dawn Porch Lamp', 'Louvre Lamp', 'Noon Shrine', 'Hour-stone Lamp', 'Eclipse Ward', 'Altar Steps Lamp'],
  eclipse: { windows: [[0.58, 0.63]], swell: 4, dim: 'dapple', lead: 2.75 },
  marks: [
    { f: 0.28, label: 'Porch', color: '#ffd98a' },
    { f: 0.48, label: 'U-End', color: '#ffae6e' },
    { f: 0.58, label: 'Eclipse', color: '#a878ff' },
    { f: 0.70, label: 'Y-Gate', color: '#ffd98a' },
  ],
  rooms: [
    { id: 'r1_porch', cellRect: [1, 1, 16, 5], role: 'default' },
    { id: 'r2_louvre', cellRect: [17, 1, 34, 5], role: 'default' },
    { id: 'r3_hours', cellRect: [35, 1, 56, 5], role: 'default' },
    { id: 'r4_eclipse', cellRect: [57, 1, 71, 5], role: 'default' },
    { id: 'r5_altar', cellRect: [72, 1, 87, 5], role: 'combine' },
  ],
  gates: Object.fromEntries(Object.keys(L5_GATES).map(k => [k, { name: `hour-gate ${k}`, open: w => doorOpen(w, `gate${k}`) }])),
  mech: H => {
    // Dawn porch shadow (50/s wall until f 0.28)
    H.windowZone('porchShadow', [2, 3, 15, 3], [[0, 0.28]], { kind: 'wall', audioKind: 'sunswing' });
    // Real shutter / louvre zones (50/s wall, 1.00 s pre-open 'louvre' telegraph, exposed in w.v7.fx.shutters)
    const segsZ = list => list.map(([a, b]) => [H.lz(a) - CELL / 2, H.lz(b) + CELL / 2]);
    H.zone({
      id: 'louvreGallery',
      kind: 'wall',
      audioKind: 'louvre',
      mech: { type: 'shutter', axis: 'z', segs: segsZ([[17, 20], [21, 24], [25, 28], [29, 32]]), period: 16, open: 7, step: 2.86, phase: -5 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([17, 3, 32, 3]),
    });
    H.zone({
      id: 'altarLouvre',
      kind: 'wall',
      audioKind: 'louvre',
      mech: { type: 'shutter', axis: 'z', segs: segsZ([[75, 78], [79, 82], [83, 86]]), period: 12, open: 6, step: 2.86, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([75, 3, 86, 3]),
    });
    // Hour-gates U, V, X, Y
    for (const [k, wnd] of Object.entries(L5_GATES)) {
      const cx = L5_GATE_CX[k];
      H.door(`gate${k}`, [cx, 3, cx, 3], [wnd], null, { color: 0xb0a070, audioKind: 'hourgate' });
    }
  },
  extraBuild: (K, w, B) => {
    for (const cx of Object.values(L5_GATE_CX)) {
      B.placeArt(K, w, 'Hour_Mark', B.OX + B.lx(3) - 2.2, 0, B.OZ + B.lz(cx), { s: 1.0, cast: false });
    }
  },
});

// ================================================================ L6 The Hourpipe Gallery
const L6_ROWS = [
  '##########################################################################',
  '#####################..a.......c......####################################',
  '#####################.................####################################',
  '#SrrrrrrrrrrrrrrrrrrL.................LrrrrrrrrrrrrrrrrrrrLrrrrr........rG',
  '#####################.................####################################',
  '#####################......b..........####################################',
  '##########################################################################',
];
const L6_POOLS = [[4, 6, 0.20], [9, 11, 0.26], [14, 16, 0.32], [41, 43, 0.54], [46, 48, 0.60], [51, 53, 0.66], [61, 63, 0.72]];

const L6_HOURPIPE = makeLevel({
  id: 'v7-hourpipe-gallery',
  name: 'The Hourpipe Gallery',
  sub: 'Marching sun-pipe pools, tug-of-war front and sun-braziers',
  goalName: 'Amber Heart',
  intro: 'March with the pools the sun-pipes pour. On the terrace the Counter-Sun holds the far side: light the braziers on the ebb, and each one wins ground for good.',
  outro: 'Foto reached the Amber Heart.',
  origin: [26000, 0],
  day: 160,
  night: 40,
  startF: 0.18,
  rules: R(14),
  drainMul: 1.5,
  floorSurface: 'stone',
  floorColor: 0xb09674,
  roofColor: 0x4c3c32,
  theme: { skyTop: 0x4a526e, skyHor: 0xffb878, skyMix: 0.55, fog: 0xb88e70, fogMix: 0.52, fogNear: 65, fogFar: 250, hemi: 0.92, sun: 1.1 },
  rows: L6_ROWS,
  roofMode: 'zone',
  lampNames: ['Gallery Mouth Lamp', 'Terrace Lamp', 'Pipe-Front Lamp', 'Amber Steps Lamp'],
  swInit: [0, 0, 0],
  marks: [
    { f: 0.20, label: 'Pipe 1', color: '#ffd98a' },
    { f: 0.54, label: 'Pipe 2', color: '#ffd98a' },
    { f: 0.72, label: 'Amber', color: '#ffae6e' },
  ],
  rooms: [
    { id: 'r1_gallery', cellRect: [1, 1, 20, 5], role: 'default' },
    { id: 'r2_terrace', cellRect: [21, 1, 37, 5], role: 'default' },
    { id: 'r3_pipefront', cellRect: [38, 1, 58, 5], role: 'combine' },
    { id: 'r4_amber', cellRect: [59, 1, 73, 5], role: 'combine' },
  ],
  acts: {
    a: { sw: 0, kind: 'set', v: 1, brazier: true, id: 'l6_brazier1', name: 'Terrace Brazier 1', label: 'light brazier 1' },
    b: { sw: 1, kind: 'set', v: 1, brazier: true, id: 'l6_brazier2', name: 'Terrace Brazier 2', label: 'light brazier 2' },
    c: { sw: 2, kind: 'set', v: 1, brazier: true, id: 'l6_brazier3', name: 'Terrace Brazier 3', label: 'light brazier 3' },
  },
  mech: H => {
    // Marching sun-pipe pools as data-driven light movers (no flag / def.light stubs)
    L6_POOLS.forEach(([a, b, f0], i) => {
      const box = H.rectBox([a, 3, b, 3]);
      H.mover({
        id: `pool${i}`,
        audioKind: 'pool',
        motion: cycleKeys(H.day, H.night, [[f0, f0 + 0.12]], [box.x, 0, box.z], [box.x, OFF, box.z]),
        target: { kind: 'light', shape: 'box', size: [box.w, 1, box.d], value: 0.75, color: 0xffd278 },
      });
    });
    // Real tug-of-war front on the terrace (works with braziers lit in any order; 50/s wall)
    H.zone({
      id: 'terraceFront',
      kind: 'wall',
      audioKind: 'front',
      mech: { type: 'front', axis: 'z', dir: -1, base: 12 * CELL, push: 5.34 * CELL, braziers: [0, 1, 2], amp: 4 * CELL, period: 24, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([21, 1, 37, 5]),
      telegraph: { lead: 2.75, text: 'Dark front surging' },
    });
    // Breathing fronts behind Foto in R3 and R4 (50/s wall)
    H.zone({
      id: 'pipeFront',
      kind: 'wall',
      audioKind: 'front',
      mech: { type: 'front', axis: 'z', dir: 1, base: 0, amp: 6 * CELL, period: 24, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([39, 3, 57, 3]),
      telegraph: { lead: 2.75, text: 'Dark front lunging' },
    });
    H.zone({
      id: 'amberFront',
      kind: 'wall',
      audioKind: 'front',
      mech: { type: 'front', axis: 'z', dir: 1, base: -2 * CELL, amp: 4 * CELL, period: 24, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([59, 3, 73, 3]),
      telegraph: { lead: 2.75, text: 'Dark front surging' },
    });
    // Amber louvres (real shutter zone, 1.00 s 'louvre' telegraph, exposed in w.v7.fx.shutters)
    const segsZ = list => list.map(([a, b]) => [H.lz(a) - CELL / 2, H.lz(b) + CELL / 2]);
    H.zone({
      id: 'amberLouvre',
      kind: 'wall',
      audioKind: 'louvre',
      mech: { type: 'shutter', axis: 'z', segs: segsZ([[64, 67], [68, 71]]), period: 14, open: 7, step: 2.86, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([64, 3, 71, 3]),
    });
  },
  extraBuild: (K, w, B) => {
    for (const [a, b] of L6_POOLS) {
      B.placeArt(K, w, 'Sun_Pipe_Mouth', B.OX + B.lx(3), 3.6, B.OZ + (B.lz(a) + B.lz(b)) * 0.5, { s: 1.0, cast: false });
    }
  },
});

// ================================================================ L7 The Drifting Isles
function islesRows() {
  const base = [
    '##########################################################################',
    '##########################################################################',
    '#######.###################################.##############################',
    '#S......=====.....L...112233........L.......++++++....L####.####.###.####G',
    '######################################################.####.####.###.####.',
    '######################################################....................',
    '##########################################################################',
  ].map(r => r.split(''));
  for (const x of [59, 64, 68]) { base[3][x] = '.'; base[4][x] = '.'; }
  for (let x = 55; x <= 72; x++) {
    base[3][x] = base[3][x] === '.' ? '.' : '#';
    base[4][x] = base[4][x] === '.' ? '.' : '#';
  }
  base[4][54] = '.'; base[4][73] = '.'; base[3][73] = 'G';
  return base.map(r => r.join(''));
}

const L7_DRIFTING_ISLES = makeLevel({
  id: 'v7-drifting-isles',
  name: 'The Drifting Isles',
  sub: 'Sun-lit light-bridges, bobbing islets, and the Black Twin mirror storm',
  goalName: 'Storm Bloom',
  intro: 'A light-bridge lives while its anchor is in sun. Step onto each islet as it drifts in. Read the white cloud to know where its black twin will be, and duck into a cliff pocket.',
  outro: 'Foto crossed the storm.',
  origin: [27000, 0],
  day: 160,
  night: 40,
  startF: 0.12,
  rules: R(16),
  drainMul: 1.5,
  floorSurface: 'grass',
  floorColor: 0x9ab898,
  theme: { skyTop: 0x3b7ac4, skyHor: 0xe8f2ff, skyMix: 0.45, fog: 0xc4ddf4, fogMix: 0.48, fogNear: 75, fogFar: 280, hemi: 1.05, sun: 1.15 },
  rows: islesRows(),
  pitChars: '=+123',
  roofMode: 'zone',
  lampNames: ['Skyhearth', 'Drift Lamp', 'Fin Lee Lamp', 'Storm Lamp'],
  rooms: [
    { id: 'r1_skyhearth', cellRect: [1, 1, 18, 5], role: 'default' },
    { id: 'r2_drift', cellRect: [19, 1, 36, 5], role: 'default' },
    { id: 'r3_finlee', cellRect: [37, 1, 53, 5], role: 'combine' },
    { id: 'r4_mirrorstorm', cellRect: [54, 1, 73, 5], role: 'combine' },
  ],
  gates: {
    '=': { name: 'Skyhearth light-bridge', open: w => w.v7.enabled('skyBridge') },
    '+': { name: 'Fin Lee light-bridge', open: w => w.v7.enabled('finBridge') },
    '1': { name: 'islet 1', open: w => w.v7.near('islet1', 0, 22.5 * CELL, 2, { y: [-1.5, 1] }) },
    '2': { name: 'islet 2', open: w => w.v7.near('islet2', 0, 24.5 * CELL, 2, { y: [-1.5, 1] }) },
    '3': { name: 'islet 3', open: w => w.v7.near('islet3', 0, 26.5 * CELL, 2, { y: [-1.5, 1] }) },
  },
  mech: H => {
    // Cloud lanes shading the light-bridge anchors (exact-volume 'cloud' zones + visual puffs)
    H.zone({
      id: 'skyCloud',
      kind: 'shade',
      audioKind: 'cloud',
      mech: { type: 'cloud', axis: 'z', from: H.lz(-9), dir: 1, speed: 3, len: 8 * CELL, period: 30, count: 1 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([0, 2, 20, 2]),
    });
    H.mover({
      id: 'skyCloudPuff',
      telegraph: false,
      motion: { type: 'path', points: [[H.lx(2) - 2, 9, H.lz(-13)], [H.lx(2) - 2, 9, H.lz(9.5)]], period: 30, mode: 'loop' },
      target: { kind: 'mesh', shape: 'sph', r: 9.6, color: 0xf4f4f8, cast: false, receive: false },
    });
    H.zone({
      id: 'finCloud',
      kind: 'shade',
      audioKind: 'train',
      mech: { type: 'cloud', axis: 'z', from: H.lz(30), dir: 1, speed: 3, len: 7 * CELL, period: 40, count: 2, gap: 14 * CELL },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([20, 2, 55, 2]),
    });
    for (let k = 0; k < 2; k++) {
      const c0 = 30 - k * 14 - 3.5;
      H.mover({
        id: `finCloudPuff${k}`,
        telegraph: false,
        motion: { type: 'path', points: [[H.lx(2) - 2, 9, H.lz(c0)], [H.lx(2) - 2, 9, H.lz(c0 + 30)]], period: 40, mode: 'loop' },
        target: { kind: 'mesh', shape: 'sph', r: 8.4, color: 0xf4f4f8, cast: false, receive: false },
      });
    }
    // Gap 6: Real enabledBy light-bridges (no manual colBox/tick shims)
    {
      const b = H.rectBox([8, 3, 12, 3]);
      H.mover({
        id: 'skyBridge',
        audioKind: 'bridge',
        motion: { type: 'static', p: [b.x, -0.5, b.z] },
        target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0xe8d898, enabledBy: { exposureAt: [H.lx(2), H.lz(7)], min: 0.62 } },
      });
    }
    {
      const b = H.rectBox([44, 3, 49, 3]);
      H.mover({
        id: 'finBridge',
        audioKind: 'bridge',
        motion: { type: 'static', p: [b.x, -0.5, b.z] },
        target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0xe8d898, enabledBy: { exposureAt: [H.lx(2), H.lz(43)], min: 0.62 } },
      });
    }
    // Gap 8: Drifting islets bobbing in y (height-checked via near(..., { y: [-1.5, 1] }))
    for (const [i, ph] of [[1, 0], [2, -2 / 12], [3, -4 / 12]]) {
      const z = H.lz(20.5 + 2 * i);
      const on = [0, -0.5, z], off = [0, -7, z];
      H.mover({
        id: `islet${i}`,
        audioKind: 'islet',
        motion: pulseKeys(12, -0.0485, 0.5485, on, off, ph, 0.03),
        target: { kind: 'platform', size: [CELL, 0.5, 2 * CELL], color: 0x8a9a7a },
      });
    }
    // Black-stone isle overhead: 2-cell 50/s wall drainZone sliding west over Drift landing (cells 28-35)
    {
      const zB = H.lz(30), uIn = (41 - 36.5) / 11, zin = H.lz(36.5);
      H.mover({
        id: 'blackIsle',
        audioKind: 'cloud',
        motion: {
          type: 'keys', period: 22, unit: 'f', mode: 'loop',
          keys: [{ at: 0, p: [0, OFF, zin] }, { at: uIn - 0.001, p: [0, OFF, zin] }, { at: uIn, p: [0, 0, zin] }, { at: 1, p: [0, 0, zB] }],
        },
        target: { kind: 'drainZone', shape: 'box', size: [CELL, ZONE_H, 2 * CELL], rate: 50, drag: 1 },
      });
    }
    // Mirror Storm: white cloud zone + visual puff + exact-volume 'mirror' black twin wall (50/s)
    H.zone({
      id: 'whiteCloudZone',
      kind: 'shade',
      audioKind: 'cloud',
      visual: false,
      telegraph: false,
      mech: { type: 'cloud', axis: 'z', from: H.lz(46), dir: 1, speed: 3, len: 8 * CELL, period: 30, count: 1 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([40, 1, 74, 1]),
    });
    H.mover({
      id: 'whiteCloud',
      telegraph: false,
      motion: { type: 'path', points: [[H.lx(1), 7, H.lz(42)], [H.lx(1), 7, H.lz(64.5)]], period: 30, mode: 'loop' },
      target: { kind: 'mesh', shape: 'sph', r: 5, color: 0xffffff, cast: false, receive: false },
    });
    H.zone({
      id: 'blackTwin',
      kind: 'wall',
      audioKind: 'blacktwin',
      mech: { type: 'mirror', of: 'whiteCloudZone', axis: 'z', about: H.lz(63.5) },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([54, 5, 73, 5]),
      telegraph: { lead: 2.75, text: 'Black twin approaching' },
    });
  },
  extraBuild: (K, w, B) => {
    for (const cx of [7, 43]) {
      B.placeArt(K, w, 'Anchor_Base', B.OX + B.lx(2), 0, B.OZ + B.lz(cx), { s: 1.0, cast: false });
      B.placeArt(K, w, 'Anchor_Crystal', B.OX + B.lx(2), 1.0, B.OZ + B.lz(cx), { s: 1.0, cast: false });
    }
  },
});

// ================================================================ L8 The Rimeglass Crevasse (finale)
const RIME_PILLARS = [[4, 4], [9, 4], [14, 4], [18, 4], [7, 7], [12, 7], [16, 2], [43, 5], [51, 6], [55, 4]];

function rimeRows() {
  const g = Array.from({ length: 11 }, () => Array(78).fill('#'));
  const S = (x, z, c) => { g[z][x] = c; };
  const F = (x0, z0, x1, z1, c) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) S(x, z, c); };
  F(1, 2, 19, 8, '.'); S(1, 5, 'S'); for (let z = 2; z <= 8; z++) if (z !== 5) S(1, z, '#');
  for (const [x, z] of RIME_PILLARS) S(x, z, '#');
  F(20, 5, 39, 5, '.'); S(20, 5, 'L'); S(23, 5, 'a'); F(28, 5, 33, 5, '=');
  F(40, 3, 59, 7, '.'); S(40, 5, 'L'); F(40, 3, 40, 4, '#'); F(40, 6, 40, 7, '#');
  S(44, 3, 'b'); S(48, 7, 'c'); S(52, 3, 'd'); S(48, 5, 'L');
  F(60, 3, 77, 7, '.'); S(60, 5, 'L'); F(60, 3, 60, 4, '#'); F(60, 6, 60, 7, '#');
  F(62, 4, 75, 4, 'W'); F(62, 6, 75, 6, 'W'); S(77, 5, 'G'); F(77, 3, 77, 4, '#'); F(77, 6, 77, 7, '#');
  return g.map(r => r.join(''));
}

const L8_RIMEGLASS = makeLevel({
  id: 'v7-rimeglass-crevasse',
  name: 'The Rimeglass Crevasse',
  sub: 'Counter-Sun gaze, prism bridge, rim braziers, and the last eclipse',
  goalName: 'Rime Lantern',
  intro: 'The Counter-Sun\'s gaze sweeps the ice: move from pillar lee to pillar lee. Turn the prism to the bridge anchor, light the braziers on the ebb, and outlast the last eclipse.',
  outro: 'Foto relit the Rime Lantern.',
  origin: [28000, 0],
  day: 160,
  night: 40,
  startF: 0.12,
  rules: R(16, { evil: 45 }),
  drainMul: 1.5,
  floorSurface: 'ice',
  floorColor: 0xa8c8dc,
  theme: { skyTop: 0x203252, skyHor: 0xa6c4dc, skyMix: 0.55, fog: 0x7c9cb8, fogMix: 0.52, fogNear: 65, fogFar: 250, hemi: 0.9, sun: 1.05 },
  rows: rimeRows(),
  pitChars: '=',
  roofMode: 'zone',
  rimeLantern: true,
  lampNames: ['Rime Gate Lamp', 'Mid-Shelf Lamp', 'Rim Lamp', 'Brazier Ring Lamp', 'Lantern Steps Lamp'],
  swInit: [0, 0, 0, 0],
  eclipse: { windows: [[0.53, 0.57]], swell: 4, dim: 'dapple', lead: 2.75 },
  marks: [
    { f: 0.30, label: 'Bridge', color: '#8ad8ff' },
    { f: 0.53, label: 'Eclipse', color: '#b478ff' },
    { f: 0.57, label: 'Clear', color: '#ffd98a' },
  ],
  rooms: [
    { id: 'r1_shelf', cellRect: [1, 2, 19, 8], role: 'default', from: 180 },
    { id: 'r2_bridge', cellRect: [20, 4, 39, 6], role: 'combine', from: 180 },
    { id: 'r3_rim', cellRect: [40, 3, 59, 7], role: 'combine', from: 180 },
    { id: 'r4_lantern', cellRect: [60, 3, 77, 7], role: 'combine', from: 180 },
  ],
  acts: {
    a: { sw: 0, kind: 'set', v: 1, label: 'turn the prism to the anchor', prop: 'Prism_Base', say: 'The prism beam locks onto the rime bridge anchor.' },
    b: { sw: 1, kind: 'set', v: 1, brazier: true, id: 'l8_brazier1', name: 'Rim Brazier 1', label: 'light brazier 1' },
    c: { sw: 2, kind: 'set', v: 1, brazier: true, id: 'l8_brazier2', name: 'Rim Brazier 2', label: 'light brazier 2' },
    d: { sw: 3, kind: 'set', v: 1, brazier: true, id: 'l8_brazier3', name: 'Rim Brazier 3', label: 'light brazier 3' },
  },
  gates: {
    '=': { name: 'rime bridge', open: w => w.v7.near('rimeBridge', 0, 30.5 * CELL, 2, { y: [-1.5, 1] }) },
  },
  // Gap 7: Counter-Sun gaze as a sweeping sector (not the whole sky), low in the west with 35% gap between sweeps
  suns: {
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xa040ff,
      intensity: 1,
      effect: 'drain',
      look: laterDrainLook(),   // opted out of the engine inverse default until V72_INVERSE_DRAIN_ON_L2_L8
      rate: 45,
      threshold: 0.26,
      window: [0.04, 0.96],
      motion: (() => {
        const el = 22 * Math.PI / 180;
        const A = 44 * Math.PI / 180;
        const d = a => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
        const uo = 0.35;
        return {
          type: 'keys', period: 16, unit: 'f', mode: 'pingpong',
          keys: [
            { at: 0, p: d(-A), i: 0 },
            { at: uo - 0.01, p: d(-A + 2 * A * (uo - 0.01)), i: 0 },
            { at: uo, p: d(-A + 2 * A * uo), i: 1 },
            { at: 1, p: d(A), i: 1 },
          ],
        };
      })(),
      sector: [
        { pivot: [-36, 40], halfAngle: 20, rect: [-18, 0, 18, 82], from: 180 },
        { pivot: [-50, 160], halfAngle: 24, rect: [-14, 78, 14, 240], from: 180 },
      ],
    },
  },
  // Rime walls west of the bridge run and the rim: shelter from the low western gaze while good sun reaches over them
  extraWalls: [{ height: 5, thick: 0.8, color: 0xa8c8d8, segments: [[-2.6, 27.5 * CELL, -2.6, 39.5 * CELL], [-10.6, 40.5 * CELL, -10.6, 59.5 * CELL]] }],
  mech: H => {
    // Rime bridge: lives while prism sw 0 is turned and sun-eye window [0.30, 0.55] is open
    {
      const b = H.rectBox([28, 5, 33, 5]);
      const m = cycleKeys(H.day, H.night, [[0.30, 0.55]], [b.x, -0.5, b.z], [b.x, -8, b.z]);
      m.trigger = { sw: 0, on: 1, rest: 0 };
      H.mover({ id: 'rimeBridge', audioKind: 'bridge', motion: m, target: { kind: 'platform', size: [CELL, 0.5, b.d], color: 0x9ad0e8 } });
    }
    // Real tug-of-war rim front (50/s wall, order-independent braziers 1, 2, 3)
    H.zone({
      id: 'rimFront',
      kind: 'wall',
      audioKind: 'front',
      mech: { type: 'front', axis: 'z', dir: -1, base: 13 * CELL, push: 6 * CELL, braziers: [1, 2, 3], amp: 4 * CELL, period: 24, phase: 0 },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([41, 3, 59, 7]),
      telegraph: { lead: 2.75, text: 'Rim front surging' },
    });
    // Real Rime Lantern finale front (OPT1/1C tuning from port-out.md & proposal §9: base 0, amp 8, period 28, eclipsePush 6)
    H.zone({
      id: 'lanternFront',
      kind: 'wall',
      audioKind: 'front',
      mech: { type: 'front', axis: 'z', dir: 1, base: 0, amp: 8 * CELL, period: 28, phase: 0, eclipsePush: 6 * CELL },
      shape: { type: 'band', axis: 'z' },
      rect: H.localRect([61, 3, 76, 7]),
      telegraph: { lead: 2.75, text: 'Lantern front surging' },
    });
  },
  extraBuild: (K, w, B) => {
    const m = new K.THREE.MeshStandardMaterial({ color: 0xc8e8f8, roughness: 0.3 });
    const pGeos = [];
    for (const [x, z] of RIME_PILLARS) {
      const px = B.OX + B.lx(z), pz = B.OZ + B.lz(x);
      K.colBox(px, 0, pz, 2.4, 6, 2.4, 0, { occlude: true });
      const g = K.boxGeo(2.4, 6, 2.4, 3);
      g.translate(px, 3, pz);
      pGeos.push(g);
      B.placeArt(K, w, 'Crystal_Cluster_C', px, 0, pz, { s: 0.9, cast: false });
    }
    if (pGeos.length) {
      const mesh = new K.THREE.Mesh(K.mergeGeos(pGeos), m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      w.group.add(mesh);
    }
  },
});

export const V7_LEVELS = [
  L1_FIRST_LIGHT,
  L2_ELDER_CANOPY,
  L3_GLOAMCAP,
  L4_PRISM_HOLLOW,
  L5_TEMPLE_SUNDIAL,
  L6_HOURPIPE,
  L7_DRIFTING_ISLES,
  L8_RIMEGLASS,
];
