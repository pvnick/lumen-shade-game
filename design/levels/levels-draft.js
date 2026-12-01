// Lumen: DRAFT maze levels (Lumen Level Designer, v1, 2026-11-30). NOT wired into the game.
// Format: identical to levels.js level defs (build/apply/tick/light/reset, nav graph from buildNavGrid), so Lumen Coder can
// paste each IIFE into levels.js. Here they are wrapped in makeDrafts(H), where H carries the private helpers of levels.js
// (helpers, switchable, buildNavGrid, scanDay, glowSprite, beamMesh, groundPlane, DIRS, DIRN). The sandbox copy used for
// solver checks appends: import { makeDrafts } from './levels-draft.js'; LEVELS.push(...makeDrafts({...}));
//
//   D1 The Hourpipe Gallery  (new: marching light pools; pure sun timing)
//   D2 Gloamcap Hollow       (new: moonpetals light only at night; day relay then night relay)
//   D3 The Rimeglass Crevasse (combination: L2 sun-eye/prism beam + L4 light-bridges; "set it now, it fires later")
export function makeDrafts(H) {
  const { helpers, switchable, buildNavGrid, scanDay, glowSprite, beamMesh, groundPlane, DIRS, DIRN } = H;
  const gridOf = MAP => { const ROWS = MAP.slice().reverse(), NX = ROWS[0].length, NZ = ROWS.length;
    const at = (x, z) => (x < 0 || z < 0 || x >= NX || z >= NZ) ? '#' : ROWS[z][x];
    const find = ch => { for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (ROWS[z][x] === ch) return [x, z]; return null; };
    const all = ch => { const o = []; for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) if (ROWS[z][x] === ch) o.push([x, z]); return o; };
    return { ROWS, NX, NZ, at, find, all }; };
  // sun "roll" angle in the east-up plane (0 = due east horizon, 90 = zenith plane, 180 = west); -1 when the sun is down
  const phiNow = K => K.sunDir.y > 0.02 ? Math.atan2(K.sunDir.y, K.sunDir.x) * 180 / Math.PI : -1;
  const phiOfF = f => { const a = Math.PI * f; return Math.atan2(0.87 * Math.sin(a), Math.cos(a)) * 180 / Math.PI; };

  // ===================================================================================================================
  // D1: The Hourpipe Gallery. A gallery cut into an amber cliff, roofed in solid stone. Six crystal sun-pipes bore through
  // the roof, each aimed at a different hour: a pipe pours a pool of sunlight onto the floor only while the sun stands in
  // its sight-line. The pools light one after another, west to east: the light marches, and Foto must march with it.
  // ===================================================================================================================
  const D1 = (() => {
    const OX = 6000, OZ = 0, CELL = 5, WALLH = 7, ROOFY = 7;
    const MAP = [
      '#########################',
      '#S.0..1..2.L.3..4..5..G##',
      '#########################',
    ];
    const { ROWS, NX, NZ, at, find } = gridOf(MAP);
    const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
    const Sc = find('S'), Gc = find('G'), Lc = find('L');
    const POOLS = [0, 1, 2, 3, 4, 5].map(k => { const c = find(String(k)), f0 = 0.20 + 0.08 * k, f1 = f0 + 0.12; return { k, c, f0, f1, p0: phiOfF(f0), p1: phiOfF(f1) }; });
    const def = {
      id: 'hourpipe-gallery', name: 'The Hourpipe Gallery', sub: 'Six sun-pipes, six hours: the light marches, and so must Foto',
      goalName: 'Amber Heart',
      intro: 'The gallery is roofed in solid amber stone. Six crystal <b>sun-pipes</b> bore through it, each aimed at a different hour. A pipe pours a <b>pool of sunlight</b> only while the sun stands in its sight-line, and the pools light one after another toward the <b>Amber Heart</b>. A pipe <b>glows before it pours</b>. Too far ahead and the dark between pools will drain you; linger and your pool goes out. <i>March with the light.</i>',
      outro: 'The Amber Heart catches the last pool, and the gallery hums with stored sunlight.',
      day: 160, night: 40, startF: 0.12, rules: { shade: 24, night: 24, dapple: 3, sun: 30 },
      theme: { skyTop: 0x5a7ab8, skyHor: 0xffd8a0, skyMix: 0.5, fog: 0x6a4a30, fogMix: 0.7, fogNear: 30, fogFar: 140, hemi: 0.7, sun: 1.1 },
      marks: POOLS.map(p => ({ f: p.f0, color: '#ffc860', label: String(p.k + 1) })),
      events: POOLS.flatMap(p => [{ f: p.f0, text: `Sun-pipe ${p.k + 1} pours`, go: true }, { f: p.f1, text: `Sun-pipe ${p.k + 1} runs dry`, go: false }]),
      start: [OX + cx(Sc[0]) + 1.2, 0, OZ + cz(Sc[1]), Math.PI / 2],
      bounds: [OX + 0.5, OX + NX * CELL - 0.5, OZ + 0.5, OZ + NZ * CELL - 0.5],
      swInit: () => [],
    };
    const poolOn = (p, phi) => phi >= p.p0 && phi <= p.p1;
    def.build = (K, w) => {
      const h = helpers(K, OX, OZ), { THREE } = K;
      w.bounds = def.bounds;
      groundPlane(K, h, 260, 0xc89a5a, { cx: NX * CELL / 2, cz: NZ * CELL / 2, flat: 70, rise: 0.5 });
      const amberM = new THREE.MeshStandardMaterial({ color: 0xc8843a, roughness: 0.7, map: K.tex.stone, normalMap: K.tex.stoneN, emissive: 0x3a1a04, emissiveIntensity: 0.6 });
      const floorM = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.85, map: K.tex.stone, normalMap: K.tex.stoneN });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(NX * CELL, NZ * CELL), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(h.X(NX * CELL / 2), 0.02, h.Z(NZ * CELL / 2)); fl.receiveShadow = true; h.add(fl);
      const geos = [];
      for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { if (at(x, z) !== '#') continue; h.col(cx(x), 0, cz(z), CELL, WALLH, CELL, 0, {}); const g = K.boxGeo(CELL, WALLH, CELL, 3); g.translate(h.X(cx(x)), WALLH / 2, h.Z(cz(z))); geos.push(g); }
      // solid roof over the whole gallery: the only light inside comes from pipes (def.light) and lamps
      h.occBox(NX * CELL / 2, ROOFY, NZ * CELL / 2, NX * CELL, 1.5, NZ * CELL, 0);
      { const g = K.boxGeo(NX * CELL, 1.5, NZ * CELL, 3); g.translate(h.X(NX * CELL / 2), ROOFY + 0.75, h.Z(NZ * CELL / 2)); geos.push(g); }
      const wm = new THREE.Mesh(K.mergeGeos(geos), amberM); wm.castShadow = wm.receiveShadow = true; h.add(wm);
      // sun-pipes: tilted crystal tubes through the roof, aimed along their hour's sun direction; a light shaft and a floor pool
      w.pipes = POOLS.map(p => {
        const a = Math.PI * (p.f0 + p.f1) / 2, d = new K.V3(Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49).normalize();
        const px = cx(p.c[0]), pz = cz(p.c[1]);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 4, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffa030, emissiveIntensity: 0.2, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
        tube.position.set(h.X(px) + d.x * 2.2, ROOFY + 0.75 + d.y * 2.2, h.Z(pz) + d.z * 2.2); tube.quaternion.setFromUnitVectors(new K.V3(0, 1, 0), d); h.add(tube);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, ROOFY, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        shaft.position.set(h.X(px), ROOFY / 2, h.Z(pz)); h.add(shaft);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.3, 32), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.5 })); ring.rotation.x = -Math.PI / 2; ring.position.set(h.X(px), 0.05, h.Z(pz)); h.add(ring);
        return { p, tube, shaft, ring };
      });
      h.lamp(cx(Sc[0]) - 1.2, 0, cz(Sc[1]), 'shrine', 'Gallery Mouth Lamp', [1.6, 0]);
      h.lamp(cx(Lc[0]), 0, cz(Lc[1]) + 1.3, 'shrine', 'Half-Hour Lamp', [0, -1.4]);
      { const g = new THREE.Group(); g.position.set(h.X(cx(Gc[0])), 0, h.Z(cz(Gc[1]))); h.add(g);
        const hp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xff9020, emissiveIntensity: 2.4, flatShading: true })); hp.position.y = 1.8; g.add(hp); g.add(glowSprite(K, 0xffc070, 5)).position.y = 1.8; w.heart = hp;
        w.goal = { x: h.X(cx(Gc[0])), y: 0, z: h.Z(cz(Gc[1])), r: 2.8 }; }
      w.nav = buildNavGrid(K, h, ROWS, CELL, { start: Sc, goal: Gc });
      w.on = POOLS.map(() => false);
    };
    def.reset = (w) => { w.sw = []; w.hint1 = w.hint2 = false; w.on = POOLS.map(() => false); };
    def.apply = (w, K, t) => { const phi = (t % (def.day + def.night)) < def.day ? phiNow(K) : -1; w.phi = phi; w.on = POOLS.map(p => poolOn(p, phi)); };
    def.light = (w, K, p) => {
      if (p.y > 3) return 0; const px = p.x - OX, pz = p.z - OZ;
      for (let i = 0; i < POOLS.length; i++) if (w.on[i]) { const c = POOLS[i].c; if (Math.abs(px - cx(c[0])) < 2.6 && Math.abs(pz - cz(c[1])) < 2.6) return 1; }
      return 0;
    };
    def.tick = (w, K, dt, t) => {
      def.apply(w, K, t);
      const f = t / def.day, P = K.P, px = P.pos.x - OX; w.warns = [];
      for (const q of w.pipes) {
        const on = w.on[q.p.k], soon = !on && f > q.p.f0 - 0.02 && f < q.p.f0, ending = on && f > q.p.f1 - 0.016;   // ~3 s pre-glow, ~2.5 s fade warning
        q.tube.material.emissiveIntensity = on ? (ending ? (Math.sin(K.animT * 22) > 0 ? 2.5 : 0.3) : 2.5) : soon ? 0.8 + 0.6 * Math.sin(K.animT * 8) : 0.2;
        q.shaft.material.opacity = on ? 0.22 : soon ? 0.05 : 0; q.ring.material.color.setHex(on ? 0xfff0b0 : soon ? 0xffc860 : 0x6a4a30);
        if (ending && Math.abs(px - cx(q.p.c[0])) < 3) w.warns.push({ key: 'pool' + q.p.k, text: `Sun-pipe ${q.p.k + 1} is running dry: step on to the next pool!` });
      }
      w.heart.rotation.y += dt * 0.6;
      if (!w.hint1 && px > cx(1) + 3) { w.hint1 = true; K.flashHint('Each sun-pipe glows just before it pours. Walk to a pool only when its pipe is glowing.', 6); }
      if (!w.hint2 && Math.abs(px - cx(Lc[0])) < 3) { w.hint2 = true; K.flashHint('The Half-Hour Lamp: if you fall behind the light, wait here (E) for the next pool.', 5); }
    };
    return def;
  })();

  // ===================================================================================================================
  // D2: Gloamcap Hollow. A sinkhole roofed by colossal moon-pale mushroom caps. By day the Ring Meadow above is sunlit and
  // the Gloam beneath the caps is the deepest shade in the world. At dusk the moonpetals in the Gloam open and glow until
  // dawn: the only way through is at night, the one time Foto would never choose.
  // ===================================================================================================================
  const D2 = (() => {
    const OX = 7000, OZ = 0, CELL = 5;
    const MAP = [
      '###############',
      '#G.m..m..m..m.#',   // the Gloam (roofed by caps)
      '#############.#',
      '#.m..m..m..m.m#',
      '#m#############',
      '#L............#',   // the Ring Meadow (open sky, low hedges)
      '#############.#',
      '#S............#',
      '###############',
    ];
    const { ROWS, NX, NZ, at, find, all } = gridOf(MAP);
    const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
    const Sc = find('S'), Gc = find('G'), Lc = find('L'), BLOOMS = all('m');
    const GLOAM_Z = 4;   // rows z >= 4 (from the south) are under the caps
    const OPEN_F = 0.93, CLOSE_F = 0.03, R = 3.0;
    const def = {
      id: 'gloamcap-hollow', name: 'Gloamcap Hollow', sub: 'Moonpetals that open only in the dark',
      goalName: 'Moon Chalice',
      intro: 'By day the shade under the giant <b>gloamcaps</b> is the deepest Foto has ever seen. But at <b>dusk</b> the <b>moonpetals</b> open, and they shine with the sun\'s own light, held through the night until <b>dawn</b>. Cross the sunny Ring Meadow, wait at the <b>Threshold Lamp</b> (E), and go when they open. Stay petal to petal: the night air drains as fast as shade. <i>Trust only the silver.</i>',
      outro: 'The Moon Chalice fills with petal-light. Foto has learned the night can be kind.',
      day: 160, night: 40, startF: 0.60, rules: { shade: 18, night: 18, dapple: 3, sun: 30 },   // starts late afternoon: Foto drops in from the Elder Canopy as the day wanes
      theme: { skyTop: 0x3a4a9a, skyHor: 0xd8c0f0, skyMix: 0.5, fog: 0x4a4070, fogMix: 0.7, fogNear: 30, fogFar: 150, hemi: 0.85, sun: 1.05 },
      marks: [{ f: OPEN_F, color: '#a8f0ff', label: '✿' }],
      events: [{ f: OPEN_F, text: 'The moonpetals open', go: true }, { f: CLOSE_F, text: 'The moonpetals close at dawn', go: false }],
      start: [OX + cx(Sc[0]) + 1.2, 0, OZ + cz(Sc[1]), Math.PI / 2],
      bounds: [OX + 0.5, OX + NX * CELL - 0.5, OZ + 0.5, OZ + NZ * CELL - 0.5],
      swInit: () => [],
    };
    const isOpen = t => { const tt = ((t % (def.day + def.night)) + def.day + def.night) % (def.day + def.night); return tt >= OPEN_F * def.day || tt < CLOSE_F * def.day; };
    def.build = (K, w) => {
      const h = helpers(K, OX, OZ), { THREE } = K;
      w.bounds = def.bounds;
      groundPlane(K, h, 280, 0x6a8a5a, { cx: NX * CELL / 2, cz: NZ * CELL / 2, flat: 60, rise: 0.6, map: K.tex.moss, normalMap: K.tex.mossN });
      const stemM = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.8 }), capM = new THREE.MeshStandardMaterial({ color: 0xd8d0f0, roughness: 0.7, emissive: 0x302850, emissiveIntensity: 0.5 });
      const hedgeM = new THREE.MeshStandardMaterial({ color: 0x5a7a4a, roughness: 1, map: K.tex.moss, normalMap: K.tex.mossN });
      const geos = [], hg = [];
      for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { if (at(x, z) !== '#') continue;
        const gl = z >= GLOAM_Z, Hh = gl ? 6 : 1.0; h.col(cx(x), 0, cz(z), CELL, Hh, CELL, 0, {});
        const g = K.boxGeo(CELL, Hh, CELL, 3); g.translate(h.X(cx(x)), Hh / 2, h.Z(cz(z))); (gl ? geos : hg).push(g); }
      h.add(new THREE.Mesh(K.mergeGeos(geos), stemM)).castShadow = true; h.add(new THREE.Mesh(K.mergeGeos(hg), hedgeM));
      // the gloamcaps: one solid canopy over the Gloam rows (z >= 4) plus visual caps
      const z0 = GLOAM_Z * CELL - 1, z1 = NZ * CELL;
      h.occBox(NX * CELL / 2, 6, (z0 + z1) / 2, NX * CELL + 12, 1.2, z1 - z0 + 4, 0);
      for (let i = 0; i < 9; i++) { const x = (i + 0.5) * NX * CELL / 9, z = (z0 + z1) / 2 + (i % 2 ? 3 : -3), r = 6 + (i % 3);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), capM); cap.scale.y = 0.35; cap.position.set(h.X(x), 6.4, h.Z(z)); cap.castShadow = true; h.add(cap); }
      // moonpetals
      const petM = new THREE.MeshStandardMaterial({ color: 0xd8f8ff, emissive: 0x60d8ff, emissiveIntensity: 0.1, side: THREE.DoubleSide });
      w.blooms = BLOOMS.map(([x, z]) => { const g = new THREE.Group(); g.position.set(h.X(cx(x)), 0, h.Z(cz(z))); h.add(g);
        const head = new THREE.Group(); head.position.y = 0.9; g.add(head);
        for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), petM); p.scale.set(0.45, 0.12, 1); const a = i / 6 * 6.28; p.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); p.rotation.y = a; head.add(p); }
        const L = new THREE.PointLight(0x80e0ff, 0, 7, 1.6); L.position.y = 1.1; g.add(L); const sp = glowSprite(K, 0x9ff0ff, 3); sp.position.y = 1; g.add(sp);
        return { g, head, L, sp }; });
      h.lamp(cx(Sc[0]) - 1.2, 0, cz(Sc[1]), 'post', 'Meadow Gate Lantern', [1.6, 0]);
      h.lamp(cx(Lc[0]), 0, cz(Lc[1]) - 1.2, 'shrine', 'Threshold Lamp', [1.4, 0.4]);
      { const g = new THREE.Group(); g.position.set(h.X(cx(Gc[0])), 0, h.Z(cz(Gc[1]))); h.add(g);
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.3, 1.2, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xe0f0ff, emissive: 0x80c0ff, emissiveIntensity: 1.5, side: THREE.DoubleSide })); ch.position.y = 1.6; g.add(ch);
        g.add(glowSprite(K, 0xa0d8ff, 5)).position.y = 1.8; w.chalice = ch;
        w.goal = { x: h.X(cx(Gc[0])), y: 0, z: h.Z(cz(Gc[1])), r: 2.6 }; }
      w.nav = buildNavGrid(K, h, ROWS, CELL, { start: Sc, goal: Gc });
      w.open = false;
    };
    def.reset = (w) => { w.sw = []; w.hint1 = w.hint2 = false; w.open = false; };
    def.apply = (w, K, t) => { w.open = isOpen(t); };
    def.light = (w, K, p) => {
      if (!w.open || p.y > 3) return 0; const px = p.x - OX, pz = p.z - OZ;
      for (const [x, z] of BLOOMS) if (Math.hypot(px - cx(x), pz - cz(z)) < R) return 1;
      return 0;
    };
    def.tick = (w, K, dt, t) => {
      def.apply(w, K, t);
      const CYC = def.day + def.night, tt = ((t % CYC) + CYC) % CYC, P = K.P, pz = P.pos.z - OZ;
      const toClose = (CLOSE_F * def.day - tt + CYC) % CYC, closing = w.open && toClose < 3, budding = !w.open && tt > (OPEN_F - 0.03) * def.day && tt < OPEN_F * def.day;
      w.warns = []; if (closing && pz > GLOAM_Z * CELL - 2) w.warns.push({ key: 'dawn', text: 'Dawn is coming: the moonpetals are closing!' });
      for (const b of w.blooms) { const k = w.open ? (closing ? (Math.sin(K.animT * 20) > 0 ? 1 : 0.2) : 1) : budding ? 0.3 + 0.2 * Math.sin(K.animT * 6) : 0;
        b.L.intensity = 10 * k; b.sp.material.opacity = 0.75 * k; b.head.scale.setScalar(0.4 + 0.6 * (w.open ? 1 : budding ? 0.4 : 0)); }
      w.chalice.rotation.y += dt * 0.5;
      if (!w.hint1 && pz > (GLOAM_Z - 1) * CELL && !w.open) { w.hint1 = true; K.flashHint('The Gloam is lightless by day. Wait at the Threshold Lamp (E): the moonpetals open at dusk.', 6); }
      if (!w.hint2 && w.open && pz > GLOAM_Z * CELL - 2) { w.hint2 = true; K.flashHint('The moonpetals are open. Go petal to petal: the dark between them drains.', 5); }
    };
    return def;
  })();

  // ===================================================================================================================
  // D3: The Rimeglass Crevasse. Glacier shelves over bottomless crevasses. Light-bridge A (start shelf -> middle shelf) is
  // held by a sun-anchor that only sees the MORNING sun (an ice ridge blocks it from late morning on). Light-bridge B
  // (middle shelf -> goal) has no sun of its own: its frost socket must be fed by a beam. The only beam comes from the
  // sun-eye on the START shelf, which sleeps behind its own ridge until the AFTERNOON, through a prism on the middle shelf.
  // The catch: aim the sun-eye before you cross, because when it wakes you will be on the other side.
  // ===================================================================================================================
  const D3 = (() => {
    const OX = 8000, OZ = 0, CELL = 5;
    const MAP = [
      '~~~~~~~~~~~~',
      '~~~~G..~~~~~',   // goal shelf
      '~~~~...~~~~~',
      '~~~~~b~~~~~~',   // light-bridge B (fed by the beam on socket R)
      '~~~~~b~~~~~~',
      '~~.L....~~~~',   // middle shelf
      '~~....P.R~~~',
      '~~~~a~~~~~~~',   // light-bridge A (sun-anchor Q)
      '~~~~a~~~~~~~',
      '~~.Q.....~~~',   // start shelf
      '~^^^.....~~~',
      '~~.lS.K..~~~',
      '~~~~~~^^^~~~',
    ];
    const { ROWS, NX, NZ, at, find, all } = gridOf(MAP);
    const cx = x => x * CELL + CELL / 2, cz = z => z * CELL + CELL / 2;
    const Sc = find('S'), Gc = find('G'), Lc = find('L'), lc = find('l'), Kc = find('K'), Pc = find('P'), Rc = find('R'), Qc = find('Q');
    const RIDGES = all('^'), BA = all('a'), BB = all('b');
    const EYE_Y = 1.45, ANC_Y = 1.6, RIDGE_H = 8;
    // ice spires (occluders): one just east of the start shelf hides the sun-eye from the low dawn sun (anchor Q, further
    // north, sees over it), one west of anchor Q hides it from the low evening sun
    const SPIRES = [[cx(Kc[0]) + 15, cz(Kc[1]) - 1.5, 4, 9, 9], [cx(Qc[0]) - 17, cz(Qc[1]) - 2, 6, 30, 16]];   // x, z, w, h, d
    const def = {
      id: 'rimeglass-crevasse', name: 'The Rimeglass Crevasse', sub: 'Aim the sun-eye now: when it wakes you will be gone',
      goalName: 'Rime Lantern',
      intro: 'Glacier shelves hang over bottomless crevasses. <b>Light-bridge A</b> holds while its <b>sun-anchor</b> sees the sun, and an ice ridge hides it from late morning on. <b>Light-bridge B</b> has no sun of its own: only a <b>beam</b> on its frost socket holds it. The one <b>sun-eye</b> sleeps behind its ridge until the <b>afternoon</b>, and it stands on the start shelf. Turn it (F) <b>before you cross</b>: when it wakes, you will be on the other side.',
      outro: 'The Rime Lantern kindles, and the whole glacier glows blue-gold.',
      day: 160, night: 40, startF: 0.10, rules: { shade: 16, night: 16, dapple: 3, sun: 30 },
      theme: { skyTop: 0x3a7ad8, skyHor: 0xe0f0ff, skyMix: 0.45, fog: 0xd8e8f8, fogMix: 0.5, fogNear: 60, fogFar: 240, hemi: 1.05, sun: 1.15 },
      marks: [],
      start: [OX + cx(Sc[0]), 0, OZ + cz(Sc[1]), 0],
      bounds: [OX - 30, OX + NX * CELL + 30, OZ - 30, OZ + NZ * CELL + 30],
      floorY: -1e9, killY: -5,
      swInit: () => [3, 0],   // sun-eye faces west (into the ridge), prism faces north
      swAffectsLight: true,
    };
    def.build = (K, w) => {
      const h = helpers(K, OX, OZ), { THREE } = K;
      w.bounds = def.bounds;
      { const g = new THREE.PlaneGeometry(600, 600, 30, 30); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1a2a4a, roughness: 1, emissive: 0x0a1428, emissiveIntensity: 0.6 })); m.position.set(h.X(NX * CELL / 2), -30, h.Z(NZ * CELL / 2)); h.add(m); }
      const iceM = new THREE.MeshStandardMaterial({ color: 0xd8ecff, roughness: 0.35, metalness: 0.05, map: K.tex.cloudRock, normalMap: K.tex.cloudRockN, emissive: 0x284868, emissiveIntensity: 0.25 });
      const ridgeM = new THREE.MeshStandardMaterial({ color: 0x9ac8f0, roughness: 0.2, transparent: true, opacity: 0.92, emissive: 0x204060, emissiveIntensity: 0.4, flatShading: true });
      const sg = [], rg = [];
      for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { const c = at(x, z);
        if (c === '~' || c === 'a' || c === 'b') continue;
        if (c === '^') { h.col(cx(x), -6, cz(z), CELL, RIDGE_H + 6, CELL, 0, {}); const g = K.boxGeo(CELL, RIDGE_H + 6, CELL, 3); g.translate(h.X(cx(x)), (RIDGE_H - 6) / 2, h.Z(cz(z))); rg.push(g); continue; }
        h.col(cx(x), -6, cz(z), CELL, 6, CELL, 0, { occlude: false }); const g = K.boxGeo(CELL, 6, CELL, 3); g.translate(h.X(cx(x)), -3, h.Z(cz(z))); sg.push(g); }
      for (const [x, z, wd, ht, dp] of SPIRES) { h.col(x, -20, z, wd, ht + 20, dp, 0, {}); const g = K.boxGeo(wd, ht + 20, dp, 3); g.translate(h.X(x), (ht - 20) / 2, h.Z(z)); rg.push(g); }
      h.add(new THREE.Mesh(K.mergeGeos(sg), iceM)).receiveShadow = true;
      const rm = h.add(new THREE.Mesh(K.mergeGeos(rg), ridgeM)); rm.castShadow = true;
      // light-bridges over the crevasses (one deck per bridge, spanning its cells)
      const lightBridge = (cells) => { const xs = cells.map(c => cx(c[0])), zs = cells.map(c => cz(c[1])); const mx = (Math.min(...xs) + Math.max(...xs)) / 2, z0 = Math.min(...zs) - CELL / 2, z1 = Math.max(...zs) + CELL / 2, L = z1 - z0;
        const b = h.col(mx, -0.25, (z0 + z1) / 2, 2.2, 0.25, L + 0.4, 0, { thin: true, occlude: false });
        const deck = h.mesh(new THREE.BoxGeometry(2.2, 0.12, L), new THREE.MeshBasicMaterial({ color: 0xa8e8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: K.glowTex }), mx, -0.1, (z0 + z1) / 2, 1, 1, 1, 0, false);
        return { on: switchable(b), deck, a: 0, wasOn: false }; };
      w.lbA = lightBridge(BA); w.lbB = lightBridge(BB);
      // crystals: sun-eye K (turnable), prism P (turnable), anchor Q (fixed, sun-fed), frost socket R (fixed, beam-fed)
      const mk = (c, col, y, turn) => { const g = new THREE.Group(); g.position.set(h.X(cx(c[0])), 0, h.Z(cz(c[1]))); h.add(g);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.8, 8), iceM); ped.position.y = 0.4; g.add(ped);
        const head = new THREE.Group(); head.position.y = y; g.add(head);
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4, roughness: 0.15, flatShading: true })); cr.scale.set(1, 1.4, 1); head.add(cr);
        if (turn) { const ar = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: col, emissiveIntensity: 2 })); ar.rotation.x = Math.PI / 2; ar.position.z = 0.75; head.add(ar); }
        K.colCyl(h.X(cx(c[0])), h.Z(cz(c[1])), 0.7, 0, 1.8); return { g, head, cr }; };
      w.eye = mk(Kc, 0xffd27a, EYE_Y, true); w.prism = mk(Pc, 0x9ef7ff, EYE_Y, true); w.anQ = mk(Qc, 0xfff0a0, ANC_Y, false); w.sockR = mk(Rc, 0xa0d8ff, EYE_Y, false);
      const turn = (i, nm, c) => ({ pos: h.v(cx(c[0]), 0, cz(c[1])), r: 2.3, label: () => `turn the ${nm} (now facing ${DIRN[w.sw[i]]})`, use: () => { w.sw[i] = (w.sw[i] + 1) % 4; }, say: () => `The ${nm} now faces ${DIRN[w.sw[i]]}.` });
      w.inter.push(turn(0, 'sun-eye', Kc), turn(1, 'prism', Pc));
      w.beamMeshes = [0, 1].map(() => { const m = beamMesh(K, 0xffe9a0); h.add(m); return m; }); w.segs = [];
      h.lamp(cx(lc[0]), 0, cz(lc[1]), 'shrine', 'Rimehearth', [1.6, 0]);
      h.lamp(cx(Lc[0]), 0, cz(Lc[1]), 'shrine', 'Mid-Shelf Lamp', [1.6, 0]);
      { const g = new THREE.Group(); g.position.set(h.X(cx(Gc[0])), 0, h.Z(cz(Gc[1]))); h.add(g);
        const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0xe0f4ff, emissive: 0x80c8ff, emissiveIntensity: 2.4, flatShading: true })); o.position.y = 2; o.scale.y = 1.5; g.add(o); g.add(glowSprite(K, 0xb0e0ff, 5)).position.y = 2; w.lantern = o;
        w.goal = { x: h.X(cx(Gc[0])), y: 0, z: h.Z(cz(Gc[1])), r: 2.6 }; }
      const navRows = ROWS.map(r => r.replace(/[~^]/g, '#'));
      w.nav = buildNavGrid(K, h, navRows, CELL, {
        doorGate: (x, z) => { const c = at(x, z); return c === 'a' ? (w2 => w2.lbAOn) : c === 'b' ? (w2 => w2.lbBOn) : null; },
        acts: { [`${Kc[0]},${Kc[1]}`]: { sw: 0, kind: 'cycle', n: 4, label: 'turn the sun-eye' }, [`${Pc[0]},${Pc[1]}`]: { sw: 1, kind: 'cycle', n: 4, label: 'turn the prism' } },
        start: Sc, goal: Gc });
      for (const e of w.nav.edges) if (e.gate) { const nm = w.nav.nodes[e.a].name + w.nav.nodes[e.b].name; e.gateAll = true; e.gateName = nm.includes('a') && !nm.includes('b') ? 'light-bridge A' : 'light-bridge B'; }
      const evE = scanDay(K, def.day, () => K.smooth(0.04, 0.14, K.sunDir.y) * K.transmit(OX + cx(Kc[0]), EYE_Y, OZ + cz(Kc[1])) > 0.5);
      const evQ = scanDay(K, def.day, () => K.smooth(0.04, 0.14, K.sunDir.y) * K.transmit(OX + cx(Qc[0]), ANC_Y, OZ + cz(Qc[1])) > 0.5);
      w.scan = { eye: evE, anchorQ: evQ };
      w.events = [...evQ.map(e => ({ f: e.f, go: !!e.on, text: e.on ? 'Light-bridge A forms' : 'Light-bridge A fades' })), ...evE.map(e => ({ f: e.f, go: !!e.on, text: e.on ? 'The sun-eye wakes' : 'The sun-eye sleeps' }))];
      w.marks = [...evQ.filter(e => e.on).map(e => ({ f: e.f, color: '#fff0a0', label: 'A' })), ...evE.filter(e => e.on).map(e => ({ f: e.f, color: '#ffd27a', label: '☀' }))];
    };
    def.reset = (w) => { w.sw = def.swInit(); w.hint1 = w.hint2 = w.hint3 = false; w.segs.length = 0; for (const b of [w.lbA, w.lbB]) { b.a = 0; b.wasOn = false; } };
    // pure in (t, sw): sun-anchor Q from the sun; beam from the eye (if sunlit) along the grid, bent by the prism, onto socket R
    def.apply = (w, K, t, instant, sw = w.sw) => {
      const up = K.smooth(0.04, 0.14, K.sunDir.y);
      w.qLit = up > 0 && K.transmit(OX + cx(Qc[0]), ANC_Y, OZ + cz(Qc[1])) * up > 0.5;
      w.eyeLit = up > 0 && K.transmit(OX + cx(Kc[0]), EYE_Y, OZ + cz(Kc[1])) * up > 0.5;
      w.segs.length = 0; w.rLit = false;
      if (w.eyeLit) { let x = Kc[0], z = Kc[1], d = sw[0], sx = cx(x), sz = cz(z), guard = 0, bends = 0;
        while (guard++ < 30) { const nx = x + DIRS[d][0], nz = z + DIRS[d][1];
          if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ || at(nx, nz) === '^' || at(nx, nz) === 'K') { w.segs.push([sx, sz, cx(x) + DIRS[d][0] * 2.5, cz(z) + DIRS[d][1] * 2.5]); break; }
          x = nx; z = nz; const c = at(x, z);
          if (c === 'R') { w.segs.push([sx, sz, cx(x), cz(z)]); w.rLit = true; break; }
          if (c === 'Q') { w.segs.push([sx, sz, cx(x), cz(z)]); break; }
          if (c === 'P' && bends === 0) { w.segs.push([sx, sz, cx(x), cz(z)]); sx = cx(x); sz = cz(z); d = sw[1]; bends++; } } }
      w.lbAOn = w.qLit; w.lbBOn = w.rLit; w.lbA.on(w.lbAOn); w.lbB.on(w.lbBOn);
    };
    def.light = (w, K, p) => {
      if (p.y > 2.5 || p.y < -0.5) return 0;
      for (const [ax, az, bx, bz] of w.segs) { const px = p.x - OX, pz = p.z - OZ, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const tt = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)); if (Math.hypot(ax + dx * tt - px, az + dz * tt - pz) < 1.1) return 1; }
      return 0;
    };
    def.tick = (w, K, dt, t) => {
      def.apply(w, K, t, false);
      const LEAD = 2.3; K.setSunAt(t + LEAD); const segs = w.segs.slice(); def.apply(w, K, t + LEAD, true); const fA = w.lbAOn, fB = w.lbBOn; w.segs.length = 0; segs.forEach(s => w.segs.push(s)); K.setSunAt(t); def.apply(w, K, t, true);
      w.warns = []; const wA = w.lbAOn && !fA, wB = w.lbBOn && !fB;
      if (wA) w.warns.push({ key: 'lbA', text: 'The ridge is reaching the sun-anchor: light-bridge A is about to fade!' });
      if (wB) w.warns.push({ key: 'lbB', text: 'The sun-eye is losing the sun: light-bridge B is about to fade!' });
      for (const [b, on, warn] of [[w.lbA, w.lbAOn, wA], [w.lbB, w.lbBOn, wB]]) { if (on && !b.wasOn) K.sfx('open'); b.wasOn = on; b.a += ((on ? 1 : 0) - b.a) * Math.min(1, dt * 5);
        const fl = warn ? (Math.sin(K.animT * 26) > 0 ? 1 : 0.35) : 1; b.deck.material.opacity = (0.05 + 0.5 * b.a) * fl; b.deck.material.color.setHex(warn ? 0xff9a50 : 0xa8e8ff); b.deck.visible = b.a > 0.02; }
      const yawOf = d => Math.atan2(DIRS[d][0], DIRS[d][1]);
      for (const [i, c] of [[0, w.eye], [1, w.prism]]) { let dy = yawOf(w.sw[i]) - c.head.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.head.rotation.y += dy * Math.min(1, dt * 8); }
      w.eye.cr.material.emissiveIntensity = w.eyeLit ? 3 : 0.4; w.prism.cr.material.emissiveIntensity = w.segs.length > 1 ? 2.5 : 0.4;
      w.anQ.cr.material.emissiveIntensity = w.qLit ? 2.5 : 0.25; w.sockR.cr.material.emissiveIntensity = w.rLit ? 3 : 0.25; w.lantern.rotation.y += dt * 0.6;
      w.beamMeshes.forEach((m, i) => { const s = w.segs[i]; if (!s) { m.visible = false; return; } m.visible = true; m.position.set(OX + s[0], EYE_Y, OZ + s[1]); m.scale.set(1, 1, Math.max(0.01, Math.hypot(s[2] - s[0], s[3] - s[1]))); m.rotation.y = Math.atan2(s[2] - s[0], s[3] - s[1]); });
      const P = K.P, px = P.pos.x - OX, pz = P.pos.z - OZ;
      if (!w.hint1 && Math.hypot(px - cx(Kc[0]), pz - cz(Kc[1])) < 5) { w.hint1 = true; K.flashHint(w.eyeLit ? 'The sun-eye is awake. Where would its beam need to go?' : 'The sun-eye sleeps behind its ridge until the afternoon. Turn it now (F): you will not be here when it wakes.', 7); }
      if (!w.hint2 && Math.hypot(px - cx(Pc[0]), pz - cz(Pc[1])) < 5) { w.hint2 = true; K.flashHint('A prism. A beam arriving from the south can be turned toward the frost socket of light-bridge B.', 6); }
      if (!w.hint3 && pz > cz(Lc[1]) - 3 && pz < cz(Lc[1]) + 6 && w.sw[0] !== 0 && !w.eyeLit) { w.hint3 = true; K.flashHint('The sun-eye on the start shelf does not face this way. Bridge A returns each morning.', 6); }
    };
    return def;
  })();

  return [D1, D2, D3];
}
