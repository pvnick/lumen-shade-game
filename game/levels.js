// Lumen v5: puzzle mazes. Each level builds into its own world (own scene group, colliders, light occluders, lamps),
// using the builders main.js hands over in K. Logic state that changes the world (levers, crystal facings, doors,
// clouds) is a pure function of (time t, switch state sw) via def.apply(), so the in-browser solver (solver.js)
// can replay any moment exactly.
//
// Sun: rises in the east (+x), arcs through the southern sky (-z), sets in the west. Shadows point west in the
// morning, north at midday, east in the afternoon. f = fraction of the day (0 dawn, 0.5 noon, 1 dusk).

const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // N E S W (grid: +z is north, +x is east)
const DIRN = ['north', 'east', 'south', 'west'];

function helpers(K, OX, OZ) {
  const { V3 } = K;
  return {
    X: x => OX + x, Z: z => OZ + z,
    v: (x, y, z) => new V3(OX + x, y, OZ + z),
    box: (x, y0, z, w, h, d, m, yaw = 0, o = {}) => K.box(OX + x, y0, OZ + z, w, h, d, m, yaw, o),
    col: (x, y0, z, w, h, d, yaw = 0, o = {}) => K.colBox(OX + x, y0, OZ + z, w, h, d, yaw, o),
    mesh: (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0, cast = true) => K.mesh(geo, m, OX + x, y, OZ + z, sx, sy, sz, yaw, cast),
    cyl: (x, z, r, y0, y1, o) => K.colCyl(OX + x, OZ + z, r, y0, y1, o),
    sph: (x, y, z, r, sy, t) => K.occSph(OX + x, y, OZ + z, r, sy, t),
    occBox: (x, y0, z, w, h, d, t = 0, yaw = 0) => { const o = { type: 'box', x: OX + x, z: OZ + z, y0, y1: y0 + h, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), t }; K.occ.push(o); return o; },
    lamp: (x, y, z, kind, name, resp) => { K.lamp(OX + x, y, OZ + z, kind, name); const L = K.lamps[K.lamps.length - 1]; if (resp) L.respawn = resp; return L; },
    add: o => { K.root.add(o); return o; },
  };
}
// a collider (and optional light occluder) that can be switched off: doors, drawbridges
function switchable(b, o) {
  const B = { y0: b.y0, y1: b.y1 }, O = o ? { y0: o.y0, y1: o.y1 } : null;
  return (on) => { b.y0 = on ? B.y0 : -80; b.y1 = on ? B.y1 : -79; if (o) { o.y0 = on ? O.y0 : -80; o.y1 = on ? O.y1 : -79; } };
}
function segRectHit(ax, az, bx, bz, x0, x1, z0, z1) {
  for (let i = 0; i <= 40; i++) { const t = i / 40, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (x > x0 && x < x1 && z > z0 && z < z1) return true; }
  return false;
}
function groundPlane(K, h, size, col, opts = {}) {
  const { THREE } = K;
  const g = new THREE.PlaneGeometry(size, size, 64, 64); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, c = new THREE.Color(), cols = [];
  const base = new THREE.Color(col);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // Hills are computed in the plane's local space. opts.cx/cz only place the mesh;
    // subtracting them here shifted the flat disk, so hills rose through the First Light
    // corridor and the Elder Canopy gloom floor.
    const ex = Math.max(Math.abs(x) - (opts.flat || 60), Math.abs(z) - (opts.flat || 60), 0);
    if (ex > 0 && opts.hills !== false) pos.setY(i, ex * (opts.rise || 0.6) + K.rand() * 1.5);
    c.copy(base).multiplyScalar(0.85 + K.rand() * 0.3); cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
  const ns = opts.normalScale ?? 1;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: opts.tint || 0xffffff, vertexColors: true, roughness: 1, metalness: 0,
    map: opts.map || K.tex.ground, normalMap: opts.normalMap || K.tex.groundN,
    normalScale: new THREE.Vector2(ns, ns),
  }));
  m.position.set(h.X(opts.cx || 0), opts.y || 0, h.Z(opts.cz || 0)); m.receiveShadow = true; h.add(m);
  return m;
}
// v6: find the moments in the day where a sun test flips (used for the sundial countdown events)
function scanDay(K, day, test, step = 0.0025) {
  const out = []; let prev = null;
  for (let f = 0.02; f <= 0.98; f += step) { K.setSunAt(f * K.DAY); /* setSunAt reads the current world's DAY */ const v = !!test(); if (prev !== null && v !== prev) out.push({ f: +f.toFixed(4), on: v }); prev = v; }
  return out;
}
function glowSprite(K, color, scale) {
  const s = new K.THREE.Sprite(new K.THREE.SpriteMaterial({ map: K.glowTex, color, transparent: true, opacity: 0.7, depthWrite: false, blending: K.THREE.AdditiveBlending }));
  s.scale.setScalar(scale); return s;
}
function beamMesh(K, color) {
  const { THREE } = K;
  const g = new THREE.CylinderGeometry(0.16, 0.16, 1, 8, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const g2 = new THREE.CylinderGeometry(0.55, 0.55, 1, 10, 1, true); g2.rotateX(Math.PI / 2); g2.translate(0, 0, 0.5);
  const halo = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  m.add(halo); m.visible = false; m.frustumCulled = false; halo.frustumCulled = false;
  return m;
}
function lever(K, h, x, y, z, yaw) {
  const { THREE } = K;
  const g = new THREE.Group(); g.position.set(h.X(x), y, h.Z(z)); g.rotation.y = yaw; h.add(g);
  let arm;
  if (K.lib?.has('Lever_Base')) {
    const mdl = K.lib.clone('Lever_Base'); g.add(mdl);
    arm = mdl.getObjectByName('Lever_Arm') || mdl;
    if (arm === mdl) {
      arm = new THREE.Group(); arm.position.y = 0.4; g.add(arm);
    }
  } else {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.4, 8), K.mat.darkwood); base.position.y = 0.2; base.castShadow = true; g.add(base);
    arm = new THREE.Group(); arm.position.y = 0.4; g.add(arm);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 6), K.mat.darkwood); stick.position.y = 0.55; arm.add(stick);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffb040, emissiveIntensity: 2 })); knob.position.y = 1.1; arm.add(knob);
  }
  arm.rotation.x = -0.7;
  h.cyl(x, z, 0.44, y, y + 0.55);   // solid base collider matching Lever_Base visual radius (~0.43 m), well inside interaction range
  return { g, arm, set(on) { arm.userData.t = on ? 0.7 : -0.7; }, tick(dt) { const t = arm.userData.t ?? -0.7; arm.rotation.x += (t - arm.rotation.x) * Math.min(1, dt * 6); } };
}

// =====================================================================================================================
// Level 1: The Elder Canopy. Rope bridges between giant trees, high above a fern-choked gloom. A wall of colossal
// Elder trees down the middle throws a huge shadow: west of it in the morning, east of it in the afternoon.
// =====================================================================================================================
const L1 = (() => {
  const OX = 1000, OZ = 0;
  const T = { A: [0, -14], B: [-16, 6], C: [-16, 28], D: [-16, 50], E: [16, 6], F: [16, 28], G: [16, 50], H: [0, 72] };
  const WALL = { x0: -3.5, x1: 3.5, z0: -6, z1: 58, top: 64 };
  const def = {
    id: 'elder-canopy', name: 'The Elder Canopy', sub: 'Rope bridges above the gloom, and a wall of Elder trees that moves the shade',
    goalName: 'Heartbloom',
    intro: 'Cross the canopy to the <b>Heartbloom</b>. The forest floor is a gloom that drinks light fast. A wall of colossal <b>Elders</b> splits the wood: its shadow lies <b>west</b> in the morning and swings <b>east</b> in the afternoon. The Heartwood\'s branch-bridge is raised, and its <b>root-bell lever</b> is far away. <i>Lamps let you wait (E) while the sun moves.</i>',
    outro: 'The Heartbloom opens in Foto\'s light.',
    day: 160, night: 40, startF: 0.12, rules: { shade: 12, night: 12, dapple: 2.5, sun: 30 },
    theme: { skyTop: 0x2c6a8a, skyHor: 0xbfe6c8, skyMix: 0.45, fog: 0x6d9a84, fogMix: 0.65, fogNear: 35, fogFar: 170, hemi: 0.95, sun: 1 },
    marks: [{ f: 0.42, color: '#ffb35c', label: 'E' }, { f: 0.58, color: '#9ef7ff', label: 'W' }],
    events: [{ f: 0.42, text: 'East bridges fall into shade', go: false }, { f: 0.58, text: 'West bridges come into the sun', go: true }],
    start: [OX + 2.7, K_PLAT(), OZ - 12.2, 0],
    bounds: [OX - 44, OX + 44, OZ - 32, OZ + 90],
    swInit: () => [0],
  };
  def.build = (K, w) => {
    const h = helpers(K, OX, OZ), { THREE, V3, PLAT } = K;
    w.bounds = def.bounds;
    groundPlane(K, h, 320, 0x24352c, { cz: 30, flat: 52, rise: 0.8, map: K.tex.moss, normalMap: K.tex.mossN, normalScale: 0.4, tint: 0x7a8a6a });   // v6.2 B10: darker moss, milder normals so High bloom does not blow the floor white
    // giant platform trees (vines climbable), bridges between them
    const idx = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, H: 7 };
    for (const k of 'ABCDEFG') K.giant(h.X(T[k][0]), h.Z(T[k][1]), idx[k]);
    // the Heartwood (goal tree): same giant, but thorned instead of vined, so it can only be reached by its bridge
    const n0 = K.root.children.length;
    K.giant(h.X(T.H[0]), h.Z(T.H[1]), 7, { noVines: true });
    for (const o of K.root.children.slice(n0)) if (o.material === K.mat.vine) o.visible = false;
    if (K.lib?.has('Tree_Gloom')) {
      const gloom = K.lib.clone(K.quality === 'low' && K.lib.has('Tree_Gloom_LOD1') ? 'Tree_Gloom_LOD1' : 'Tree_Gloom');
      gloom.position.set(h.X(T.H[0]), 0, h.Z(T.H[1] + 6)); gloom.scale.setScalar(1.3); h.add(gloom);
    }
    for (const c of K.cyls) if (Math.abs(c.x - h.X(T.H[0])) < 0.01 && Math.abs(c.z - h.Z(T.H[1])) < 0.01) c.climb = false;
    const thornM = new THREE.MeshStandardMaterial({ color: 0x3a1420, roughness: 0.6, emissive: 0x200008 });
    const thorns = [];
    for (let i = 0; i < 70; i++) { const a = K.rand() * 6.28, y = K.rr(0.3, 7), r = 1.45 - y * 0.03; const g = new THREE.ConeGeometry(0.09, K.rr(0.5, 0.9), 5); g.rotateZ(-Math.PI / 2); g.rotateY(-a); g.translate(Math.cos(a) * r, y, Math.sin(a) * r); thorns.push(g); }
    const tm = new THREE.Mesh(K.mergeGeos(thorns), thornM); tm.position.set(h.X(T.H[0]), 0, h.Z(T.H[1])); h.add(tm);
    const br = (a, b, gap) => { const [ax, az] = T[a], [bx, bz] = T[b]; const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; K.bridge(h.X(ax + ux * 2.4), h.Z(az + uz * 2.4), h.X(bx - ux * 2.4), h.Z(bz - uz * 2.4), gap); };
    br('A', 'B'); br('A', 'E'); br('B', 'C'); br('C', 'D'); br('E', 'F'); br('F', 'G');
    br('G', 'H', 0.62); // the old east bridge to the Heartwood has fallen (too wide to jump)
    // Heartwood branch-bridge (D-H): a drawbridge hinged at the Heartwood, raised until the root-bell lever is pulled
    {
      const [dx, dz] = T.D, [hx, hz] = T.H, L = Math.hypot(dx - hx, dz - hz), ux = (dx - hx) / L, uz = (dz - hz) / L, Ld = L - 4.8;
      const piv = new THREE.Group(); piv.position.set(h.X(hx + ux * 2.4), PLAT - 0.12, h.Z(hz + uz * 2.4)); piv.rotation.y = Math.atan2(ux, uz); h.add(piv);
      const deck = new THREE.Mesh(K.boxGeo(1.7, 0.25, Ld), K.mat.wood); deck.position.set(0, 0, Ld / 2); deck.castShadow = true; deck.receiveShadow = true; piv.add(deck);
      for (const s of [-1, 1]) { const r = new THREE.Mesh(K.BOXG, new THREE.MeshStandardMaterial({ color: 0x7ffff0, emissive: 0x3fe0c8, emissiveIntensity: 1.2 })); r.scale.set(0.07, 0.07, Ld); r.position.set(s * 0.85, 0.95, Ld / 2); piv.add(r);
        for (let i = 1; i < 8; i++) { const p = new THREE.Mesh(K.BOXG, K.mat.wood); p.scale.set(0.08, 0.95, 0.08); p.position.set(s * 0.85, 0.5, Ld * i / 8); piv.add(p); } }
      const mid = [hx + ux * (2.4 + Ld / 2), hz + uz * (2.4 + Ld / 2)];
      const dbYaw = Math.atan2(ux, uz), dbC = Math.cos(dbYaw), dbS = Math.sin(dbYaw);
      const b = h.col(mid[0], PLAT - 0.25, mid[1], 1.7, 0.25, Ld, dbYaw, { thin: true, occlude: false, surface: 'wood' });
      const dbLipL = h.col(mid[0] - dbC * 0.9, PLAT, mid[1] + dbS * 0.9, 0.14, 0.3, Math.max(0.5, Ld - 1.0), dbYaw, { thin: true, lip: true, occlude: false, surface: 'wood' });
      const dbLipR = h.col(mid[0] + dbC * 0.9, PLAT, mid[1] - dbS * 0.9, 0.14, 0.3, Math.max(0.5, Ld - 1.0), dbYaw, { thin: true, lip: true, occlude: false, surface: 'wood' });
      const swDeck = switchable(b), swLipL = switchable(dbLipL), swLipR = switchable(dbLipR);
      w.drawbridge = { piv, on: v => { swDeck(v); swLipL(v); swLipR(v); }, ang: -1.25 };
      piv.rotation.x = -1.25;
    }
    // root-bell lever on the far north-east tree (G)
    w.lever = lever(K, h, T.G[0] + 2.35, PLAT, T.G[1] + 2.35, Math.PI * 0.75);
    w.inter.push({ pos: h.v(T.G[0] + 2.35, PLAT, T.G[1] + 2.35), r: 2.0, sfx: 'lever',
      nudgePos: h.v((T.D[0] + T.H[0]) / 2, PLAT + 1, (T.D[1] + T.H[1]) / 2),
      label: () => w.sw[0] ? 'lift the root-bell lever (raise the Heartwood bridge)' : 'pull the root-bell lever',
      use: () => { w.sw[0] ^= 1; }, say: () => w.sw[0] ? 'A deep bell tolls. Far to the west, the Heartwood lowers its branch-bridge to the western bough.' : 'The Heartwood\'s branch-bridge creaks back up.' });
    // the Elder wall: colossal dark trees + hanging moss, one big light-blocker
    {
      const wood = [], leaves = [];
      for (let k = 0; k < 7; k++) {
        const z = WALL.z0 + 4 + k * 9.3, pts = [];
        for (let j = 0; j <= 8; j++) pts.push(new V3(j > 1 ? K.rr(-0.6, 0.6) : 0, -0.5 + j * 6.4, z + (j > 1 ? K.rr(-0.6, 0.6) : 0)));
        wood.push(K.taperTube(pts, 3.1, 1.3, 14, 16, 0x3a2f2a, true));
        K.fillCanopy(leaves, new V3(0, 46, z), 6.5, 18, 300, 4.6, [new THREE.Color(0.32, 0.45, 0.38), new THREE.Color(0.25, 0.38, 0.36), new THREE.Color(0.38, 0.5, 0.34)]);
      }
      const wm = new THREE.Mesh(K.mergeGeos(wood), K.mat.bark); wm.position.set(h.X(0), 0, h.Z(0)); wm.castShadow = wm.receiveShadow = true; h.add(wm);
      const lm = new THREE.Mesh(K.mergeGeos(leaves), K.leafD.m); lm.customDepthMaterial = K.leafD.d; lm.position.set(h.X(0), 0, h.Z(0)); lm.castShadow = true; h.add(lm);
      // moss curtains between the trunks (visual stand-in for the occluder below the crowns)
      const mossG = new THREE.BoxGeometry(1, 1, 1), mossM = new THREE.MeshStandardMaterial({ color: 0x35553a, roughness: 1, emissive: 0x06120a });
      const n = 900, im = new THREE.InstancedMesh(mossG, mossM, n), d = new THREE.Object3D();
      for (let i = 0; i < n; i++) { const z = K.rr(WALL.z0, WALL.z1), x = K.rr(-2.6, 2.6), len = K.rr(8, 24), top = K.rr(28, 33); d.position.set(h.X(x), top - len / 2, h.Z(z)); d.scale.set(K.rr(0.15, 0.4), len, K.rr(0.5, 1.4)); d.rotation.set(0, K.rr(-0.3, 0.3), 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
      im.castShadow = true; h.add(im);
      // two colossal boughs arch out from the Elders, high over the east and west bridges: they hold the noon sun off
      // both routes, so the east bridges are only lit in the morning and the west bridges only in the afternoon
      const bw = [], bl = [];
      for (const sd of [-1, 1]) {
        for (let k = 0; k < 4; k++) { const z0 = -4 + k * 13; bw.push(K.taperTube([new V3(sd * 1.5, 22 + k, z0 + 4), new V3(sd * 7, 30, z0 + 2), new V3(sd * 15, 33, z0), new V3(sd * 21, 31, z0 - 2)], 1.1, 0.35, 8, 10, 0x3a2f2a, true)); }
        K.fillCanopy(bl, new V3(sd * 15.5, 32, 16), 7, 5.5, 520, 4.4, [new THREE.Color(0.3, 0.44, 0.36), new THREE.Color(0.24, 0.36, 0.33)]);
        h.occBox(sd * 15.5, 27, 16, 11, 10, 48, 0.05);
      }
      const bm = new THREE.Mesh(K.mergeGeos(bw), K.mat.bark); bm.position.set(h.X(0), 0, h.Z(0)); bm.castShadow = true; h.add(bm);
      const blm = new THREE.Mesh(K.mergeGeos(bl), K.leafD.m); blm.customDepthMaterial = K.leafD.d; blm.position.set(h.X(0), 0, h.Z(0)); blm.castShadow = true; h.add(blm);
      h.col(0, 0, (WALL.z0 + WALL.z1) / 2, 6.4, WALL.top, WALL.z1 - WALL.z0, 0, { occlude: false });
      h.occBox(0, 5, (WALL.z0 + WALL.z1) / 2, WALL.x1 - WALL.x0, WALL.top - 5, WALL.z1 - WALL.z0, 0);
      if (K.lib?.has('Tree_Elder_A')) {
        const names = ['Tree_Elder_A', 'Tree_Elder_B', 'Tree_Elder_C'].filter(n => K.lib.has(n));
        for (let k = 0; k < 7; k++) {
          const z = WALL.z0 + 4 + k * 9.3, nm = names[k % names.length], s = 2.6 + (k % 3) * 0.13;
          K.artInst(K.quality === 'low' && K.lib.has(nm + '_LOD1') ? nm + '_LOD1' : nm, { x: h.X(0), y: 0, z: h.Z(z), yaw: k * 0.4, s }, { lod1: nm + '_LOD1', lodDist: 80 });
        }
      }
    }
    // fern sea over the floor: everything below ~3.3 m is gloom
    {
      const ft = K.canvasTex(256, (g, s) => {
        g.clearRect(0, 0, s, s);
        for (let f = 0; f < 3; f++) { const cx = s * (0.2 + f * 0.3); g.strokeStyle = '#2d6a3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, s); g.quadraticCurveTo(cx + 10, s * 0.5, cx + 18, 4); g.stroke();
          for (let i = 0; i < 18; i++) { const t = i / 18, y = s - t * s * 0.95, x = cx + t * 16; g.fillStyle = `rgba(${40 + i * 3},${110 + i * 4},${60 + i * 2},1)`; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * 16 * (1 - t * 0.6), y, 18 * (1 - t * 0.6), 5, sd * 0.5, 0, 6.28); g.fill(); } } }
      }, 1, true);
      const fm = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, color: 0x9fd0a8 });
      const fg = new THREE.PlaneGeometry(4.5, 3.2); fg.translate(0, 1.6, 0);
      const n = 1300, im = new THREE.InstancedMesh(fg, fm, n), d = new THREE.Object3D(); let k = 0;
      while (k < n) { const x = K.rr(-40, 40), z = K.rr(-30, 88); if (x > WALL.x0 - 0.5 && x < WALL.x1 + 0.5 && z > WALL.z0 && z < WALL.z1) continue;
        d.position.set(h.X(x), 0, h.Z(z)); d.rotation.set(K.rr(-0.5, 0.5), K.rand() * 6.28, K.rr(-0.25, 0.25)); d.scale.setScalar(K.rr(0.8, 1.25)); d.updateMatrix(); im.setMatrixAt(k++, d.matrix); }
      im.castShadow = true; im.receiveShadow = true; h.add(im);
      h.occBox(0, 3.0, 29, 84, 0.4, 124, 0.08);
      for (let i = 0; i < 60; i++) K.shrooms(h.X(K.rr(-38, 38)), h.Z(K.rr(-28, 86)), 3);
      if (K.lib) {
        const flora = ['Fern', 'Bush', 'Mushroom_Shelf'].filter(n => K.lib.has(n));
        const rocks = ['Rock_A', 'Rock_B', 'Rock_C'].filter(n => K.lib.has(n));
        // v6.4: place rock colliders before quality-dependent decorative flora so colliders & RNG match on every quality
        const rockSpec = { Rock_A: [1.45, 2.1], Rock_B: [1.3, 1.85], Rock_C: [1.55, 2.2] };
        const fixedRocks = [
          { nm: 'Rock_C', x: -3, z: -9, yaw: 1.1, sx: 0.72, sy: 0.78, sz: 0.72, r: 1.15, h: 1.8 },    // world (997, -9)
          { nm: 'Rock_A', x: -18, z: 48.5, yaw: 2.4, sx: 0.95, sy: 0.58, sz: 0.95, r: 1.45, h: 1.3 }, // world (982, 48.5)
        ];
        for (const rk of fixedRocks) {
          if (K.lib.has(rk.nm)) K.artInst(rk.nm, { x: h.X(rk.x), y: 0, z: h.Z(rk.z), yaw: rk.yaw, sx: rk.sx, sy: rk.sy, sz: rk.sz }, { cast: true });
          h.cyl(rk.x, rk.z, rk.r, 0, rk.h);
        }
        const trunkPts = Object.values(T);
        for (let i = 0; i < 10 && rocks.length; i++) {
          const rx = K.rr(-36, 36), rz = K.rr(-26, 84), yaw = K.rand() * 6, s = K.rr(0.4, 0.8);
          if (rx > WALL.x0 - 2 && rx < WALL.x1 + 2 && rz > WALL.z0 - 2 && rz < WALL.z1 + 2) continue;
          if (trunkPts.some(([tx, tz]) => Math.hypot(rx - tx, rz - tz) < 3.6)) continue;
          if (fixedRocks.some(rk => Math.hypot(rx - rk.x, rz - rk.z) < 3.2)) continue;
          const rn = rocks[i % rocks.length], [rkR, rkH] = rockSpec[rn];
          K.artInst(rn, { x: h.X(rx), y: 0, z: h.Z(rz), yaw, s }, { cast: true });
          h.cyl(rx, rz, s * rkR, 0, s * rkH);
        }
        const n = K.quality === 'low' ? 20 : 50;
        for (let i = 0; i < 50 && flora.length; i++) {
          const x = K.rr(-38, 38), z = K.rr(-28, 86);
          const fnm = flora[Math.floor(K.rand() * flora.length)];
          const isShelf = fnm === 'Mushroom_Shelf';
          const yaw = K.rand() * 6.28, s = isShelf ? K.rr(0.65, 0.95) : K.rr(0.8, 1.2);
          if (i >= n) continue;
          if (x > WALL.x0 - 0.5 && x < WALL.x1 + 0.5 && z > WALL.z0 && z < WALL.z1) continue;
          K.artInst(fnm, { x: h.X(x), y: isShelf ? -0.08 : 0, z: h.Z(z), yaw, s }, { cast: false });
        }
      } else {
        h.cyl(-3, -9, 1.15, 0, 1.8);
        h.cyl(-18, 48.5, 1.45, 0, 1.3);
      }
    }
    // perimeter wood
    for (let a = 0; a < 6.28; a += 0.09) { const x = Math.cos(a) * 58, z = 29 + Math.sin(a) * 76; K.oakTree(h.X(x + K.rr(-3, 3)), h.Z(z + K.rr(-3, 3)), K.rr(1.4, 1.9), false, true); }
    // lamps: on the start tree and on the east middle tree
    h.lamp(T.A[0] - 2.1, PLAT, T.A[1] - 2.1, 'post', 'Rootlamp', [0.2, 1.6]);
    h.lamp(T.F[0] + 2.1, PLAT, T.F[1] - 2.1, 'post', 'East Bough Lantern', [-0.2, 1.6]);
    // goal: the Heartbloom
    {
      const g = new THREE.Group(); g.position.set(h.X(T.H[0]), PLAT, h.Z(T.H[1] - 2.0)); h.add(g);
      const pm = new THREE.MeshStandardMaterial({ color: 0xffd6ec, emissive: 0xff70b0, emissiveIntensity: 1.6, side: THREE.DoubleSide, roughness: 0.5 });
      for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), pm); p.scale.set(0.45, 0.12, 1); const a = i * Math.PI / 4; p.position.set(Math.cos(a) * 0.55, 0.9, Math.sin(a) * 0.55); p.rotation.y = -a + Math.PI / 2; p.rotation.x = 0.5; g.add(p); }
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xffd040, emissiveIntensity: 3 })); core.position.y = 1.0; g.add(core);
      const L = new THREE.PointLight(0xffb0d8, 14, 12, 1.6); L.position.y = 1.4; g.add(L); g.add(glowSprite(K, 0xffc0e0, 4)).position.y = 1.0;
      w.bloom = g;
    }
    w.goal = { x: h.X(T.H[0]), y: PLAT, z: h.Z(T.H[1]), r: 3.3 };
    // C-P3: walkable floor briar perimeter (y=0..4.5, below PLAT, no occluder) + climbable root ladders within 8 m of every floor spot
    {
      const FLOOR_POLY = [
        [-5, -19], [5, -19],
        [21, 5], [21, 53],
        [8, 64.5], [-8, 64.5],
        [-21, 53], [-21, 5],
      ];
      w.floorPoly = FLOOR_POLY;
      const briarGeos = [];
      for (let i = 0; i < FLOOR_POLY.length; i++) {
        const [ax, az] = FLOOR_POLY[i], [bx, bz] = FLOOR_POLY[(i + 1) % FLOOR_POLY.length];
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
        let nx = dz / L, nz = -dx / L;
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        if (nx * mx + nz * (mz - 22) < 0) { nx = -nx; nz = -nz; }
        h.col(mx + nx * 0.5, 0, mz + nz * 0.5, 1.0, 4.5, L + 0.8, yaw, { occlude: false });
        const bg = K.boxGeo(0.7, 1.2, L + 0.4, 2);
        bg.rotateY(yaw);
        bg.translate(h.X(mx + nx * 0.35), 0.6, h.Z(mz + nz * 0.35));
        briarGeos.push(bg);
      }
      const briarM = new THREE.MeshStandardMaterial({ color: 0x263428, roughness: 0.95, map: K.tex.bark });
      const briarMesh = new THREE.Mesh(K.mergeGeos(briarGeos), briarM); briarMesh.receiveShadow = true; h.add(briarMesh);

      const ROOT_LADDERS = [
        { name: 'L_AB1', x: -5.6, z: -7 },
        { name: 'L_AB2', x: -11.2, z: 0 },
        { name: 'L_AE1', x: 5.6, z: -7 },
        { name: 'L_AE2', x: 11.2, z: 0 },
        { name: 'L_BC', x: -16, z: 16.5 },
        { name: 'L_CD', x: -16, z: 39 },
        { name: 'L_EF', x: 16, z: 16.5 },
        { name: 'L_FG', x: 16, z: 39 },
        { name: 'L_W1', x: -8.5, z: 6, from: [-16, 6] },
        { name: 'L_W2', x: -8.5, z: 16.5, from: [-16, 16.5] },
        { name: 'L_W3', x: -8.5, z: 28, from: [-16, 28] },
        { name: 'L_W4', x: -8.5, z: 39, from: [-16, 39] },
        { name: 'L_W5', x: -8.5, z: 50, from: [-16, 50] },
        { name: 'L_E1', x: 8.5, z: 6, from: [16, 6] },
        { name: 'L_E2', x: 8.5, z: 16.5, from: [16, 16.5] },
        { name: 'L_E3', x: 8.5, z: 28, from: [16, 28] },
        { name: 'L_E4', x: 8.5, z: 39, from: [16, 39] },
        { name: 'L_E5', x: 8.5, z: 50, from: [16, 50] },
        { name: 'L_DN', x: -5.5, z: 59, from: [-8.5, 50] },
        { name: 'L_GN', x: 5.5, z: 59, from: [8.5, 50] },
        { name: 'L_DNW', x: -15.5, z: 56, from: [-16, 50] },
        { name: 'L_GNE', x: 15.5, z: 56, from: [16, 50] },
      ];
      w.rootLadders = ROOT_LADDERS.map(l => ({ name: l.name, x: h.X(l.x), z: h.Z(l.z) }));
      const rootGeos = [], vineGeos = [], spurGeos = [], vineArtCurves = [];
      for (const rl of ROOT_LADDERS) {
        // Climbable cylinder: stops blocking above PLAT so Foto steps cleanly onto the bough landing at y=PLAT
        h.cyl(rl.x, rl.z, 0.55, 0, PLAT + 0.2, { climb: true, climbTop: PLAT + 0.45 });
        // Landing pad at bough/bridge height (no occluder so light rules stay unchanged)
        h.col(rl.x, PLAT - 0.25, rl.z, 2.4, 0.25, 2.4, 0, { thin: true, occlude: false, surface: 'wood' });
        const padG = K.boxGeo(2.4, 0.22, 2.4, 2); padG.translate(h.X(rl.x), PLAT - 0.11, h.Z(rl.z)); spurGeos.push(padG);
        if (rl.from) {
          const [fx, fz] = rl.from, dx = rl.x - fx, dz = rl.z - fz, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
          const mx = (fx + rl.x) * 0.5, mz = (fz + rl.z) * 0.5;
          h.col(mx, PLAT - 0.25, mz, 1.8, 0.25, L, yaw, { thin: true, occlude: false, surface: 'wood' });
          const sg = K.boxGeo(1.8, 0.22, L, 2); sg.rotateY(yaw); sg.translate(h.X(mx), PLAT - 0.11, h.Z(mz)); spurGeos.push(sg);
        }
        // Visual root column + glowing climb vine spiral
        const rg = new THREE.CylinderGeometry(0.32, 0.48, PLAT, 7); rg.translate(h.X(rl.x), PLAT * 0.5, h.Z(rl.z)); rootGeos.push(rg);
        const vp = [];
        for (let i = 0; i <= 26; i++) {
          const u = i / 26, a = u * Math.PI * 6, rad = 0.54 - u * 0.06;
          vp.push(new V3(h.X(rl.x) + Math.cos(a) * rad, 0.15 + u * (PLAT - 0.1), h.Z(rl.z) + Math.sin(a) * rad));
        }
        vineGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vp), 36, 0.065, 5, false));
        if (K.vines) vineArtCurves.push(K.vines.spiral(new V3(h.X(rl.x), 0, h.Z(rl.z)), 0.56, PLAT, 2.4));
      }
      const rootM = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.95, map: K.tex.bark });
      const rm = new THREE.Mesh(K.mergeGeos(rootGeos), rootM); rm.receiveShadow = true; h.add(rm);
      const vm = new THREE.Mesh(K.mergeGeos(vineGeos), K.mat.vine); h.add(vm);
      const sm = new THREE.Mesh(K.mergeGeos(spurGeos), K.mat.wood); sm.receiveShadow = true; h.add(sm);
      if (K.vines && vineArtCurves.length) h.add(K.vines.build(vineArtCurves, { seed: 47, radius: 0.055, leafEvery: 0.6, leafSize: 0.32, flowers: 0.08 }));

      // C-P2(b): 0.3 m high lip colliders (thin box, no occluder, surface 'wood') along Canopy platform & bridge edges
      const lipGeos = [];
      const subtractIntervals = (base, cuts) => {
        let segs = [base];
        for (const [c0, c1] of cuts) {
          const next = [];
          for (const [a, b] of segs) {
            if (c1 <= a || c0 >= b) next.push([a, b]);
            else { if (c0 > a + 0.2) next.push([a, c0]); if (c1 < b - 0.2) next.push([c1, b]); }
          }
          segs = next;
        }
        return segs.filter(([a, b]) => b - a >= 0.25);
      };
      const allBridgePairs = [['A', 'B'], ['A', 'E'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['D', 'H']];
      const platOpenings = {};
      for (const k of 'ABCDEFGH') platOpenings[k] = [];
      for (const [a, b] of allBridgePairs) {
        const [ax, az] = T[a], [bx, bz] = T[b], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
        const scaleA = 2.8 / Math.max(Math.abs(ux), Math.abs(uz));
        platOpenings[a].push([ux * scaleA, uz * scaleA, 1.4]);
        platOpenings[b].push([-ux * scaleA, -uz * scaleA, 1.4]);
      }
      for (const rl of ROOT_LADDERS) {
        if (!rl.from) continue;
        for (const k of 'ABCDEFGH') {
          if (Math.hypot(rl.from[0] - T[k][0], rl.from[1] - T[k][1]) < 0.5) {
            const dx = rl.x - T[k][0], dz = rl.z - T[k][1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
            const sc = 2.8 / Math.max(Math.abs(ux), Math.abs(uz));
            platOpenings[k].push([ux * sc, uz * sc, 1.3]);
          }
        }
      }
      for (const k of 'ABCDEFGH') {
        const [tx, tz] = T[k], ops = platOpenings[k];
        // Horizontal edges (North z=+2.8, South z=-2.8)
        for (const sz of [-1, 1]) {
          const ez = sz * 2.82;
          const cuts = ops.filter(([, oz]) => Math.abs(oz - sz * 2.8) < 0.65).map(([ox, , hw]) => [ox - hw, ox + hw]);
          for (const [x0, x1] of subtractIntervals([-2.8, 2.8], cuts)) {
            const len = x1 - x0, cx = tx + (x0 + x1) * 0.5, cz = tz + ez;
            h.col(cx, PLAT, cz, len, 0.3, 0.14, 0, { thin: true, lip: true, occlude: false, surface: 'wood' });
            const lg = K.boxGeo(len, 0.22, 0.12, 1.5); lg.translate(h.X(cx), PLAT + 0.11, h.Z(cz)); lipGeos.push(lg);
          }
        }
        // Vertical edges (East x=+2.8, West x=-2.8)
        for (const sx of [-1, 1]) {
          const ex = sx * 2.82;
          const cuts = ops.filter(([ox]) => Math.abs(ox - sx * 2.8) < 0.65).map(([, oz, hw]) => [oz - hw, oz + hw]);
          for (const [z0, z1] of subtractIntervals([-2.8, 2.8], cuts)) {
            const len = z1 - z0, cx = tx + ex, cz = tz + (z0 + z1) * 0.5;
            h.col(cx, PLAT, cz, 0.14, 0.3, len, 0, { thin: true, lip: true, occlude: false, surface: 'wood' });
            const lg = K.boxGeo(0.12, 0.22, len, 1.5); lg.translate(h.X(cx), PLAT + 0.11, h.Z(cz)); lipGeos.push(lg);
          }
        }
      }
      if (lipGeos.length) {
        const lm = new THREE.Mesh(K.mergeGeos(lipGeos), K.mat.darkwood); lm.receiveShadow = true; h.add(lm);
      }
      // Static bridge side lips (0.3 m high, leaving openings at platforms and root-ladder landings)
      const addBridgeLips = (ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, yaw = Math.atan2(dx, dz);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const cuts = [];
        for (const k of 'ABCDEFGH') {
          const [tx, tz] = T[k];
          for (let d = 0; d <= L; d += 0.5) {
            const px = ax + ux * d, pz = az + uz * d;
            if (Math.abs(px - tx) <= 2.9 && Math.abs(pz - tz) <= 2.9) cuts.push([d - 0.5, d + 0.5]);
          }
        }
        for (const rl of ROOT_LADDERS) {
          const t = (rl.x - ax) * ux + (rl.z - az) * uz;
          const perp = Math.abs((rl.x - ax) * (-uz) + (rl.z - az) * ux);
          if (perp < 2.2 && t >= -1.5 && t <= L + 1.5) cuts.push([t - 1.55, t + 1.55]);
        }
        for (const [d0, d1] of subtractIntervals([0, L], cuts)) {
          const segL = d1 - d0, dm = (d0 + d1) * 0.5;
          const mx = ax + ux * dm, mz = az + uz * dm;
          for (const side of [-1, 1]) {
            h.col(mx + c * side * 0.9, PLAT, mz - s * side * 0.9, 0.14, 0.3, segL, yaw, { thin: true, lip: true, occlude: false, surface: 'wood' });
          }
        }
      };
      for (const [a, b] of [['A', 'B'], ['A', 'E'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G']]) {
        const [ax, az] = T[a], [bx, bz] = T[b], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
        addBridgeLips(ax + ux * 2.4, az + uz * 2.4, bx - ux * 2.4, bz - uz * 2.4);
      }
      { // Broken bridge G-H stubs (lips on sides only, broken ends stay open)
        const [ax, az] = T.G, [bx, bz] = T.H, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
        const x1 = ax + ux * 2.4, z1 = az + uz * 2.4, x2 = bx - ux * 2.4, z2 = bz - uz * 2.4;
        const g0 = 0.5 - 0.62 / 2, g1 = 0.5 + 0.62 / 2;
        addBridgeLips(x1, z1, x1 + (x2 - x1) * g0, z1 + (z2 - z1) * g0);
        addBridgeLips(x1 + (x2 - x1) * g1, z1 + (z2 - z1) * g1, x2, z2);
      }
      // Bough spur & root-ladder landing pad 0.3 m lips (leave connected spur/bridge sides open; climbing clears entry lip)
      for (const rl of ROOT_LADDERS) {
        if (!rl.from) continue;
        const [fx, fz] = rl.from, dx = rl.x - fx, dz = rl.z - fz, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, yaw = Math.atan2(dx, dz);
        const c = Math.cos(yaw), s = Math.sin(yaw);
        // Spur side lips (trimmed away from parent platform/bridge and landing pad)
        const trim0 = 1.6, trim1 = 1.25;
        if (L > trim0 + trim1 + 0.4) {
          const segL = L - trim0 - trim1, dm = trim0 + segL * 0.5;
          const mx = fx + ux * dm, mz = fz + uz * dm;
          for (const side of [-1, 1]) {
            h.col(mx + c * side * 0.92, PLAT, mz - s * side * 0.92, 0.14, 0.3, segL, yaw, { thin: true, lip: true, occlude: false, surface: 'wood' });
          }
        }
        // Landing pad outer edges (skip any edge where an incoming/outgoing spur exits)
        const exits = [[-ux, -uz]];
        for (const rl2 of ROOT_LADDERS) {
          if (rl2.from && Math.hypot(rl2.from[0] - rl.x, rl2.from[1] - rl.z) < 0.5) {
            const ex = rl2.x - rl.x, ez = rl2.z - rl.z, eL = Math.hypot(ex, ez) || 1;
            exits.push([ex / eL, ez / eL]);
          }
        }
        const padEdges = [
          { nx: 0, nz: 1, cx: rl.x, cz: rl.z + 1.22, w: 2.4, d: 0.14 },
          { nx: 0, nz: -1, cx: rl.x, cz: rl.z - 1.22, w: 2.4, d: 0.14 },
          { nx: 1, nz: 0, cx: rl.x + 1.22, cz: rl.z, w: 0.14, d: 2.4 },
          { nx: -1, nz: 0, cx: rl.x - 1.22, cz: rl.z, w: 0.14, d: 2.4 },
        ];
        for (const pe of padEdges) {
          if (exits.some(([ex, ez]) => ex * pe.nx + ez * pe.nz > 0.5)) continue;
          h.col(pe.cx, PLAT, pe.cz, pe.w, 0.3, pe.d, 0, { thin: true, lip: true, occlude: false, surface: 'wood' });
        }
      }
    }
    w.nav = buildNavL1(K, h, w);
  };
  def.reset = (w) => { w.sw = def.swInit(); w.hintD = false; w.hintG = false; def.apply(w, null, 0, true); w.drawbridge.piv.rotation.x = w.drawbridge.ang; w.lever.set(false); };
  def.apply = (w, K, t, instant, sw = w.sw) => { w.drawbridge.on(!!sw[0]); };
  def.tick = (w, K, dt, t) => {
    def.apply(w, K, t, false);
    const db = w.drawbridge, tgt = w.sw[0] ? 0 : db.ang; db.piv.rotation.x += (tgt - db.piv.rotation.x) * Math.min(1, dt * 1.6);
    w.lever.set(!!w.sw[0]); w.lever.tick(dt);
    w.bloom.rotation.y += dt * 0.5;
    const P = K.P;
    if (!w.hintD && !w.sw[0] && Math.hypot(P.pos.x - (OX + T.D[0]), P.pos.z - (OZ + T.D[1])) < 4 && P.pos.y > 6) { w.hintD = true; K.flashHint('The Heartwood\'s branch-bridge is raised. Its root-bell lever hangs on the far north-east tree.', 5); }
    if (!w.hintG && Math.hypot(P.pos.x - (OX + T.G[0]), P.pos.z - (OZ + T.G[1])) < 4 && P.pos.y > 6) { w.hintG = true; K.flashHint(`The old east bridge has fallen. The root-bell lever is here (${K.ctl?.touch ? 'tap Use' : 'F'}).`, 4); }
  };
  function buildNavL1(K, h, w) {
    const PLAT = K.PLAT, nodes = [], edges = [], id = {};
    const N = (name, x, y, z, extra = {}) => { id[name] = nodes.length; nodes.push({ name, p: [h.X(x), y, h.Z(z)], ...extra }); return id[name]; };
    const E = (a, b, kind = 'walk', extra = {}) => edges.push({ a: id[a], b: id[b], kind, ...extra });
    // C-P2(a): Canopy wait nodes sit >= 1.5 m inside the 5.6x5.6 platform edges (hw=2.8 -> 2.8 - 1.25 = 1.55 m; 2.8 - 1.28 = 1.52 m)
    const CORN = [[1.25, 1.25], [-1.25, 1.25], [-1.25, -1.25], [1.25, -1.25]];
    for (const k of 'ABCDEFGH') { CORN.forEach(([dx, dz], i) => N(`${k}c${i}`, T[k][0] + dx, PLAT, T[k][1] + dz)); for (let i = 0; i < 4; i++) E(`${k}c${i}`, `${k}c${(i + 1) % 4}`); }
    const end = (a, b) => { const [ax, az] = T[a], [bx, bz] = T[b], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; const nm = `${a}>${b}`; N(nm, ax + ux * 2.6, PLAT, az + uz * 2.6, { noWait: true });
      CORN.forEach(([dx, dz], i) => { if (dx * ux + dz * uz > 0.5) E(nm, `${a}c${i}`); }); return nm; };
    const link = (a, b, extra) => { const e1 = end(a, b), e2 = end(b, a); E(e1, e2, 'walk', extra); };
    link('A', 'B'); link('A', 'E'); link('B', 'C'); link('C', 'D'); link('E', 'F'); link('F', 'G');
    link('D', 'H', { gate: (w2, sw) => !!sw[0], gateName: 'Heartwood branch-bridge' });
    N('start', T.A[0] + 2.7, PLAT, T.A[1] + 1.8, { noWait: true }); E('start', 'Ac0'); E('start', 'Ac1');
    nodes[id.Gc0].act = { sw: 0, kind: 'toggle', label: 'pull the root-bell lever' };
    // the floor: climb up any vined trunk (from its south side), drop off any platform corner; walk around the Elder wall
    const floorNodes = [];
    for (const k of 'ABCDEFG') {
      N(`${k}base`, T[k][0], 0, T[k][1] - 1.75); N(`${k}top`, T[k][0], PLAT + 0.15, T[k][1] - 1.75, { noWait: true });
      E(`${k}base`, `${k}top`, 'climb', { one: true, trunk: [h.X(T[k][0]), h.Z(T[k][1])] }); E(`${k}top`, `${k}c2`, 'walk', { one: true }); E(`${k}top`, `${k}c3`, 'walk', { one: true });
      floorNodes.push(`${k}base`);
      for (let i = 0; i < 4; i++) { const [dx, dz] = CORN[i]; const o = `${k}o${i}`, f = `${k}f${i}`; N(o, T[k][0] + Math.sign(dx) * 1.28, PLAT, T[k][1] + Math.sign(dz) * 1.28); N(f, T[k][0] + Math.sign(dx) * 3.4, 0, T[k][1] + Math.sign(dz) * 3.4);
        E(`${k}c${i}`, o, 'walk', { one: true }); E(o, f, 'drop', { one: true }); E(f, `${k}base`); floorNodes.push(f); }
    }
    for (const [nm, x, z] of [['n1', -7, 63], ['n2', 7, 63], ['s1', -7, -9], ['s2', 7, -9], ['hb', 0, 64]]) { N(nm, x, 0, z); floorNodes.push(nm); }
    for (let i = 0; i < floorNodes.length; i++) for (let j = i + 1; j < floorNodes.length; j++) {
      const a = nodes[id[floorNodes[i]]].p, b = nodes[id[floorNodes[j]]].p; const L = Math.hypot(a[0] - b[0], a[2] - b[2]);
      if (L > 30 || L < 0.5) continue;
      if (segRectHit(a[0] - OX, a[2] - OZ, b[0] - OX, b[2] - OZ, WALL.x0 - 0.7, WALL.x1 + 0.7, WALL.z0 - 0.7, WALL.z1 + 0.7)) continue;
      let blocked = false; for (const k of 'ABCDEFGH') { const cx = T[k][0] + OX, cz = T[k][1] + OZ; // keep floor lines off the trunks
        const dx = b[0] - a[0], dz = b[2] - a[2], tt = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cz - a[2]) * dz) / (dx * dx + dz * dz))); if (Math.hypot(a[0] + dx * tt - cx, a[2] + dz * tt - cz) < 1.5) blocked = true; }
      if (!blocked) E(floorNodes[i], floorNodes[j]);
    }
    return { nodes, edges, start: id.start, goal: id['H>D'], id };
  }
  return def;
})();
function K_PLAT() { return 7.4; }

// =====================================================================================================================
// Level 2: Prism Hollow. A dark crystal cavern under a thick rock roof. Sun only enters through skylight wells; a
// sun-eye crystal catches it, and turnable prisms send the beam down the tunnels. A beam is light to walk in, and a
// sun-lock it strikes opens the crystal door to the heart chamber, only while the beam holds.
// =====================================================================================================================
const L2 = (() => {
  const OX = 2000, OZ = 0, CELL = 5, WALLH = 7, ROOF = [7, 12];
  const MAP = [   // north at the top; x grows to the east
    '###########',
    '###GGGGG###',
    '###GGGGG###',
    '#####D#####',
    '#.....#####',
    '#.#########',
    '#.#########',
    '#.#########',
    '#.#########',
    '#....P...R#',
    '#####.#####',
    '#L...K..###',
    '#S......###',
    '###########',
  ];
  const ROWS = MAP.slice().reverse(), NX = ROWS[0].length, NZ = ROWS.length;
  const at = (x, z) => (x < 0 || z < 0 || x >= NX || z >= NZ) ? '#' : ROWS[z][x];
  const find = ch => { for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (ROWS[z][x] === ch) return [x, z]; return null; };
  const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
  const HOLES = [[4, 1], [5, 1], [6, 1], [1, 6], [3, 11], [4, 11], [5, 11], [6, 11], [7, 11]]; // open roof cells (skylight wells)
  const Kc = find('K'), Pc = find('P'), Rc = find('R'), Dc = find('D'), Sc = find('S'), Lc = find('L');
  const def = {
    id: 'prism-hollow', name: 'Prism Hollow', sub: 'A crystal cavern where sunbeams are bent by turning prisms',
    goalName: 'Heart Prism',
    intro: 'The tunnels are pitch dark. Sun enters only through <b>skylight wells</b>. The <b>sun-eye</b> crystal catches it when the sun stands high enough, and <b>prisms</b> turn its beam (F). Glowing moss dimly lights the entry hall. A beam is light you can walk in, and a <b>sun-lock</b> it strikes opens the crystal door, but only while the beam holds. One beam cannot do everything: watch where the well-light falls, and when.',
    outro: 'The Heart Prism blazes with captured sunlight.',
    day: 160, night: 40, startF: 0.12, rules: { shade: 8, night: 8, dapple: 3, sun: 30 },
    theme: { skyTop: 0x3a4a8a, skyHor: 0xa9b8e8, skyMix: 0.5, fog: 0x1a1430, fogMix: 0.85, fogNear: 16, fogFar: 85, hemi: 0.5, sun: 1.15 },
    marks: [],
    start: [OX + cx(Sc[0]) + 1.2, 0, OZ + cz(Sc[1]), Math.PI / 2],
    bounds: [OX + 0.5, OX + NX * CELL - 0.5, OZ + 0.5, OZ + NZ * CELL - 0.5],
    swInit: () => [3, 0],   // sun-eye faces west, prism faces north
    swAffectsLight: true,
  };
  def.build = (K, w) => {
    const h = helpers(K, OX, OZ), { THREE } = K;
    w.bounds = def.bounds;
    // v6.3: default stone; entry-hall glowing moss -> 'moss'; inner crystal-tiled walkable floor -> 'crystal'
    w.floorSurface = 'stone';
    w.surfaceAt = (x, y, z) => {
      if (y > 0.5) return 'stone';
      const px = x - OX, pz = z - OZ;
      const gx = Math.floor(px / CELL), gz = Math.floor(pz / CELL);
      if (at(gx, gz) === '#') return 'stone';
      if (pz >= CELL && pz < 3 * CELL && px >= CELL && px < 8 * CELL) return 'moss';
      if (gz >= 3) return 'crystal';
      return 'stone';
    };
    // floor + walls + roof
    const rockM = new THREE.MeshStandardMaterial({ color: 0x4a4560, roughness: 0.95, map: K.tex.cloudRock, normalMap: K.tex.cloudRockN, emissive: 0x2a2048, emissiveIntensity: 0.9 });
    if (K.vines) K.vines.mossify(rockM, 0.35);
    const FS = Math.max(NX, NZ) * CELL + 40, crysT = K.dreamTex('crystal', FS / 7), crysN = K.dreamNormal('crystal', FS / 7, 4);   // v6.1: crystal floor tiles ~7 m
    const floorM = new THREE.MeshStandardMaterial({ color: 0x3a3a58, roughness: 0.55, metalness: 0.1, map: crysT, normalMap: crysN, emissive: 0x1e1838, emissiveIntensity: 0.9 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(h.X(NX * CELL / 2), 0, h.Z(NZ * CELL / 2)); fl.receiveShadow = true; h.add(fl);
    const wallGeos = [], roofGeos = [];
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      if (at(x, z) !== '#') continue;
      let near = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (at(x + a, z + b) !== '#' && !(x + a < 0 || z + b < 0 || x + a >= NX || z + b >= NZ)) near = true;
      h.col(cx(x), 0, cz(z), CELL, WALLH, CELL, 0, {});
      if (near) { const g = K.boxGeo(CELL, WALLH, CELL, 3); g.translate(h.X(cx(x)), WALLH / 2, h.Z(cz(z))); wallGeos.push(g); }
    }
    const isHole = (x, z) => HOLES.some(([a, b]) => a === x && b === z);
    for (let z = 0; z < NZ; z++) { let x = 0; while (x < NX) { if (isHole(x, z)) { x++; continue; } let x2 = x; while (x2 + 1 < NX && !isHole(x2 + 1, z)) x2++;
      const wdt = (x2 - x + 1) * CELL, mx = (x * CELL + (x2 + 1) * CELL) / 2; h.occBox(mx, ROOF[0], cz(z), wdt, ROOF[1] - ROOF[0], CELL, 0);
      const g = K.boxGeo(wdt, ROOF[1] - ROOF[0], CELL, 3); g.translate(h.X(mx), (ROOF[0] + ROOF[1]) / 2, h.Z(cz(z))); roofGeos.push(g); x = x2 + 1; } }
    // walls block light too: h.col above already registers each wall cell as an occluder (review #9: no duplicate pass)
    const wm = new THREE.Mesh(K.mergeGeos(wallGeos), rockM); wm.castShadow = wm.receiveShadow = true; h.add(wm);
    const rm = new THREE.Mesh(K.mergeGeos(roofGeos), rockM); rm.castShadow = rm.receiveShadow = true; h.add(rm);
    // outer mesa skin so the cavern reads as a hill from inside the wells
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(60, 75, 14, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a5f7a, roughness: 1, side: THREE.DoubleSide, map: K.tex.stone }));
    mesa.position.set(h.X(NX * CELL / 2), 5, h.Z(NZ * CELL / 2)); h.add(mesa);
    // crystal clusters (decor + soft glow)
    const cg = []; const cm = new THREE.MeshStandardMaterial({ color: 0xb8a8ff, emissive: 0x6a40ff, emissiveIntensity: 1.3, roughness: 0.2, metalness: 0.1, flatShading: true });
    const packCrystals = ['Crystal_Cluster_A', 'Crystal_Cluster_B', 'Crystal_Cluster_C'].filter(n => K.lib?.has(n));
    const tints = [0xb8a8ff, 0x88e0e8, 0xf0a0c0];
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { if (at(x, z) === '#' || at(x, z) === 'D') continue; for (let i = 0; i < 3; i++) { if (K.rand() < 0.35) continue;
      const side = Math.floor(K.rand() * 4), [dx, dz] = DIRS[side]; if (at(x + dx, z + dz) !== '#') continue;
      const px = cx(x) + dx * 2.3 + (dz ? K.rr(-2, 2) : 0), pz = cz(z) + dz * 2.3 + (dx ? K.rr(-2, 2) : 0), s = K.rr(0.3, 0.8);
      if (packCrystals.length) {
        const nm = packCrystals[Math.floor(K.rand() * packCrystals.length)];
        K.artInst(nm, { x: h.X(px), y: 0, z: h.Z(pz), yaw: K.rand() * 6.28, s: s * 1.1, color: tints[Math.floor(K.rand() * 3)] }, { cast: true });
      } else {
        for (let j = 0; j < 4; j++) { const g = new THREE.ConeGeometry(s * 0.3, s * K.rr(1.5, 3), 5); g.rotateZ(K.rr(-0.6, 0.6)); g.rotateX(K.rr(-0.6, 0.6)); g.translate(h.X(px + K.rr(-0.3, 0.3)), s, h.Z(pz + K.rr(-0.3, 0.3))); cg.push(g); }
      }
    } }
    if (cg.length) h.add(new THREE.Mesh(K.mergeGeos(cg), cm));
    { const mg = []; for (let i = 0; i < 40; i++) { const g = new THREE.CircleGeometry(K.rr(0.3, 0.9), 7); g.rotateX(-Math.PI / 2); g.translate(h.X(K.rr(1, 7.8) * CELL), 0.03, h.Z(K.rr(1.05, 2.95) * CELL)); mg.push(g); }
      h.add(new THREE.Mesh(K.mergeGeos(mg), new THREE.MeshStandardMaterial({ color: 0x60ffd0, emissive: 0x30e0b0, emissiveIntensity: 1.4 })));
      for (const x of [2.5, 5.5]) { const L = new THREE.PointLight(0x60ffd0, 4, 14, 1.6); L.position.set(h.X(x * CELL), 2.5, h.Z(2 * CELL)); h.add(L); } }
    for (const [x, z] of [[2, 4], [8, 4], [1, 8], [3, 9], [5, 12]]) { const L = new THREE.PointLight(0x8a70ff, 3, 9, 1.8); L.position.set(h.X(cx(x)), 3, h.Z(cz(z))); h.add(L); }
    // well shafts (visual light columns under the holes when the sun is in them)
    w.wells = [];
    // sun-eye, prism, sun-lock, door
    const mkCrystal = (c, col, big) => {
      const g = new THREE.Group(); g.position.set(h.X(cx(c[0])), 0, h.Z(cz(c[1]))); h.add(g);
      if (K.lib?.has('Prism_Base') && K.lib.has('Prism_Head')) {
        g.add(K.lib.clone('Prism_Base'));
        const headWrap = K.lib.clone('Prism_Head');
        const head = headWrap.getObjectByName('Prism_Head') || headWrap.children[0] || headWrap;
        g.add(headWrap);
        let cr = null; head.traverse(o => { if (!cr && o.isMesh) cr = o; });
        if (cr) { cr.material = cr.material.clone(); cr.material.color.set(col); cr.material.emissive = new THREE.Color(col); cr.material.emissiveIntensity = 0.6; }
        K.colCyl(h.X(cx(c[0])), h.Z(cz(c[1])), 0.7, 0, 1.6);
        return { g, head, cr: cr || head };
      }
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.8, 8), rockM); ped.position.y = 0.4; ped.castShadow = true; g.add(ped);
      const head = new THREE.Group(); head.position.y = 1.35; g.add(head);
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(big ? 0.55 : 0.45, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.15, flatShading: true })); cr.scale.set(1, 1.4, 1); head.add(cr);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: col, emissiveIntensity: 2 })); arrow.rotation.x = Math.PI / 2; arrow.position.z = 0.75; head.add(arrow);
      K.colCyl(h.X(cx(c[0])), h.Z(cz(c[1])), 0.7, 0, 1.6);
      return { g, head, cr };
    };
    w.eye = mkCrystal(Kc, 0xffd27a, true); w.prism = mkCrystal(Pc, 0x9ef7ff, false);
    const traceBeam = (d0, d1, doorOpen) => {
      const segs = []; let hitLock = false, hitPrism = false;
      let x = Kc[0], z = Kc[1], d = d0, guard = 0, sx = cx(x), sz = cz(z);
      while (guard++ < 40) {
        const nx = x + DIRS[d][0], nz = z + DIRS[d][1], c = at(nx, nz);
        if (c === '#' || (c === 'D' && !doorOpen) || c === 'K') { segs.push([sx, sz, cx(x) + DIRS[d][0] * 2.5, cz(z) + DIRS[d][1] * 2.5]); break; }
        x = nx; z = nz;
        if (c === 'R') { segs.push([sx, sz, cx(x) + 2.2, cz(z)]); hitLock = true; break; }
        if (c === 'P') { segs.push([sx, sz, cx(x), cz(z)]); sx = cx(x); sz = cz(z); d = d1; hitPrism = true; }
      }
      return { segs, hitLock, hitPrism };
    };
    const rayGrid = (ox, oz, yaw, doorOpen) => {
      const ux = Math.sin(yaw), uz = Math.cos(yaw);
      let dist = 0.5;
      for (; dist < 48; dist += 0.35) {
        const px = ox + ux * dist, pz = oz + uz * dist;
        const c = at(Math.floor(px / CELL), Math.floor(pz / CELL));
        if (c === '#' || (c === 'D' && !doorOpen)) break;
      }
      return [ox, oz, ox + ux * dist, oz + uz * dist];
    };
    w.traceBeam = traceBeam; w.rayGrid = rayGrid;
    const turn = (i, nm) => ({ pos: h.v(cx(i === 0 ? Kc[0] : Pc[0]), 0, cz(i === 0 ? Kc[1] : Pc[1])), r: 2.3, sfx: 'crystal-turn',
      label: () => {
        const nextD = (w.sw[i] + 1) % 4;
        const n0 = i === 0 ? nextD : w.sw[0], n1 = i === 1 ? nextD : w.sw[1];
        const tr = traceBeam(n0, n1, w.doorOpen);
        const dest = tr.hitLock ? 'hits sun-lock!' : (i === 0 && tr.hitPrism ? 'hits prism' : `beam goes ${DIRN[nextD]}`);
        return `turn the ${nm} → ${DIRN[nextD]} (${dest})`;
      },
      use: () => { w.sw[i] = (w.sw[i] + 1) % 4; }, say: () => `The ${nm} now faces ${DIRN[w.sw[i]]}.` });
    w.inter.push(turn(0, 'sun-eye'), turn(1, 'prism'));
    { // sun-lock socket on the east wall of R's cell
      const g = new THREE.Group(); g.position.set(h.X(cx(Rc[0]) + 2.2), 1.3, h.Z(cz(Rc[1]))); h.add(g);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 20), new THREE.MeshStandardMaterial({ color: 0xd8c8ff, emissive: 0x7050ff, emissiveIntensity: 1 })); ring.rotation.y = Math.PI / 2; g.add(ring);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0x302848, emissive: 0xffd070, emissiveIntensity: 0 })); g.add(core);
      w.lock = { ring, core };
    }
    { // crystal door
      const m = new THREE.MeshStandardMaterial({ color: 0xc8b8ff, emissive: 0x5030c0, emissiveIntensity: 0.8, transparent: true, opacity: 0.8, roughness: 0.1 });
      const b = h.col(cx(Dc[0]), 0, cz(Dc[1]), CELL, WALLH, 1.2, 0, { occlude: false });
      const mesh = h.mesh(new THREE.BoxGeometry(CELL, WALLH, 1.2), m, cx(Dc[0]), WALLH / 2, cz(Dc[1]));
      for (const s of [-1, 1]) h.box(cx(Dc[0]) + s * (CELL / 2 - 0.4), 0, cz(Dc[1]) + 1.6, 0.8, WALLH, 2.2, rockM, 0, { occlude: false });
      w.door = { on: switchable(b), mesh, a: 0, get solid() { return b.y0 > -40; } };
      if (K.lib?.has('Crystal_Cluster_B')) {
        for (const s of [-1, 1]) K.artInst('Crystal_Cluster_B', { x: h.X(cx(Dc[0]) + s * 2.4), y: 0, z: h.Z(cz(Dc[1]) + 1.4), yaw: 0, s: 0.6 }, { cast: true });
      }
    }
    // goal chamber: the Heart Prism (B8: warm sunlit visual fill; HUD reads sunlit inside chamber without altering solver def.light)
    { const G = [5, 11.5]; const g = new THREE.Group(); g.position.set(h.X(cx(G[0])), 0, h.Z(G[1] * CELL + CELL / 2)); h.add(g);
      const hp = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xffd040, emissiveIntensity: 2.8, flatShading: true })); hp.position.y = 2.4; hp.scale.y = 1.5; g.add(hp);
      const L = new THREE.PointLight(0xffe0a0, 34, 28, 1.4); L.position.y = 2.8; g.add(L); g.add(glowSprite(K, 0xffe0a0, 7.5)).position.y = 2.4; w.heart = hp;
      for (const sx of [-7, 7]) { const fl2 = new THREE.PointLight(0xffe6b0, 16, 18, 1.5); fl2.position.set(sx, 3.2, 0); g.add(fl2); }
      const floorGlow = new THREE.Mesh(new THREE.CircleGeometry(6.5, 28), new THREE.MeshBasicMaterial({ map: K.glowTex, color: 0xffe098, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
      floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = 0.04; g.add(floorGlow);
      w.goal = { x: h.X(cx(G[0])), y: 0, z: h.Z(G[1] * CELL + CELL / 2), r: 3.2 };
      w.inGoalGlow = (p) => { const px = p.x - OX, pz = p.z - OZ; return px >= 3 * CELL - 0.5 && px <= 8 * CELL + 0.5 && pz >= 11 * CELL - 0.5 && pz <= 13 * CELL + 0.5; }; }
    // lamp in the entry hall
    h.lamp(cx(Lc[0]) - 1.5, 0, cz(Lc[1]) + 1.5, 'shrine', 'Prism Gate Shrine', [1.8, -1.2]);
    // beams (one mesh per possible segment) + ghost preview beams when standing at a crystal
    w.beamMeshes = [0, 1, 2].map(() => { const m = beamMesh(K, 0xffe9a0); h.add(m); return m; });
    const mkGhost = (col, op, rad) => {
      const gg = new THREE.CylinderGeometry(rad, rad, 1, 8, 1, true); gg.rotateX(Math.PI / 2); gg.translate(0, 0, 0.5);
      const mm = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      mm.visible = false; mm.frustumCulled = false; h.add(mm); return mm;
    };
    w.ghostCur = [0, 1].map(() => mkGhost(0xfff0b0, 0.22, 0.09));
    w.ghostNext = [0, 1].map(() => mkGhost(0x70ffd8, 0.34, 0.11));
    w.segs = [];
    w.nav = buildNavGrid(K, h, ROWS, CELL, { doorGate: (x, z) => at(x, z) === 'D' ? ((w2) => w2.doorOpen) : null, acts: { [`${Kc[0]},${Kc[1]}`]: { sw: 0, kind: 'cycle', n: 4, label: 'turn the sun-eye' }, [`${Pc[0]},${Pc[1]}`]: { sw: 1, kind: 'cycle', n: 4, label: 'turn the prism' } },
      start: [Sc[0], Sc[1]], goal: [5, 11] });
    w.cellAt = at; w.cx = cx; w.cz = cz;
    const ev = scanDay(K, def.day, () => K.smooth(0.04, 0.14, K.sunDir.y) * K.transmit(OX + cx(Kc[0]), 1.45, OZ + cz(Kc[1])) > 0.5);
    w.events = ev.map(e => ({ f: e.f, go: !!e.on, text: e.on ? 'Sun reaches the sun-eye' : 'Sun leaves the sun-eye' }));
    w.marks = ev.map(e => ({ f: e.f, color: e.on ? '#ffd27a' : '#9a8aff', label: e.on ? '☀' : '☾' }));
  };
  def.reset = (w, K) => { w.sw = def.swInit(); w.hint1 = w.hint2 = false;   // review #17: complete reset of the door and beam
    w.doorOpen = false; w.prevLock = false; w.lockLit = false; w.segs.length = 0; w.door.a = 0; w.door.mesh.position.y = 3.5; w.door.on(true);
    const yawOf = d => Math.atan2(DIRS[d][0], DIRS[d][1]);
    w.eye.head.rotation.y = yawOf(w.sw[0]); w.prism.head.rotation.y = yawOf(w.sw[1]);
    for (const m of [...w.ghostCur, ...w.ghostNext]) m.visible = false; };
  // beam tracing over the grid: sun-eye (if sunlit) -> prisms -> sun-lock
  def.apply = (w, K, t, instant, sw = w.sw) => {
    const sunUp = K.smooth(0.04, 0.14, K.sunDir.y);
    const ex = OX + cx(Kc[0]), ez = OZ + cz(Kc[1]);
    const lit = sunUp > 0 && K.transmit(ex, 1.45, ez) * sunUp > 0.5;
    w.eyeLit = lit; w.segs.length = 0; w.lockLit = false;
    if (lit) {
      let x = Kc[0], z = Kc[1], d = sw[0], guard = 0, sx = cx(x), sz = cz(z);
      while (guard++ < 40) {
        const nx = x + DIRS[d][0], nz = z + DIRS[d][1], c = at(nx, nz);
        if (c === '#' || (c === 'D' && !w.doorOpen) || c === 'K') { w.segs.push([sx, sz, cx(x) + DIRS[d][0] * 2.5, cz(z) + DIRS[d][1] * 2.5]); break; }
        x = nx; z = nz;
        if (c === 'R') { w.segs.push([sx, sz, cx(x) + 2.2, cz(z)]); w.lockLit = true; break; }
        if (c === 'P') { w.segs.push([sx, sz, cx(x), cz(z)]); sx = cx(x); sz = cz(z); d = sw[1]; }
      }
    }
    w.doorOpen = w.lockLit;
    w.door.on(!w.doorOpen);
  };
  def.light = (w, K, p) => {
    // v6: glowing crystal moss lights the entry hall dimly (dappled: a slow drain instead of deep shade)
    // review #4: a sunbeam beats the moss, so check the beam segments first and fall back to the moss glow
    let moss = 0; { const px = p.x - OX, pz = p.z - OZ; if (pz > 0 && pz < 3 * CELL && px > 0 && px < 8 * CELL && p.y < 3) moss = 0.45; }
    for (const [ax, az, bx, bz] of w.segs) {
      const px = p.x - OX, pz = p.z - OZ, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
      if (Math.hypot(ax + dx * t - px, az + dz * t - pz) < 1.1 && p.y < 2.5) return 1;
    }
    return moss;
  };
  def.tick = (w, K, dt, t) => {
    def.apply(w, K, t, false);
    const yawOf = d => Math.atan2(DIRS[d][0], DIRS[d][1]);
    const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    for (const [i, c] of [[0, w.eye], [1, w.prism]]) { const dy = angDiff(yawOf(w.sw[i]), c.head.rotation.y); c.head.rotation.y += dy * Math.min(1, dt * 8); }
    w.eye.cr.material.emissiveIntensity = w.eyeLit ? 3 : 0.4;
    w.prism.cr.material.emissiveIntensity = w.segs.length > 1 ? 2.5 : 0.5;
    w.lock.core.material.emissiveIntensity = w.lockLit ? 4 : 0;
    if (w.lockLit && !w.prevLock) { K.sfx('beam-hit'); K.nudge([OX + cx(Dc[0]), 3.5, OZ + cz(Dc[1])], 1.0, 0.28); } w.prevLock = w.lockLit;
    // telegraph: will the sun-eye still be lit in 3 s? (if not, the door is about to close)
    w.warns = [];
    if (w.doorOpen) { K.setSunAt(t + 3); const up = K.smooth(0.04, 0.14, K.sunDir.y), lit = up > 0 && K.transmit(OX + cx(Kc[0]), 1.45, OZ + cz(Kc[1])) * up > 0.5; K.setSunAt(t);
      if (!lit) w.warns.push({ key: 'door', text: 'The sun is leaving the sun-eye: the crystal door will close!' }); }
    const dw = w.warns.length > 0; w.door.mesh.material.emissiveIntensity = dw ? (Math.sin(K.animT * 22) > 0 ? 2.2 : 0.3) : 0.8;
    // B3: slide the mesh, then drive the player collider from door.a. def.apply still snaps on() instantly for the solver.
    { const tgt = w.doorOpen ? 1 : 0; w.door.a += (tgt - w.door.a) * Math.min(1, dt * 3); }
    w.door.mesh.position.y = 3.5 - w.door.a * 6.8;
    w.door.on(w.door.a < 0.7);
    w.heart.rotation.y += dt * 0.6;
    // visual beam meshes: sweep smoothly while a crystal head is turning; w.segs stays exact for def.light/solver
    const placeSeg = (m, s, y = 1.35) => { if (!s) { m.visible = false; return; } m.visible = true; m.position.set(OX + s[0], y, OZ + s[1]); const L = Math.hypot(s[2] - s[0], s[3] - s[1]); m.scale.set(1, 1, Math.max(0.01, L)); m.rotation.y = Math.atan2(s[2] - s[0], s[3] - s[1]); };
    const eyeDiff = Math.abs(angDiff(yawOf(w.sw[0]), w.eye.head.rotation.y));
    const prismDiff = Math.abs(angDiff(yawOf(w.sw[1]), w.prism.head.rotation.y));
    let visSegs = w.segs;
    if (w.eyeLit && eyeDiff > 0.02) visSegs = [w.rayGrid(cx(Kc[0]), cz(Kc[1]), w.eye.head.rotation.y, w.doorOpen)];
    else if (w.segs.length > 1 && prismDiff > 0.02) visSegs = [w.segs[0], w.rayGrid(cx(Pc[0]), cz(Pc[1]), w.prism.head.rotation.y, w.doorOpen)];
    w.beamMeshes.forEach((m, i) => placeSeg(m, visSegs[i]));
    // ghost beam preview when Foto stands within interact radius of the sun-eye or prism
    const P = K.P;
    let nearCrystal = -1;
    for (let i = 0; i < 2; i++) { const it = w.inter[i]; if (Math.hypot(P.pos.x - it.pos.x, P.pos.z - it.pos.z) < it.r && Math.abs(P.pos.y - it.pos.y) < 2.2) { nearCrystal = i; break; } }
    if (nearCrystal >= 0) {
      const curTr = w.traceBeam(w.sw[0], w.sw[1], w.doorOpen);
      const n0 = nearCrystal === 0 ? (w.sw[0] + 1) % 4 : w.sw[0], n1 = nearCrystal === 1 ? (w.sw[1] + 1) % 4 : w.sw[1];
      const nextTr = w.traceBeam(n0, n1, w.doorOpen);
      const pulse = 0.72 + 0.28 * Math.sin(K.animT * 6);
      w.ghostCur.forEach((m, i) => { placeSeg(m, curTr.segs[i], 1.28); m.material.opacity = 0.2; });
      w.ghostNext.forEach((m, i) => { placeSeg(m, nextTr.segs[i], 1.42); m.material.color.setHex(nextTr.hitLock ? 0xffd860 : 0x70ffd8); m.material.opacity = 0.32 * pulse; });
    } else {
      for (const m of w.ghostCur) m.visible = false;
      for (const m of w.ghostNext) m.visible = false;
    }
    if (!w.hint1 && Math.hypot(P.pos.x - (OX + cx(Kc[0])), P.pos.z - (OZ + cz(Kc[1]))) < 6) { w.hint1 = true; const u = K.ctl ? K.ctl.use : 'F'; K.flashHint(w.eyeLit ? `The sun-eye is drinking sunlight from the well above. Turn it with ${u}.` : `The sun-eye is dull: the sun is not yet high enough to shine down its well. Turn it with ${u}.`, 5); }
    if (!w.hint2 && Math.hypot(P.pos.x - (OX + cx(1)), P.pos.z - (OZ + cz(6))) < 6) { w.hint2 = true; K.flashHint('A skylight well above this tunnel. Its light reaches the floor only at certain hours.', 5); }
  };
  return def;
})();

// =====================================================================================================================
// Level 3: Temple of the Sundial. An open-air sandstone temple around a great gnomon. Three sun-gates open only while
// the gnomon's shadow lies on their hour stone (and close again after). East-facing louvres roof the Court of Hours:
// they let the sun through only while it stands in the east.
// =====================================================================================================================
const L3 = (() => {
  const OX = 3000, OZ = 0, CELL = 5, WALLH = 9;
  const MAP = [   // north at the top
    '###################',
    '#######.....L.e..A#',
    '#######.......#####',
    '##########n########',
    '####V#.........####',
    '####.#.........####',
    '####.w....O....####',
    '####.#.........####',
    '######....S....####',
    '###################',
  ];
  const ROWS = MAP.slice().reverse(), NX = ROWS[0].length, NZ = ROWS.length;
  const at = (x, z) => (x < 0 || z < 0 || x >= NX || z >= NZ) ? '#' : ROWS[z][x];
  const find = ch => { for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (ROWS[z][x] === ch) return [x, z]; return null; };
  const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
  const Oc = find('O'), Sc = find('S'), Lc = find('L'), Vc = find('V'), Ac = find('A');
  const GATES = { w: { f: 0.31, c: find('w'), along: 'x', name: 'West (dawn) gate', col: '#ffb35c', label: 'W' },
                  n: { f: 0.50, c: find('n'), along: 'z', name: 'North (noon) gate', col: '#fff1a0', label: 'N' },
                  e: { f: 0.70, c: find('e'), along: 'x', name: 'East (evening) gate', col: '#ff8a70', label: 'E' } };
  const HALF = 0.06;   // a gate stays open while the shadow is within this much of the day of its stone
  const inCourt = (x, z) => x >= 6 && x <= 14 && z >= 1 && z <= 5;
  const inKeep = (x, z) => x <= 5 && z >= 1 && z <= 5;
  const def = {
    id: 'sundial-temple', name: 'Temple of the Sundial', sub: 'A great gnomon whose shadow is the only key',
    goalName: 'Sun Altar',
    intro: 'Three <b>sun-gates</b> open only while the gnomon\'s shadow lies on their <b>hour stone</b> (marked on your sundial), and close again after. The <b>Court of Hours</b> is roofed with slanted louvres that face the <b>morning</b> sun: light slips between the slats only until late morning. The North gate is also sealed by a <b>dawn lever</b> somewhere in the dark West Keep. Plan your day.',
    outro: 'The Sun Altar takes Foto\'s light, and the gnomon\'s shadow stands still.',
    day: 160, night: 40, startF: 0.16, rules: { shade: 10, night: 10, dapple: 2.5, sun: 30 },
    theme: { skyTop: 0x3a7ac0, skyHor: 0xffe2b0, skyMix: 0.5, fog: 0xe8c89a, fogMix: 0.55, fogNear: 50, fogFar: 200, hemi: 1.0, sun: 1.15 },
    marks: Object.values(GATES).map(g => ({ f: g.f, color: g.col, label: g.label })),
    events: Object.values(GATES).flatMap(g => [{ f: g.f - HALF, text: `${g.name} opens`, go: true }, { f: g.f + HALF, text: `${g.name} closes`, go: false }]),
    start: [OX + cx(Sc[0]), 0, OZ + cz(Sc[1]), 0],
    bounds: [OX + 0.5, OX + NX * CELL - 0.5, OZ + 0.5, OZ + NZ * CELL - 0.5],
    swInit: () => [0],   // dawn lever
  };
  def.build = (K, w) => {
    const h = helpers(K, OX, OZ), { THREE } = K;
    w.bounds = def.bounds;
    w.floorSurface = 'stone';
    groundPlane(K, h, 420, 0xd9b77a, { cx: NX * CELL / 2, cz: NZ * CELL / 2, flat: 70, rise: 0.35 });
    const sandM = new THREE.MeshStandardMaterial({ color: 0xe0c49a, roughness: 0.95, map: K.tex.stone, normalMap: K.tex.stoneN });
    const keepM = new THREE.MeshStandardMaterial({ color: 0x9c7a60, roughness: 0.95, map: K.tex.stone, normalMap: K.tex.stoneN });
    const tileT = K.dreamTex('temple_tile', Math.max(NX, NZ) * CELL / 6), tileN = K.dreamNormal('temple_tile', Math.max(NX, NZ) * CELL / 6, 4);   // v6.1: sun-engraved sandstone tiles
    const floorM = new THREE.MeshStandardMaterial({ color: 0xc8b090, roughness: 0.85, map: tileT, normalMap: tileN, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    tileT.repeat.set(NX * CELL / 6, NZ * CELL / 6); tileN.repeat.copy(tileT.repeat);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(NX * CELL, NZ * CELL), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(h.X(NX * CELL / 2), 0.035, h.Z(NZ * CELL / 2)); fl.receiveShadow = true; h.add(fl);
    const wallGeos = [], keepGeos = [];
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      if (at(x, z) !== '#') continue;
      const keep = x <= 5 && z >= 0 && z <= 6, H = keep ? 13 : WALLH;
      h.col(cx(x), 0, cz(z), CELL, H, CELL, 0, {});
      let near = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (at(x + a, z + b) !== '#' && x + a >= 0 && z + b >= 0 && x + a < NX && z + b < NZ) near = true;
      if (near || z === 0 || z === NZ - 1 || x === 0 || x === NX - 1) { const g = K.boxGeo(CELL, H, CELL, 3); g.translate(h.X(cx(x)), H / 2, h.Z(cz(z))); (keep ? keepGeos : wallGeos).push(g); }
    }
    // the West Keep is roofed (dark), a few cracks of light only
    for (let z = 1; z <= 5; z++) for (let x = 0; x <= 5; x++) if (at(x, z) !== '#') { h.occBox(cx(x), 9, cz(z), CELL, 1.2, CELL, 0); const g = K.boxGeo(CELL, 1.2, CELL, 2); g.translate(h.X(cx(x)), 9.6, h.Z(cz(z))); keepGeos.push(g); }
    const wm = new THREE.Mesh(K.mergeGeos(wallGeos), sandM); wm.castShadow = wm.receiveShadow = true; h.add(wm);
    const km = new THREE.Mesh(K.mergeGeos(keepGeos), keepM); km.castShadow = km.receiveShadow = true; h.add(km);
    // crenellations on the outer wall tops (decor)
    { const cg = []; for (let x = 0; x < NX; x++) for (const z of [0, NZ - 1]) for (let i = 0; i < 2; i++) { const g = K.boxGeo(1.4, 1.2, 1.4); g.translate(h.X(x * CELL + 1.25 + i * 2.5), WALLH + 0.6, h.Z(cz(z))); cg.push(g); }
      const m = new THREE.Mesh(K.mergeGeos(cg), sandM); m.castShadow = true; h.add(m); }
    // louvred roof over the Court of Hours: slats tilted so they pass light only from the east
    w.louvre = h.occBox((6 + 15) * CELL / 2, 9.2, (1 + 6) * CELL / 2, 9 * CELL, 0.5, 5 * CELL, 0.9);
    { const sg = []; for (let i = 0; i < 30; i++) { const g = K.boxGeo(0.12, 1.5, 5 * CELL); g.rotateZ(-0.70); g.translate(h.X(6 * CELL + 0.75 + i * 1.5), 9.4, h.Z(3.5 * CELL)); sg.push(g); }
      for (const z of [1, 6]) { const g = K.boxGeo(9 * CELL, 0.5, 0.5); g.translate(h.X(10.5 * CELL), 8.9, h.Z(z * CELL)); sg.push(g); }
      const m = new THREE.Mesh(K.mergeGeos(sg), new THREE.MeshStandardMaterial({ color: 0x9a6a3a, map: K.tex.wood, roughness: 0.8 })); m.castShadow = true; h.add(m); }
    // the gnomon (an obelisk with a gold cap) and its hour stones
    { const gx = cx(Oc[0]), gz = cz(Oc[1]);
      h.box(gx, 0, gz, 1.0, 8, 1.0, sandM, 0, { mesh: !K.lib?.has('Gnomon') });
      if (K.lib?.has('Gnomon')) {
        const gn = K.lib.clone('Gnomon'); gn.position.set(h.X(gx), 0, h.Z(gz)); h.add(gn);
      } else {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.4, 4), new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xa06010, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.3 })); cap.position.set(h.X(gx), 8.7, h.Z(gz)); cap.rotation.y = Math.PI / 4; cap.castShadow = true; h.add(cap);
      }
      if (K.lib?.has('Sundial')) {
        const sd = K.lib.clone('Sundial'); sd.position.set(h.X(gx), -0.30, h.Z(gz)); sd.scale.setScalar(15 / 12.4); h.add(sd);
      } else {
        const dial = new THREE.Mesh(new THREE.RingGeometry(1.5, 7.5, 48, 1, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: 0xc8a070, roughness: 0.8, side: THREE.DoubleSide })); dial.rotation.x = -Math.PI / 2; dial.position.set(h.X(gx), 0.04, h.Z(gz)); dial.receiveShadow = true; h.add(dial);
      }
      w.stones = {};
      for (const [k, g] of Object.entries(GATES)) {
        const a = Math.PI * g.f, sx = -Math.cos(a), sz = 0.49 * Math.sin(a), L = Math.hypot(sx, sz);
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0xf0e0c0, emissive: new THREE.Color(g.col), emissiveIntensity: 0.15 }));
        s.position.set(h.X(gx + sx / L * 5.5), 0.13, h.Z(gz + sz / L * 5.5)); s.receiveShadow = true; h.add(s); w.stones[k] = s;
      }
    }
    // the gates: golden slabs that sink into the floor while open
    w.gates = {};
    for (const [k, g] of Object.entries(GATES)) {
      const [x, z] = g.c, thinX = g.along === 'x';
      const b = h.col(cx(x), 0, cz(z), thinX ? 1.0 : CELL, WALLH, thinX ? CELL : 1.0, 0, {});
      const mesh = h.mesh(new THREE.BoxGeometry(thinX ? 1.0 : CELL, WALLH, thinX ? CELL : 1.0), new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.5, roughness: 0.35, emissive: new THREE.Color(g.col), emissiveIntensity: 0.25, map: K.tex.stone }), cx(x), WALLH / 2, cz(z));
      w.gates[k] = { on: switchable(b, K.occ[K.occ.length - 1]), mesh, a: 0, open: false };   // review #5: the gate's light occluder sinks with it
    }
    // dawn lever in the far corner of the West Keep (a crack in the roof lets a little light onto it)
    w.lever = lever(K, h, cx(Vc[0]), 0, cz(Vc[1]) + 1.4, Math.PI);
    w.inter.push({ pos: h.v(cx(Vc[0]), 0, cz(Vc[1]) + 1.4), r: 2.4, sfx: 'lever',
      nudgePos: h.v(cx(GATES.n.c[0]), 3.5, cz(GATES.n.c[1])),
      label: () => w.sw[0] ? 'reset the dawn lever (seal the North gate)' : 'pull the dawn lever',
      use: () => { w.sw[0] ^= 1; }, say: () => w.sw[0] ? 'Stone grinds far away: the North gate\'s seal is lifted. It will open at noon.' : 'The North gate is sealed again.' });
    // the Hour-stone Lamp in the middle of the Court of Hours, Noon Shrine in the north wing, Sun Altar in the east cloister
    h.lamp(cx(Oc[0]), 0, cz(Oc[1]) + 7.5, 'shrine', 'Hour-stone Lamp', [1.6, 0]);
    h.lamp(cx(Lc[0]), 0, cz(Lc[1]) + 1.6, 'shrine', 'Noon Shrine', [1.6, -1.6]);
    { const g = new THREE.Group(); g.position.set(h.X(cx(Ac[0])), 0, h.Z(cz(Ac[1]))); h.add(g);
      if (K.lib?.has('Altar')) g.add(K.lib.clone('Altar'));
      else { const alt = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.2, 8), sandM); alt.position.y = 0.6; alt.castShadow = true; g.add(alt); }
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffb020, emissiveIntensity: 2.5 })); orb.position.y = 2.4; g.add(orb); w.orb = orb;
      g.add(glowSprite(K, 0xffd080, 5)).position.y = 2.4;
      w.goal = { x: h.X(cx(Ac[0])), y: 0, z: h.Z(cz(Ac[1])), r: 3 }; }
    // potted palms & braziers (decor)
    for (const [x, z] of [[7, 5], [14, 5], [7, 1], [14, 1], [8, 8], [11, 8]]) { if (at(x, z) === '#') continue; const b = h.box(cx(x) + (x < 10 ? -1.6 : 1.6), 0, cz(z) + 1.6, 0.9, 0.9, 0.9, keepM, 0, { occlude: false }); }
    const navRows = ROWS.map(r => r.replace('O', '#'));
    // v6.1: sparse dreamy tufts and glowing flowers in the sand around the temple
    K.meadow([[h.X(-40), h.Z(-40), h.X(NX * CELL + 40), h.Z(-2)], [h.X(-40), h.Z(NZ * CELL + 2), h.X(NX * CELL + 40), h.Z(NZ * CELL + 40)], [h.X(-40), h.Z(-2), h.X(-2), h.Z(NZ * CELL + 2)], [h.X(NX * CELL + 2), h.Z(-2), h.X(NX * CELL + 40), h.Z(NZ * CELL + 2)]], { density: 0.18, flowers: 0.12, tint: [1.0, 0.95, 0.75] });
    if (K.lib) {
      const cols = ['Column', 'Column_Broken', 'Arch', 'Wall_Block'].filter(n => K.lib.has(n));
      const spots = [[1, 0], [NX - 2, 0], [1, NZ - 1], [NX - 2, NZ - 1], [0, 3], [NX - 1, 3], [6, 0], [10, 0]];
      for (const [x, z] of spots) {
        if (!cols.length) break;
        const nm = cols[(x + z) % cols.length];
        K.artInst(nm, { x: h.X(cx(x)), y: 0, z: h.Z(cz(z)), yaw: (x < 2 ? 0 : Math.PI / 2), s: 1 }, { cast: true });
      }
    }
    if (K.vines) {
      const hangs = [];
      for (let i = 0; i < 16; i++) hangs.push(K.vines.hang(new THREE.Vector3(h.X(6 * CELL + 0.75 + i * 2.8), 9.1, h.Z(3.5 * CELL + K.rr(-8, 8))), K.rr(1.6, 3.2)));
      if (hangs.length) h.add(K.vines.build(hangs, { seed: 19, leafSize: 0.32, flowers: 0.08 }));
      if (K.vines.mossify) K.vines.mossify(sandM, 0.28);
    }
    w.nav = buildNavGrid(K, h, navRows, CELL, {
      doorGate: (x, z) => { const c = at(x, z); return GATES[c] ? ((w2) => w2.gates[c].open) : null; },
      acts: { [`${Vc[0]},${Vc[1]}`]: { sw: 0, kind: 'toggle', label: 'pull the dawn lever' } },
      start: Sc, goal: Ac });
    for (const e of w.nav.edges) if (e.gate) { const n = [w.nav.nodes[e.a].name, w.nav.nodes[e.b].name].join(''); for (const [k, g] of Object.entries(GATES)) if (n.includes(')' + k)) e.gateName = g.name; }
  };
  def.reset = (w, K) => { w.sw = def.swInit(); w.hint1 = w.hint2 = w.hint3 = false;   // review #17: gates and lever back to rest
    for (const G of Object.values(w.gates)) { G.a = 0; G.open = false; G.prevOpen = false; G.mesh.position.y = WALLH / 2; } w.lever.set(false); };
  // v6.1: the entrance can only reach the goal if Foto gets through the west gate this morning (solver scan); a lamp-less
  // respawn outside this window moves on to the next morning instead of stranding him in the court
  def.startOK = (w, K, t) => { const f = t / def.day; return f >= 0.10 && f <= 0.30; };
  def.apply = (w, K, t, instant, sw = w.sw) => {
    const f = t / def.day;
    for (const [k, g] of Object.entries(GATES)) { const o = Math.abs(f - g.f) < HALF && (k !== 'n' || sw[0] === 1); w.gates[k].open = o; w.gates[k].on(!o); }
    // louvres: slats face the eastern sky; pass light only while the sun is east of the meridian
    // (slats are tilted 50 degrees up toward the east: sun rays pass between them only when they run nearly parallel)
    const phi = Math.atan2(K.sunDir.y, K.sunDir.x) * 180 / Math.PI, e = 1 - K.smooth(20, 30, Math.abs(phi - 50));
    w.louvre.t = 0.04 + 0.88 * e;
  };
  def.tick = (w, K, dt, t) => {
    def.apply(w, K, t, false);
    const f = t / def.day;
    w.warns = [];
    for (const [k, g] of Object.entries(GATES)) {
      const G = w.gates[k]; G.a += ((G.open ? 1 : 0) - G.a) * Math.min(1, dt * 3); G.mesh.position.y = WALLH / 2 - G.a * (WALLH - 0.2);
      if (G.open && !G.prevOpen) { K.sfx('open'); K.nudge([OX + cx(g.c[0]), 3.5, OZ + cz(g.c[1])], 0.9, 0.25); } G.prevOpen = G.open;
      const closing = G.open && (g.f + HALF - f) * def.day < 3;
      if (closing) w.warns.push({ key: 'gate' + k, text: `The ${g.name} is closing!` });
      G.mesh.material.emissiveIntensity = closing ? (Math.sin(K.animT * 20) > 0 ? 1.6 : 0.1) : 0.25;
      w.stones[k].material.emissiveIntensity = Math.abs(f - g.f) < HALF ? 2.2 : (Math.abs(f - g.f) < HALF * 2.5 ? 0.6 : 0.12);
    }
    w.lever.set(w.sw[0]); w.lever.tick(dt); w.orb.rotation.y += dt;
    const P = K.P, px = P.pos.x - OX, pz = P.pos.z - OZ;
    if (!w.hint1 && Math.hypot(px - cx(Oc[0]), pz - cz(Oc[1])) < 9) { w.hint1 = true; K.flashHint('The gnomon\'s shadow creeps across the hour stones. A gate opens while its stone is in shadow.', 6); }
    if (!w.hint2 && f > 0.43 && pz < 6 * CELL && px > 6 * CELL) { w.hint2 = true; K.flashHint('The sun has climbed past the louvres: the court is falling into shade.', 5); }
    if (!w.hint3 && Math.hypot(px - cx(GATES.n.c[0]), pz - cz(GATES.n.c[1]) + CELL) < 6 && !w.sw[0]) { w.hint3 = true; K.flashHint('A seal of dark bronze bars the North gate. Something in the West Keep must lift it.', 5); }
  };
  return def;
})();

// =====================================================================================================================
// Level 4: The Drifting Isles. Islands afloat above a sea of cloud. Light-bridges exist only while their sun-anchor
// crystal is lit: drifting clouds and a rock needle take that away. The direct western way runs under a permanent
// storm bank (a light budget no one can afford), and the eastern way starts with a one-way drop.
// =====================================================================================================================
const L4 = (() => {
  const OX = 4000, OZ = 0;
  const ISLES = {  // centre x, z, half-size, top y
    S: [0, 0, 7, 20], A: [0, 32, 7, 20], B: [-28, 40, 6, 20], B2: [-28, 68, 6, 20], C: [15, 44, 6, 12], D: [15, 68, 6, 12], G: [10, 98, 8, 20] };
  const AN1 = [4, 6, 21.4], AN2 = [15.5, 46.5, 13.4], FIN = [17, 19.5, 37.5, 47, 34]; // fin: x0, x1, z0, z1, top
  const CLOUDS = [{ z: -1, y: 34, r: 11, sy: 0.42, v: 4, L: 130, ph: 0 }, { z: -1, y: 34, r: 11, sy: 0.42, v: 4, L: 130, ph: 65 }];
  const cloudX = (c, t) => ((((t * c.v + c.ph) % c.L) + c.L) % c.L) - c.L / 2;
  const def = {
    id: 'drifting-isles', name: 'The Drifting Isles', sub: 'Light-bridges that live only while the sun touches their anchors',
    goalName: 'Zenith Bloom',
    intro: 'Islands drift above a sea of cloud. A <b>light-bridge</b> is solid only while its <b>sun-anchor</b> crystal is in sunlight: watch the passing clouds, and do not be on a bridge when it fades. The western way lies under a permanent <b>storm bank</b>. The eastern way begins with a <b>drop you cannot climb back</b>, into the lee of the <b>Shadow Fin</b>. Falling into the clouds is the end.',
    outro: 'The Zenith Bloom opens high above the clouds.',
    day: 160, night: 40, startF: 0.12, rules: { shade: 22, night: 22, dapple: 3, sun: 30 },
    theme: { skyTop: 0x2a5ab8, skyHor: 0xd8e8ff, skyMix: 0.4, fog: 0xdfe8f5, fogMix: 0.5, fogNear: 60, fogFar: 260, hemi: 1.0, sun: 1.1 },
    marks: [],
    start: [OX + 0, 20, OZ + 2.5, 0],
    bounds: [OX - 70, OX + 70, OZ - 40, OZ + 130],
    floorY: -1e9, killY: 4,
    swInit: () => [],
  };
  def.build = (K, w) => {
    const h = helpers(K, OX, OZ), { THREE, V3 } = K;
    w.bounds = def.bounds;
    // the cloud sea far below
    { const g = new THREE.PlaneGeometry(700, 700, 40, 40); g.rotateX(-Math.PI / 2); const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) pos.setY(i, Math.sin(pos.getX(i) * 0.05) * Math.cos(pos.getZ(i) * 0.06) * 2.5 + K.rand() * 1.2);
      g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf2f4fa, roughness: 1, emissive: 0x8090a8, emissiveIntensity: 0.25 })); m.position.set(h.X(0), -6, h.Z(50)); m.receiveShadow = true; h.add(m); }
    const gT = K.dreamTex('grass', 1 / 3), gN = K.dreamNormal('grass', 1 / 3, 3);   // v6.1: dreamy meadow tops, lilac cloud-rock below
    const grassM = new THREE.MeshStandardMaterial({ color: 0xd8f0c8, roughness: 1, map: gT, normalMap: gN });
    const rockM = new THREE.MeshStandardMaterial({ color: 0xb8a8c0, roughness: 0.95, map: K.tex.cloudRock, normalMap: K.tex.cloudRockN, flatShading: true });
    // v6.3: keep decorative island rocks off bridge/ramp mouths, start, lamp, anchors, goal
    const isleClear = [
      [0, 2.5], [-3, -3], [0, 7], [4, 6], [0, 25], [-7, 34], [6.5, 38],
      [-22, 38], [-28, 46], [-28, 62], [-22, 73], [11, 42], [10.5, 45.5], [12, 50],
      [15.5, 46.5], [12, 62], [15, 74], [2, 94], [15, 90], [10, 98],
    ];
    const isleRockSpec = { Rock_A: [1.45, 2.1], Rock_B: [1.3, 1.85], Rock_C: [1.55, 2.2] };
    for (const [k, [x, z, hs, y]] of Object.entries(ISLES)) {
      h.col(x, y - 3, z, hs * 2, 3, hs * 2, 0, { surface: 'grass' });
      // procedural grass cap; hide it when the art island is present — both tops sit at y and otherwise z-fight (live v6.2 flicker)
      const top = new THREE.Mesh(K.boxGeo(hs * 2, 0.6, hs * 2, 3), grassM); top.position.set(h.X(x), y - 0.3, h.Z(z)); top.receiveShadow = true; top.castShadow = true;
      const isleName = (k.charCodeAt(0) % 2 ? 'Island_A' : 'Island_B');
      if (K.lib?.has(isleName)) {
        const lod = isleName + '_LOD1';
        // Island_A/B local top radius reaches ~1.05; scale by 0.97*hs (v6.4: measured top-ring radius ~1.04) so visual edge matches the hs box within ±0.15 m on every island
        K.artInst(K.quality === 'low' && K.lib.has(lod) ? lod : isleName, { x: h.X(x), y, z: h.Z(z), yaw: K.rand() * 6.28, sx: hs * 0.97, sy: hs * 0.9, sz: hs * 0.97 }, { lod1: lod, lodDist: 90, cast: true, receive: true });
      } else {
        h.add(top);
        const under = new THREE.Mesh(new THREE.CylinderGeometry(hs * 1.0, 0.6, hs * 2.6, 7, 3), rockM); under.position.set(h.X(x), y - 0.6 - hs * 1.3, h.Z(z)); under.scale.set(1, 1, 1); under.castShadow = true; h.add(under);
        const pg = under.geometry.attributes.position; for (let i = 0; i < pg.count; i++) { const yy = pg.getY(i); if (yy < hs * 1.25) { pg.setX(i, pg.getX(i) * K.rr(0.8, 1.15)); pg.setZ(i, pg.getZ(i) * K.rr(0.8, 1.15)); } } under.geometry.computeVertexNormals();
      }
      // v6.3: fixed Rock_A on Island B at world (3973, 44.5) with tight colCyl (stays under storm bank)
      if (k === 'B') {
        if (K.lib?.has('Rock_A')) K.artInst('Rock_A', { x: h.X(-27), y, z: h.Z(44.5), yaw: 0.9, sx: 0.75, sy: 0.58, sz: 0.75 }, { cast: true });
        h.cyl(-27, 44.5, 1.15, y - 0.3, y + 1.5);
      }
      // tufts / stones (each with a tight colCyl, no occluder)
      for (let i = 0; i < 5; i++) {
        const r = K.rr(0.15, 0.4);
        const rockName = ['Rock_A', 'Rock_B', 'Rock_C'][i % 3];
        const rx = x + K.rr(-hs + 1, hs - 1) * (i % 2 ? 1 : 0.95);
        const rz = z + (K.rand() < 0.5 ? -1 : 1) * K.rr(hs - 2, hs - 0.6);
        const yaw = K.rand() * 6;
        if (isleClear.some(([cx0, cz0]) => Math.hypot(rx - cx0, rz - cz0) < 2.6)) continue;
        if (k === 'B' && Math.hypot(rx - (-27), rz - 44.5) < 2.6) continue;
        if (k === 'C' && rx > 16 && rz > 36 && rz < 48) continue;
        if (K.lib?.has(rockName)) {
          const sc = r * 2.4, [rkR, rkH] = isleRockSpec[rockName];
          K.artInst(rockName, { x: h.X(rx), y, z: h.Z(rz), yaw, s: sc }, { cast: true });
          h.cyl(rx, rz, sc * rkR, y - 0.3, y + Math.max(0.6, sc * rkH));
        } else {
          const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockM); s.position.set(h.X(rx), y + r * 0.2, h.Z(rz)); h.add(s);
          h.cyl(rx, rz, r * 0.85, y - 0.3, y + Math.max(0.5, r * 1.2));
        }
      }
    }
    // v6.1: dreamy meadow tufts and glowing flowers on every island top
    for (const [x, z, hs, y] of Object.values(ISLES)) K.meadow([[h.X(x - hs + 0.4), h.Z(z - hs + 0.4), h.X(x + hs - 0.4), h.Z(z + hs - 0.4)]], { y, density: 0.7, flowers: 0.15 });
    // rope bridges (stone-plank) at island height
    const plank = (ax, az, bx, bz, y) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
      h.box((ax + bx) / 2, y - 0.25, (az + bz) / 2, 1.9, 0.25, L, K.mat.wood, yaw, { thin: true, occlude: false, cast: false, surface: 'wood' });
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const sd of [-1, 1]) h.mesh(K.BOXG, new THREE.MeshStandardMaterial({ color: 0xc8b088 }), (ax + bx) / 2 + c * sd * 0.95, y + 0.85, (az + bz) / 2 - s * sd * 0.95, 0.05, 0.05, L, yaw, false); };
    plank(-7, 34, -22, 38, 20); plank(-28, 46, -28, 62, 20); plank(-22, 73, 2, 94, 20);
    K.ramp(h.X(15), 12, h.Z(74), h.X(15), 20, h.Z(90), 2.2);
    // light-bridges
    const lightBridge = (ax, az, bx, bz, y) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
      const b = h.col((ax + bx) / 2, y - 0.25, (az + bz) / 2, 2.0, 0.25, L, yaw, { thin: true, occlude: false });
      const m = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: K.glowTex });
      const deck = h.mesh(new THREE.BoxGeometry(2.0, 0.12, L), m, (ax + bx) / 2, y - 0.1, (az + bz) / 2, 1, 1, 1, yaw, false);
      return { on: switchable(b), deck, a: 1 }; };
    w.lb1 = lightBridge(0, 7, 0, 25, 20); w.lb2 = lightBridge(12, 50, 12, 62, 12);
    // sun-anchors (crystals on pedestals; their light feeds the bridges)
    const anchor = (p) => { const g = new THREE.Group(); g.position.set(h.X(p[0]), p[2] - 1.4, h.Z(p[1])); h.add(g);
      if (K.lib?.has('Anchor_Base') && K.lib.has('Anchor_Crystal')) {
        g.add(K.lib.clone('Anchor_Base'));
        const wrap = K.lib.clone('Anchor_Crystal');
        const pivot = wrap.getObjectByName('Anchor_Crystal') || wrap.children[0] || wrap;
        g.add(wrap);
        let mesh = null; pivot.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
        if (mesh) { mesh.material = mesh.material.clone(); pivot.material = mesh.material; }
        K.colCyl(h.X(p[0]), h.Z(p[1]), 0.6, p[2] - 1.4, p[2] + 0.3);
        return pivot;
      }
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 0.9, 8), rockM); ped.position.y = 0.45; g.add(ped);
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xffc040, emissiveIntensity: 2, flatShading: true })); cr.position.y = 1.4; cr.scale.y = 1.5; g.add(cr);
      K.colCyl(h.X(p[0]), h.Z(p[1]), 0.6, p[2] - 1.4, p[2] + 0.3); return cr; };
    w.an1 = anchor(AN1); w.an2 = anchor(AN2);
    // the Shadow Fin: a blade of rock on the low island. Its shadow covers the west of the island (and the second
    // anchor) for as long as the sun is in the east
    { const [x0, x1, z0, z1, top] = FIN, y0 = ISLES.C[3], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      h.col(mx, y0, mz, x1 - x0, top - y0, z1 - z0, 0, {});
      const g = new THREE.BoxGeometry(x1 - x0, top - y0, z1 - z0, 2, 6, 4); const pg = g.attributes.position;
      for (let i = 0; i < pg.count; i++) { const yy = pg.getY(i) / (top - y0) + 0.5; pg.setX(i, pg.getX(i) * (1.05 - yy * 0.35) + K.rr(-0.15, 0.15)); pg.setZ(i, pg.getZ(i) * (1.02 - yy * 0.12) + K.rr(-0.3, 0.3)); }
      g.computeVertexNormals(); h.mesh(g, rockM, mx, (y0 + top) / 2, mz); }
    // drifting clouds (analytic occluders + puffy meshes)
    const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x9aa8c0, emissiveIntensity: 0.35, flatShading: true });
    const puff = (r, sy) => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const rr = r * K.rr(0.35, 0.6), a = K.rand() * 6.28, d = r - rr; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 1), cloudM); m.position.set(Math.cos(a) * d * K.rr(0.3, 1), K.rr(-0.2, 0.3) * r * sy, Math.sin(a) * d * K.rr(0.3, 1)); m.scale.y = sy * 1.6; m.castShadow = true; g.add(m); } return g; };
    w.clouds = CLOUDS.map(c => { const o = h.sph(0, c.y, c.z, c.r, c.sy, 0.12); const occ = K.occ[K.occ.length - 1]; const g = puff(c.r, c.sy); h.add(g); return { c, occ, g }; });
    // v6.2: visible cloud-shadow violet fringe + dark ground tint on island tops (visual only; occluders untouched)
    {
      const eN = 128, fN = 96;
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(eN * 3).fill(-1e4), 3));
      const em = new THREE.PointsMaterial({ color: 0xb474ff, size: 1.3, map: K.glowTex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      w.cloudEdge = new THREE.Points(eg, em); w.cloudEdge.frustumCulled = false; w.cloudEdge.renderOrder = 3; h.add(w.cloudEdge);
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fN * 3).fill(-1e4), 3));
      const fm = new THREE.PointsMaterial({ color: 0x1a0e32, size: 4.6, map: K.glowTex, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.NormalBlending, fog: false });
      w.cloudFill = new THREE.Points(fg, fm); w.cloudFill.frustumCulled = false; w.cloudFill.renderOrder = 2; h.add(w.cloudFill);
      w.cloudFxT = 0;
    }
    // the storm bank over the western isles
    h.occBox(-29, 25, 57, 34, 4, 54, 0.04);
    h.occBox(-29, 14, 57, 34, 11, 54, 0.2);   // the rain under it (sun slanting in under the bank is drowned too)
    { const n = 700, pos = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = h.X(-29 + K.rr(-17, 17)), z = h.Z(57 + K.rr(-27, 27)), y = K.rr(10, 26); pos.set([x, y, z, x - 0.15, y - 1.6, z], i * 6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      w.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa8c8, transparent: true, opacity: 0.45 })); w.rain.frustumCulled = false; h.add(w.rain); }
    { const sm = new THREE.MeshStandardMaterial({ color: 0x5a5f72, roughness: 1, emissive: 0x20243a, emissiveIntensity: 0.4, flatShading: true });
      for (let i = 0; i < 34; i++) { const r = K.rr(3.5, 6.5); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), sm); m.position.set(h.X(-29 + K.rr(-15, 15)), K.rr(26.5, 28.5), h.Z(57 + K.rr(-25, 25))); m.scale.y = 0.55; m.castShadow = true; h.add(m); }
      w.storm = []; for (let i = 0; i < 3; i++) { const L = new THREE.PointLight(0xb8c8ff, 0, 60, 1.2); L.position.set(h.X(-29 + (i - 1) * 12), 24, h.Z(45 + i * 12)); h.add(L); w.storm.push(L); } }
    // lamps on the start isle and Fin Lee (Island C), goal bloom on the Zenith isle
    h.lamp(-3, 20, -3, 'shrine', 'Skyhearth', [1.6, 1.6]);
    h.lamp(10.5, 12, 45.5, 'shrine', 'Fin Lee Lamp', [1.6, -0.5]);
    { const [x, z, , y] = ISLES.G; const g = new THREE.Group(); g.position.set(h.X(x), y, h.Z(z)); h.add(g);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x4a8a4a })); stem.position.y = 1.1; g.add(stem);
      const bloom = new THREE.Group(); bloom.position.y = 2.4; g.add(bloom);
      for (let i = 0; i < 7; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe6f0, emissive: 0xffa0c8, emissiveIntensity: 1.5 })); p.scale.set(0.5, 0.18, 1.2); const a = i / 7 * 6.28; p.position.set(Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7); p.rotation.y = a; bloom.add(p); }
      bloom.add(glowSprite(K, 0xffd0e8, 5)); w.bloom = bloom;
      w.goal = { x: h.X(x), y, z: h.Z(z), r: 3.2 }; }
    // nav graph
    const nodes = [], edges = [], id = {};
    const N = (n, x, y, z) => { id[n] = nodes.length; nodes.push({ name: n, p: [h.X(x), y, h.Z(z)] }); };
    const E = (a, b, kind = 'walk', o = {}) => edges.push({ a: id[a], b: id[b], kind, ...o });
    N('start', 0, 20, 2.5); N('Slamp', -1, 20, -1); N('Sn', 0, 20, 6.5); N('As', 0, 20, 25.5); N('Ac', 0, 20, 32); N('Aw', -6.5, 20, 34); N('Ane', 6.5, 20, 38);
    N('Be', -21.5, 20, 38); N('Bc', -28, 20, 40); N('Bn', -28, 20, 45.5); N('B2s', -28, 20, 62.5); N('B2c', -28, 20, 68); N('B2ne', -22.5, 20, 72.5); N('Gw', 2.5, 20, 94); N('Gc', 10, 20, 98);
    N('Cw', 11, 12, 42); N('Cc', 12, 12, 45); N('Cn', 12, 12, 49.5); N('Ds', 12, 12, 62.5); N('Dc', 15, 12, 68); N('Dn', 15, 12, 73.5); N('Gs', 15, 20, 90.5);
    const lb1 = { gate: (w2) => w2.lb1On, gateName: 'light-bridge 1', gateAll: true }, lb2 = { gate: (w2) => w2.lb2On, gateName: 'light-bridge 2', gateAll: true };
    E('start', 'Slamp'); E('start', 'Sn'); E('Sn', 'As', 'walk', lb1); E('As', 'Ac'); E('Ac', 'Aw'); E('Aw', 'Be'); E('Be', 'Bc'); E('Bc', 'Bn'); E('Bn', 'B2s'); E('B2s', 'B2c'); E('B2c', 'B2ne'); E('B2ne', 'Gw'); E('Gw', 'Gc');
    E('Ac', 'Ane'); E('Ane', 'Cw', 'drop', { one: true }); E('Cw', 'Cc'); E('Cc', 'Cn'); E('Cn', 'Ds', 'walk', lb2); E('Ds', 'Dc'); E('Dc', 'Dn'); E('Dn', 'Gs'); E('Gs', 'Gc');
    w.nav = { nodes, edges, start: id.start, goal: id.Gc, id };
    const ev = scanDay(K, def.day, () => K.smooth(0.04, 0.14, K.sunDir.y) * K.transmit(OX + AN2[0], AN2[2], OZ + AN2[1]) > 0.5);
    w.events = ev.filter(e => e.f > 0.2 && e.f < 0.8).map(e => ({ f: e.f, go: !!e.on, text: e.on ? 'Sun clears the Shadow Fin: second light-bridge forms' : 'Second light-bridge fades' }));
    w.marks = w.events.map(e => ({ f: e.f, color: '#ffd36a', label: '2' }));
  };
  def.reset = (w, K) => { w.sw = def.swInit(); w.hint1 = w.hint2 = w.hint3 = false;   // review #17: light-bridges back to their resting state
    for (const b of [w.lb1, w.lb2]) { b.wasOn = false; b.a = 0; } };
  def.apply = (w, K, t, instant, sw = w.sw) => {
    for (const cl of w.clouds) { cl.occ.x = OX + cloudX(cl.c, t); }
    const up = K.smooth(0.04, 0.14, K.sunDir.y);
    w.an1Lit = K.transmit(OX + AN1[0], AN1[2], OZ + AN1[1]) * up > 0.5;
    w.an2Lit = K.transmit(OX + AN2[0], AN2[2], OZ + AN2[1]) * up > 0.5;
    w.lb1On = w.an1Lit; w.lb2On = w.an2Lit;
    w.lb1.on(w.lb1On); w.lb2.on(w.lb2On);
  };
  def.tick = (w, K, dt, t) => {
    def.apply(w, K, t, false);
    for (const cl of w.clouds) cl.g.position.set(cl.occ.x, cl.c.y, cl.occ.z);
    // telegraph: where will the clouds and the sun be in 1.8 s? A bridge that will fade flickers and warns
    const LEAD = 2.3; for (const cl of w.clouds) cl.occ.x = OX + cloudX(cl.c, t + LEAD); K.setSunAt(t + LEAD);
    const upF = K.smooth(0.04, 0.14, K.sunDir.y), f1 = K.transmit(OX + AN1[0], AN1[2], OZ + AN1[1]) * upF > 0.5, f2 = K.transmit(OX + AN2[0], AN2[2], OZ + AN2[1]) * upF > 0.5;
    for (const cl of w.clouds) cl.occ.x = OX + cloudX(cl.c, t); K.setSunAt(t);
    w.warns = []; w.lb1Warn = w.lb1On && !f1; w.lb2Warn = w.lb2On && !f2;
    if (w.lb1Warn) w.warns.push({ key: 'lb1', text: 'A cloud is coming: the first light-bridge is about to fade!', pos: [OX, 20, OZ + 16] });
    if (w.lb2Warn) w.warns.push({ key: 'lb2', text: 'The second light-bridge is about to fade!', pos: [OX + 12, 12, OZ + 56] });
    for (const [b, on, cr, warn] of [[w.lb1, w.lb1On, w.an1, w.lb1Warn], [w.lb2, w.lb2On, w.an2, w.lb2Warn]]) {
      if (on && !b.wasOn) { K.sfx('open'); K.nudge(b.deck.position, 0.85, 0.22); } b.wasOn = on;
      b.a += ((on ? 1 : 0) - b.a) * Math.min(1, dt * 5);
      const fl = warn ? (0.35 + 0.65 * (Math.sin(K.animT * 26) > 0 ? 1 : 0)) : 1;
      b.deck.material.opacity = (0.05 + 0.5 * b.a) * fl; b.deck.material.color.setHex(warn ? 0xff9a50 : 0xffd36a); b.deck.visible = b.a > 0.02;
      cr.material.emissiveIntensity = on ? 2.5 * fl : 0.25; cr.rotation.y += dt * (on ? 2 : 0.3); }
    // v6.2: project moving cloud-shadow edges + interior tint onto island tops so cloud shadows read on pastel grass
    if (w.cloudEdge) {
      w.cloudFxT -= dt;
      if (w.cloudFxT <= 0) {
        w.cloudFxT = 0.08;
        const ep = w.cloudEdge.geometry.attributes.position, fp = w.cloudFill.geometry.attributes.position;
        let ei = 0, fi = 0;
        const sdx = K.sunDir.x, sdy = K.sunDir.y, sdz = K.sunDir.z;
        const onSurface = (lx, lz) => {
          for (const [ix, iz, hs, iy] of Object.values(ISLES)) {
            if (Math.abs(lx - ix) <= hs && Math.abs(lz - iz) <= hs) return iy;
          }
          if (w.lb1On && Math.abs(lx) <= 1.1 && lz >= 7 && lz <= 25) return 20;
          return null;
        };
        if (sdy > 0.08) {
          const ANGS = 48;
          for (const cl of w.clouds) {
            const dy = cl.c.y - 20;
            const cx0 = cl.occ.x - OX - sdx * (dy / sdy), cz0 = cl.occ.z - OZ - sdz * (dy / sdy);
            // quick reject if cloud shadow is far from all islands
            if (cx0 < -55 || cx0 > 45) continue;
            for (let k = 0; k < ANGS && ei < ep.count; k++) {
              const a = (k / ANGS) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
              let lo = 0, hi = 24;
              for (let it = 0; it < 6; it++) {
                const mid = (lo + hi) * 0.5;
                if (K.raySph(cl.occ, OX + cx0 + ux * mid, 20.5, OZ + cz0 + uz * mid, sdx, sdy, sdz)) lo = mid; else hi = mid;
              }
              if (lo < 1) continue;
              const px = cx0 + ux * lo, pz = cz0 + uz * lo, sy = onSurface(px, pz);
              if (sy !== null) ep.setXYZ(ei++, OX + px, sy + 0.16, OZ + pz);
              if (k % 2 === 0 && fi < fp.count) {
                for (const frac of [0.35, 0.72]) {
                  if (fi >= fp.count) break;
                  const fx = cx0 + ux * lo * frac, fz = cz0 + uz * lo * frac, fy = onSurface(fx, fz);
                  if (fy !== null) fp.setXYZ(fi++, OX + fx, fy + 0.12, OZ + fz);
                }
              }
            }
          }
        }
        for (; ei < ep.count; ei++) ep.setXYZ(ei, 0, -1e4, 0);
        for (; fi < fp.count; fi++) fp.setXYZ(fi, 0, -1e4, 0);
        ep.needsUpdate = true; fp.needsUpdate = true;
      }
      w.cloudEdge.material.opacity = 0.6 + 0.3 * Math.sin(K.animT * 8);
      w.cloudEdge.material.size = 1.2 + 0.3 * Math.sin(K.animT * 11);
    }
    w.bloom.rotation.y += dt * 0.5; w.rain.position.y = -((K.animT * 14) % 1.6);
    const fl = Math.sin(K.animT * 7.3) * Math.sin(K.animT * 2.1) > 0.92; for (const L of w.storm) L.intensity = fl ? 60 : 0;
    const P = K.P, px = P.pos.x - OX, pz = P.pos.z - OZ;
    if (!w.hint1 && pz > 4 && pz < 9 && Math.abs(px) < 7) { w.hint1 = true; K.flashHint(w.lb1On ? 'The sun-anchor is lit, so the bridge holds. Watch the clouds drifting across the sun.' : 'The sun-anchor is in cloud-shadow: the bridge has faded. Wait for the cloud to pass.', 6); }
    if (!w.hint2 && px < -14 && pz > 30) { w.hint2 = true; K.flashHint('The storm bank swallows the sun. This way is long, and dark all the way.', 5); }
    if (!w.hint3 && px > 8 && P.pos.y < 14 && pz > 36 && pz < 52) { w.hint3 = true; K.flashHint(w.lb2On ? 'The second anchor is in the sun.' : 'The Shadow Fin hides the second sun-anchor from the eastern sun. Only when the sun swings west will it shine here.', 6); }
  };
  return def;
})();

// =====================================================================================================================
// Tutorial: First Light. Two covered paths around a tall stone spine. Their vine roofs overhang toward the inner side,
// so light slips in only from the open outer side: the east path is lit while the sun is in the east (morning), the
// west path only once it has swung west (afternoon). One lamp in the roofed hall between them: wait there (E).
// =====================================================================================================================
const LT = (() => {
  const OX = 5000, OZ = 0, CELL = 5;
  const MAP = [
    '#######',
    '#..L..#',
    '#.###.#',
    '#.###.#',
    '#.###.#',
    '#.###.#',
    '#.###.#',
    '#.###.#',
    '#.###S#',
    '#G###.#',
    '#######',
  ];
  const ROWS = MAP.slice().reverse(), NX = ROWS[0].length, NZ = ROWS.length;
  const at = (x, z) => (x < 0 || z < 0 || x >= NX || z >= NZ) ? '#' : ROWS[z][x];
  const find = ch => { for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (ROWS[z][x] === ch) return [x, z]; return null; };
  const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
  const Sc = find('S'), Gc = find('G'), Lc = find('L');
  const RY = 6.4;   // roof underside
  const def = {
    id: 'first-light', name: 'First Light', sub: 'A gentle start: one path at dawn, one at dusk, and a lamp between',
    goalName: 'First Bloom',
    intro: 'Foto needs light. In <b>sunlight</b> he glows brighter; in <b>shade</b> his light drains away. The sun moves across the sky, and the shade moves with it. The <b>east path</b> is sunlit at dawn but will fall into shade. Follow it to the <b>lamp</b>, then press <b>E</b> to wait there while the sun swings west and lights the <b>west path</b>.',
    outro: 'The First Bloom opens. Foto has learned to read the sun.',
    day: 160, night: 40, startF: 0.08, rules: { shade: 24, night: 24, dapple: 3, sun: 30 },
    theme: { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.6, fogNear: 50, fogFar: 200, hemi: 1.0, sun: 1.1 },
    marks: [{ f: 0.43, color: '#ffb35c', label: 'E' }, { f: 0.57, color: '#9ef7ff', label: 'W' }],
    start: [OX + cx(Sc[0]), 0, OZ + cz(Sc[1]), 0],
    bounds: [OX + 0.5, OX + NX * CELL - 0.5, OZ + 0.5, OZ + NZ * CELL - 0.5],
    swInit: () => [],
  };
  def.build = (K, w) => {
    const h = helpers(K, OX, OZ), { THREE } = K;
    w.bounds = def.bounds;
    w.floorSurface = 'stone';   // v6.3: mossy flagstone corridor floor plays stone footsteps
    groundPlane(K, h, 300, 0xbfe0a0, { cx: NX * CELL / 2, cz: NZ * CELL / 2, flat: 40, rise: 0.5, map: K.tex.grassFull, normalMap: K.tex.grassFullN });
    // v6.1: a mossy flagstone path on the maze floor (replaces the plain pale floor)
    { const pT = K.dreamTex('stone', NZ * CELL / 5), pN = K.dreamNormal('stone', NZ * CELL / 5, 4);
      const pf = new THREE.Mesh(new THREE.PlaneGeometry(NZ * CELL, NZ * CELL), new THREE.MeshStandardMaterial({ color: 0xc8d0b0, roughness: 0.95, map: pT, normalMap: pN }));
      pf.rotation.x = -Math.PI / 2; pf.position.set(h.X(NX * CELL / 2), 0.03, h.Z(NZ * CELL / 2)); pf.receiveShadow = true; h.add(pf); }
    const stoneM = new THREE.MeshStandardMaterial({ color: 0xb0a8a0, roughness: 0.95, map: K.tex.stone, normalMap: K.tex.stoneN });
    const mossM = new THREE.MeshStandardMaterial({ color: 0xa8c090, roughness: 0.95, map: K.dreamTex('moss_soil', 1), normalMap: K.dreamNormal('moss_soil', 1, 3) });
    const geos = [], mgeos = [];
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      if (at(x, z) !== '#') continue;
      const spine = x >= 2 && x <= 4 && z >= 1 && z <= NZ - 2, side = (x === 0 || x === NX - 1) && z > 0 && z < NZ - 1;
      const H = spine ? 7 : side ? 1.0 : 7.4;
      h.col(cx(x), 0, cz(z), CELL, H, CELL, 0, {});
      const g = K.boxGeo(CELL, H, CELL, 3); g.translate(h.X(cx(x)), H / 2, h.Z(cz(z))); (side ? mgeos : geos).push(g);
    }
    const m1 = new THREE.Mesh(K.mergeGeos(geos), stoneM); m1.castShadow = m1.receiveShadow = true; h.add(m1);
    const m2 = new THREE.Mesh(K.mergeGeos(mgeos), mossM); m2.castShadow = m2.receiveShadow = true; h.add(m2);
    // vine roofs: east path roof leaves a strip open on the east side, west path roof on the west side, hall fully roofed
    const roofM = new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 1, map: K.tex.stone });
    const roof = (x0, x1, z0, z1) => { h.occBox((x0 + x1) / 2, RY, (z0 + z1) / 2, x1 - x0, 0.8, z1 - z0, 0); const g = K.boxGeo(x1 - x0, 0.58, z1 - z0, 2); g.translate(h.X((x0 + x1) / 2), RY + 0.29, h.Z((z0 + z1) / 2)); return g; };
    const rg = [roof(22, 29, 5, 45), roof(6, 13, 5, 45), roof(10, 25, 45, 50)];   // hall roof leaves the two corner cells open
    const rm = new THREE.Mesh(K.mergeGeos(rg), roofM); rm.castShadow = true; rm.receiveShadow = true; h.add(rm);
    // trailing vines along the open edges (decor)
    { const vg = []; for (const ex of [29, 6]) for (let z = 6; z < 45; z += 1.3) { const g = K.boxGeo(0.08, K.rr(0.6, 1.6), 0.25); g.translate(h.X(ex), RY - 0.4, h.Z(z + K.rr(-0.3, 0.3))); vg.push(g); }
      const vm = new THREE.Mesh(K.mergeGeos(vg), new THREE.MeshStandardMaterial({ color: 0x5f9a46 })); h.add(vm); }
    h.lamp(cx(Lc[0]), 0, cz(Lc[1]) + 1.2, 'shrine', 'Dawn Shrine', [1.6, -1.6]);
    { const g = new THREE.Group(); g.position.set(h.X(cx(Gc[0])), 0, h.Z(cz(Gc[1]))); h.add(g);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x4a8a4a })); stem.position.y = 0.8; g.add(stem);
      const bloom = new THREE.Group(); bloom.position.y = 1.8; g.add(bloom);
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffc860, emissiveIntensity: 1.6 })); p.scale.set(0.5, 0.16, 1.1); const a = i / 6 * 6.28; p.position.set(Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55); p.rotation.y = a; bloom.add(p); }
      bloom.add(glowSprite(K, 0xffe0a0, 4)); w.bloom = bloom;
      w.goal = { x: h.X(cx(Gc[0])), y: 0, z: h.Z(cz(Gc[1])), r: 2.6 }; }
    // v6.1: dreamy meadow in the open corridors and around the maze
    { const rs = []; for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (at(x, z) !== '#') rs.push([h.X(cx(x) - CELL / 2 + 0.6), h.Z(cz(z) - CELL / 2 + 0.6), h.X(cx(x) + CELL / 2 - 0.6), h.Z(cz(z) + CELL / 2 - 0.6)]);
      K.meadow(rs, { density: 0.9, flowers: 0.14, tint: [0.95, 1.05, 0.85] });
      K.meadow([[h.X(-30), h.Z(-30), h.X(NX * CELL + 30), h.Z(0)], [h.X(-30), h.Z(NZ * CELL), h.X(NX * CELL + 30), h.Z(NZ * CELL + 30)], [h.X(-30), h.Z(0), h.X(0), h.Z(NZ * CELL)], [h.X(NX * CELL), h.Z(0), h.X(NX * CELL + 30), h.Z(NZ * CELL)]], { density: 0.25, flowers: 0.1 });
      if (K.lib) {
        const flora = ['Clover', 'Flowers_A', 'Fern', 'Stepping_Stones'].filter(n => K.lib.has(n));
        for (let z = 1; z < NZ - 1; z++) for (const x of [1, 5]) if (at(x, z) !== '#' && flora.length) {
          if (K.rand() < 0.45) continue;
          const nm = flora[Math.floor(K.rand() * flora.length)];
          K.artInst(nm, { x: h.X(cx(x) + K.rr(-1.2, 1.2)), y: 0, z: h.Z(cz(z) + K.rr(-1.2, 1.2)), yaw: K.rand() * 6.28, s: nm === 'Stepping_Stones' ? 0.5 : K.rr(0.7, 1.1) }, { cast: false });
        }
      }
    }
    w.nav = buildNavGrid(K, h, ROWS, CELL, { start: Sc, goal: Gc });
    const E = () => K.transmit(OX + cx(5), 0.6, OZ + 25) * K.smooth(0.04, 0.14, K.sunDir.y) > 0.5, Wt = () => K.transmit(OX + cx(1), 0.6, OZ + 25) * K.smooth(0.04, 0.14, K.sunDir.y) > 0.5;
    const e1 = scanDay(K, def.day, E).filter(e => !e.on && e.f > 0.2)[0], w1 = scanDay(K, def.day, Wt).filter(e => e.on && e.f < 0.8)[0];
    w.events = []; w.marks = [];
    if (e1) { w.events.push({ f: e1.f, text: 'The east path falls into shade', go: false }); w.marks.push({ f: e1.f, color: '#ffb35c', label: 'E' }); }
    if (w1) { w.events.push({ f: w1.f, text: 'The west path comes into the sun', go: true }); w.marks.push({ f: w1.f, color: '#9ef7ff', label: 'W' }); }
    w.wOpen = w1 ? w1.f : 0.57;
  };
  def.reset = (w, K) => { w.sw = []; w.stage = 0; w.tt = 0; w.early = false; w.tl = 0; };   // review #17
  def.apply = () => {};
  // v6.1: times of day from which the entrance can still reach the goal (solver scan, tests/startscan.mjs); outside them a
  // lamp-less respawn moves on to the next dawn instead of dropping Foto into a corridor that is already dark
  def.startOK = (w, K, t) => { const f = t / def.day; return f >= 0.05 && f <= 0.40; };
  def.tick = (w, K, dt, t) => {
    w.bloom.rotation.y += dt * 0.6; w.tt += dt; w.warns = [];
    const P = K.P, px = P.pos.x - OX, pz = P.pos.z - OZ, f = t / def.day, nearL = Math.hypot(px - cx(Lc[0]), pz - cz(Lc[1])) < 4.5;
    const c = K.ctl || { touch: false, act: 'Press', rest: 'E' };
    if (w.stage === 0 && w.tt > 1.5) { w.stage = 1; K.flashHint(`Walk north along the sunlit strip of the east path (${c.touch ? 'move with the stick' : 'W'}). Stay in the light.`, 6); }
    else if (w.stage === 1 && nearL) { w.stage = 2; w.tl = w.tt; }
    else if (w.stage === 2 && w.tt - w.tl > 2.5) { w.stage = 3; K.flashHint(`A lamp keeps Foto lit. ${c.act} ${c.rest} to wait here: time flows faster while the sun moves. Watch the sundial (top right).`, 8); }
    else if (w.stage === 3 && f > 0.44) { w.stage = 4; K.flashHint('The east path has fallen into shade behind you. Keep waiting for the sun to reach the west path.', 6); }
    else if (w.stage >= 3 && w.stage <= 4 && f > w.wOpen + 0.005) { w.stage = 5; K.flashHint('The west path is in sunlight now! Walk west, then south to the First Bloom.', 7); }
    if (!w.early && w.stage >= 2 && w.stage < 5 && px < 14 && f < w.wOpen) { w.early = true; K.flashHint(`The west path is still in shade. Go back to the lamp and wait (${c.touch ? 'tap Rest' : 'E'}) until the sun swings west.`, 6); }
  };
  return def;
})();

// grid nav graph: one node per floor cell centre, 4-neighbour walk edges (used by grid mazes)
function buildNavGrid(K, h, ROWS, CELL, o) {
  const nodes = [], edges = [], id = {};
  const NZ = ROWS.length, NX = ROWS[0].length, at = (x, z) => (x < 0 || z < 0 || x >= NX || z >= NZ) ? '#' : ROWS[z][x];
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (at(x, z) !== '#') {
    id[`${x},${z}`] = nodes.length; nodes.push({ name: `(${x},${z})${at(x, z) !== '.' ? at(x, z) : ''}`, p: [h.X(x * CELL + CELL / 2), (o.y ? o.y(x, z) : 0), h.Z(z * CELL + CELL / 2)], act: o.acts ? o.acts[`${x},${z}`] : undefined });
  }
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (at(x, z) !== '#') for (const [dx, dz] of [[1, 0], [0, 1]]) {
    if (at(x + dx, z + dz) === '#') continue;
    const gate = o.doorGate ? (o.doorGate(x, z) || o.doorGate(x + dx, z + dz)) : null;
    edges.push({ a: id[`${x},${z}`], b: id[`${x + dx},${z + dz}`], kind: 'walk', gate: gate ? (w2, sw) => gate(w2, sw) : undefined, gateName: gate ? 'door' : undefined });
  }
  return { nodes, edges, start: id[`${o.start[0]},${o.start[1]}`], goal: id[`${o.goal[0]},${o.goal[1]}`], id };
}

export const LEVELS = [
  { id: 'vale', name: 'The Sunlit Vale', sub: 'The original journey to the Sun Beacon' },
  LT, L1, L2, L3, L4,
];
