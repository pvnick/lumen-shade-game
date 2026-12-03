// Lumen L1 shade fingers (prototype, branch l1-shade-fingers).
// The ordinary shadow of a tree / rock / wall stretches into long tapering fingers that curl inward toward Foto.
// ONE triangle list per hand is both the drawn mesh and the drain test (pointInTris), so "what is drawn is what
// drains" holds by construction. Every vertex and every sample across a finger's width is checked against the same
// obstacle set (walls, fences, logs, hedges, trunks, rocks, water, lamp wards, sun patches, hold spots, steep
// terrain); a finger ends (with a tip) before it would touch one, so fingers never pass through objects.
// All coordinates are level-local XZ metres (world = local + origin).

const TAU = Math.PI * 2;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = u => u * u * (3 - 2 * u);

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// Obstacles: { t:'c', x, z, r, id } circle | { t:'s', ax, az, bx, bz, h, id } thick segment | { t:'b', x, z, hw, hd, yaw, id } box
export function makeObstacles(list, groundAt = null, maxStep = 0.55) {
  const blockedObj = (o, x, z, pad) => {
    if (o.t === 'c') return Math.hypot(x - o.x, z - o.z) < o.r + pad;
    if (o.t === 's') return segDist(x, z, o.ax, o.az, o.bx, o.bz) < o.h + pad;
    const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), px = x - o.x, pz = z - o.z;
    const bx = c * px - s * pz, bz = s * px + c * pz;
    return Math.abs(bx) < o.hw + pad && Math.abs(bz) < o.hd + pad;
  };
  return {
    list,
    groundAt,
    maxStep,
    hitId(x, z, pad = 0.1, ignore = null) {
      for (const o of list) {
        if (ignore && o.id && ignore.includes(o.id)) continue;
        if (blockedObj(o, x, z, pad)) return o.id || o.t;
      }
      return null;
    },
    blocked(x, z, pad = 0.1, ignore = null) { return this.hitId(x, z, pad, ignore) !== null; },
    // terrain: a finger stays flat on the ground; it ends at a ledge / steep rise instead of climbing it
    steep(x0, z0, x1, z1) {
      if (!groundAt) return false;
      return Math.abs(groundAt(x1, z1) - groundAt(x0, z0)) > maxStep * Math.max(0.2, Math.hypot(x1 - x0, z1 - z0)) / 0.45;
    },
  };
}

// Out buffer: tris (x,z per vertex, 3 verts per tri), edge (per vertex: 0 at the outline, 1 on the spine), shade (telegraph 0..1)
export function makeOut() { return { tris: [], edge: [], shade: [], tips: [], lay: [], L: 0 }; }

function pushTri(out, ax, az, ea, bx, bz, eb, cx, cz, ec, sh) {
  // skip degenerate tris (zero area) so the drawn and the tested set stay identical and well-formed
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  out.tris.push(ax, az, bx, bz, cx, cz);
  out.edge.push(ea, eb, ec);
  out.shade.push(sh, sh, sh);
  const L = out.L || 0; out.lay && out.lay.push(L, L, L);
}

// Star-shaped lobe (palm / closing pool): rays from (cx, cz), starting at r0 (outside the trunk), marched until an
// obstacle, a ledge or rmax(phi). r0 = 0 gives a full fan (pool under Foto).
function buildLobe(out, cx, cz, rmaxFn, obst, ignore, sh, M = 30, r0 = 0) {
  out.L = (out.L || 0) + 1;
  const step = 0.22;
  const march = (phi) => {
    const rmax = rmaxFn(phi), dx = Math.cos(phi), dz = Math.sin(phi);
    let r = r0, px = cx + dx * r0, pz = cz + dz * r0;
    if (obst.blocked(px, pz, 0.1, ignore)) return -1;
    while (r < rmax) {
      const nr = Math.min(rmax, r + step), nx = cx + dx * nr, nz = cz + dz * nr;
      if (obst.blocked(nx, nz, 0.1, ignore) || obst.steep(px, pz, nx, nz)) break;
      r = nr; px = nx; pz = nz;
    }
    return r;
  };
  if (r0 <= 0 && obst.blocked(cx, cz, 0.1, ignore)) return;
  const R = [];
  for (let j = 0; j < M; j++) {
    const phi = j / M * TAU;
    // take the min with the half-angle neighbours so no obstacle can hide between two rays
    const a = march(phi), b = march(phi + Math.PI / M), c = march(phi - Math.PI / M);
    R.push((a < 0 || b < 0 || c < 0) ? -1 : Math.min(a, b, c));
  }
  const P = (phi, r) => [cx + Math.cos(phi) * r, cz + Math.sin(phi) * r];
  for (let j = 0; j < M; j++) {
    const k = (j + 1) % M, a0 = j / M * TAU, a1 = (j + 1) / M * TAU;
    const ra = R[j], rb = R[k];
    if (ra < 0 || rb < 0) continue;
    if (ra - r0 < 0.05 && rb - r0 < 0.05) continue;
    const ma = r0 + (ra - r0) * 0.5, mb = r0 + (rb - r0) * 0.5;
    const [ox0, oz0] = P(a0, ra), [ox1, oz1] = P(a1, rb), [mx0, mz0] = P(a0, ma), [mx1, mz1] = P(a1, mb);
    if (r0 <= 0) {
      pushTri(out, cx, cz, 1, mx0, mz0, 1, mx1, mz1, 1, sh);
    } else {
      const [ix0, iz0] = P(a0, r0), [ix1, iz1] = P(a1, r0);
      pushTri(out, ix0, iz0, 1, mx0, mz0, 1, mx1, mz1, 1, sh);
      pushTri(out, ix0, iz0, 1, mx1, mz1, 1, ix1, iz1, 1, sh);
    }
    pushTri(out, mx0, mz0, 1, ox0, oz0, 0, ox1, oz1, 0, sh);
    pushTri(out, mx0, mz0, 1, ox1, oz1, 0, mx1, mz1, 1, sh);
  }
}

// One finger: a curling, tapering strip (3 columns: left edge, spine, right edge) from (sx, sz) heading a.
// curl (rad) bends the heading toward the tip (u^2.2), so outer fingers hook inward like a grasping hand.
function buildFinger(out, sx, sz, a, len, w0, curl, obst, ignore, sh) {
  out.L = (out.L || 0) + 1;
  const ds = 0.42;
  const N = Math.max(2, Math.ceil(len / ds));
  const across = (x, z, h, w) => {
    const nx = -Math.sin(h), nz = Math.cos(h);
    return [x + nx * w * 0.5, z + nz * w * 0.5, x - nx * w * 0.5, z - nz * w * 0.5, nx, nz];
  };
  const free = (x, z, h, w) => {
    const nx = -Math.sin(h), nz = Math.cos(h);
    for (const f of [-0.5, -0.25, 0, 0.25, 0.5]) if (obst.blocked(x + nx * w * f, z + nz * w * f, 0.1, ignore)) return false;
    return true;
  };
  const width = u => w0 * Math.sqrt(Math.max(0, 1 - Math.pow(u, 1.7))) * (1 - 0.3 * u) * (1 + 0.12 * Math.sin(u * Math.PI * 2.2));
  let x = sx, z = sz, h = a;
  if (!free(x, z, h, width(0))) return false;
  let [lx, lz, rx, rz] = across(x, z, h, width(0));
  for (let k = 1; k <= N; k++) {
    const u = k / N, du = len / N;
    const nh = a + curl * Math.pow(u, 2.2);
    const nx = x + Math.cos(nh) * du, nz = z + Math.sin(nh) * du;
    const wk = k === N ? 0 : width(u);
    const okStep = free(nx, nz, nh, wk) && !obst.steep(x, z, nx, nz);
    if (!okStep || k === N) {
      // close with a tip: as far as the free space allows (0.32 m max)
      let tx = x + Math.cos(nh) * 0.32, tz = z + Math.sin(nh) * 0.32;
      if (!okStep && (obst.blocked(tx, tz, 0.1, ignore) || obst.steep(x, z, tx, tz))) { tx = x + Math.cos(nh) * 0.08; tz = z + Math.sin(nh) * 0.08; if (obst.blocked(tx, tz, 0.1, ignore)) { tx = x; tz = z; } }
      if (k === N && okStep) { tx = nx; tz = nz; }
      pushTri(out, lx, lz, 0, x, z, 1, tx, tz, 0.2, sh);
      pushTri(out, x, z, 1, rx, rz, 0, tx, tz, 0.2, sh);
      out.tips.push(tx, tz);
      return true;
    }
    const [nlx, nlz, nrx, nrz] = across(nx, nz, nh, wk);
    pushTri(out, lx, lz, 0, x, z, 1, nx, nz, 1, sh);
    pushTri(out, lx, lz, 0, nx, nz, 1, nlx, nlz, 0, sh);
    pushTri(out, x, z, 1, rx, rz, 0, nrx, nrz, 0, sh);
    pushTri(out, x, z, 1, nrx, nrz, 0, nx, nz, 1, sh);
    x = nx; z = nz; h = nh; lx = nlx; lz = nlz; rx = nrx; rz = nrz;
  }
  return true;
}

// A hand: palm lobe (the ordinary shadow) + fingers fanned around dir. H = { cx, cz, palmR, elong, dir, ignore, fingers:[{a, len, w, curl}], pool }
export function buildHand(out, H, obst) {
  const sh = H.shade ?? 0;
  const elong = H.elong ?? 0.35;
  buildLobe(out, H.cx, H.cz, phi => H.palmR * (1 + elong * Math.pow(Math.max(0, Math.cos(phi - H.dir)), 2)), obst, H.ignore || null, sh, 30, H.r0 || 0);
  for (const f of H.fingers) {
    const sr = H.palmR * (0.62 + elong * 0.5 * Math.pow(Math.max(0, Math.cos(f.a - H.dir)), 2));
    // start inside the palm so the finger is continuous with the shadow; must be on free ground
    let sx = H.cx + Math.cos(f.a) * sr, sz = H.cz + Math.sin(f.a) * sr;
    buildFinger(out, sx, sz, f.a, f.len, f.w, f.curl || 0, obst, f.ignore || null, f.shade ?? sh);
  }
  if (H.pool && H.pool.r > 0.05) buildLobe(out, H.pool.x, H.pool.z, () => H.pool.r, obst, null, H.pool.shade ?? sh, 22);
  return out;
}

// Fan helper: n fingers spread ±spread around dir; outer fingers curl inward (toward dir).
export function fan(dir, n, spread, lens, w, curlOuter, opts = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const a = dir + t * spread;
    const len = Array.isArray(lens) ? lens[i] : lens * (1 - 0.18 * t * t);
    const curl = -Math.sign(t) * curlOuter * Math.pow(Math.abs(t), 0.8) + (opts.twist || 0);
    out.push({ a, len, w: (Array.isArray(w) ? w[i] : w * (1 - 0.15 * Math.abs(t))), curl });
  }
  return out;
}

export function trisBBox(tris) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < tris.length; i += 2) {
    const x = tris[i], z = tris[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

// Exact point-in-triangle-list test (inclusive edges). This is THE drain test for every finger.
export function pointInTris(tris, x, z, bbox = null) {
  if (bbox && (x < bbox[0] || x > bbox[2] || z < bbox[1] || z > bbox[3])) return false;
  for (let i = 0; i < tris.length; i += 6) {
    const ax = tris[i], az = tris[i + 1], bx = tris[i + 2], bz = tris[i + 3], cx = tris[i + 4], cz = tris[i + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
    const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
    const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(neg && pos)) return true;
  }
  return false;
}

// Uniform-grid index over a triangle list (1 m cells): same triangles, faster lookup for the solver.
export function indexTris(tris, cell = 1) {
  const bbox = trisBBox(tris);
  const nx = Math.max(1, Math.ceil((bbox[2] - bbox[0]) / cell) + 1), nz = Math.max(1, Math.ceil((bbox[3] - bbox[1]) / cell) + 1);
  const cells = new Array(nx * nz);
  for (let i = 0; i < tris.length; i += 6) {
    const x0 = Math.min(tris[i], tris[i + 2], tris[i + 4]), x1 = Math.max(tris[i], tris[i + 2], tris[i + 4]);
    const z0 = Math.min(tris[i + 1], tris[i + 3], tris[i + 5]), z1 = Math.max(tris[i + 1], tris[i + 3], tris[i + 5]);
    for (let cx = Math.floor((x0 - bbox[0]) / cell); cx <= Math.floor((x1 - bbox[0]) / cell); cx++)
      for (let cz = Math.floor((z0 - bbox[1]) / cell); cz <= Math.floor((z1 - bbox[1]) / cell); cz++)
        (cells[cz * nx + cx] ||= []).push(i);
  }
  return { bbox, cell, nx, nz, cells };
}
export function pointInTrisIdx(tris, idx, x, z) {
  const b = idx.bbox;
  if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
  const c = idx.cells[Math.floor((z - b[1]) / idx.cell) * idx.nx + Math.floor((x - b[0]) / idx.cell)];
  if (!c) return false;
  for (const i of c) {
    const ax = tris[i], az = tris[i + 1], bx = tris[i + 2], bz = tris[i + 3], cx = tris[i + 4], cz = tris[i + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
    const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
    const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
  }
  return false;
}

export function trisDist(tris, x, z) {
  if (pointInTris(tris, x, z)) return 0;
  let best = Infinity;
  for (let i = 0; i < tris.length; i += 6) {
    for (let e = 0; e < 3; e++) {
      const a = i + e * 2, b = i + ((e + 1) % 3) * 2;
      const d = segDist(x, z, tris[a], tris[a + 1], tris[b], tris[b + 1]);
      if (d < best) best = d;
    }
  }
  return best;
}

// ------------------------------------------------------------------ runtime (THREE): one mesh, one draw call
// Linger timings (seconds) — generous: walking past never triggers; a reacting player always gets out.
export const FINGER_TIMING = Object.freeze({ linger: 3.0, stir: 2.4, close: 0.7, hold: 2.0, retract: 1.2, cooldown: 3.5 });

export function createShadeFingers(K, w, cfg) {
  const { THREE } = K;
  const [OX, OZ] = cfg.origin;
  const obst = cfg.obstacles;
  const T = cfg.timing || FINGER_TIMING;
  const gAt = (lx, lz) => K.groundAt(OX + lx, OZ + lz);

  // static hands (zones) come in as finished triangle lists; we only draw them
  const staticParts = cfg.staticParts;   // [{ id, tris, edge, shade }]
  const sources = cfg.sources.map(s => ({ ...s, st: 'idle', t: 0, linger: 0, p: 0, aim: null, target: null, cool: 0, dynOut: makeOut(), dynBBox: null }));

  const MAXV = 24000;
  const pos = new Float32Array(MAXV * 3), edge = new Float32Array(MAXV), shade = new Float32Array(MAXV);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3); posAttr.setUsage(THREE.DynamicDrawUsage);
  const edgeAttr = new THREE.BufferAttribute(edge, 1); edgeAttr.setUsage(THREE.DynamicDrawUsage);
  const shadeAttr = new THREE.BufferAttribute(shade, 1); shadeAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr); geo.setAttribute('aEdge', edgeAttr); geo.setAttribute('aShade', shadeAttr);
  const uni = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uCol: { value: new THREE.Color(cfg.color ?? 0x15211c) }, uDeep: { value: new THREE.Color(cfg.deep ?? 0x0a110e) },
    uA: { value: cfg.alpha ?? 0.66 }, uTime: { value: 0 },
  }]);
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, fog: true, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: /* glsl */`
      attribute float aEdge; attribute float aShade; varying float vEdge; varying float vShade; varying vec2 vXZ;
      #include <fog_pars_vertex>
      void main(){ vEdge = aEdge; vShade = aShade; vec4 wp = modelMatrix * vec4(position, 1.0); vXZ = wp.xz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform vec3 uDeep; uniform float uA; uniform float uTime; varying float vEdge; varying float vShade; varying vec2 vXZ;
      #include <fog_pars_fragment>
      void main(){
        float pulse = vShade * (0.55 + 0.45 * sin(uTime * 7.0 - length(vXZ) * 0.9));
        vec3 c = mix(uCol, uDeep, clamp(pulse, 0.0, 1.0));
        float a = uA * mix(0.78, 1.0, smoothstep(0.0, 0.6, vEdge)) + 0.18 * clamp(pulse, 0.0, 1.0);
        gl_FragColor = vec4(c, clamp(a, 0.0, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ShadeFingers'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = false; mesh.receiveShadow = false;
  w.group.add(mesh);

  // Wisps (Stile cutscene only): pale motes pulled from Foto into the shade
  const NW = 36;
  const wispGeo = new THREE.BufferGeometry();
  const wispPos = new Float32Array(NW * 3);
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({ color: 0xd8f6ff, size: 0.16, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const wisps = new THREE.Points(wispGeo, wispMat); wisps.frustumCulled = false; wisps.name = 'ShadeFingers_Wisps'; wisps.visible = false;
  w.group.add(wisps);
  const wispSeed = Array.from({ length: NW }, (_, i) => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1, 0.35 + Math.random() * 0.4]);

  let staticCount = 0;
  // No stencil in the post chain, so overlaps are resolved with depth: every lobe / finger sits a few mm lower
  // than the one before it (depthWrite on), so each pixel of shade is darkened exactly once. Dynamic hands sit
  // under the static ones.
  function writeTris(base, start, src) {
    let v = start;
    const { tris, edge: e, shade: s, lay } = src;
    for (let i = 0; i < tris.length / 2 && v < MAXV; i++, v++) {
      const lx = tris[i * 2], lz = tris[i * 2 + 1];
      const yo = base - 0.0025 * Math.min(10, (lay && lay[i]) || 0);
      pos[v * 3] = OX + lx; pos[v * 3 + 1] = gAt(lx, lz) + yo; pos[v * 3 + 2] = OZ + lz;
      edge[v] = e[i] ?? 1; shade[v] = s[i] ?? 0;
    }
    return v;
  }
  for (const part of staticParts) staticCount = writeTris(0.085, staticCount, part);
  let count = staticCount;
  function flush() {
    count = staticCount;
    for (const s of sources) if (s.dynOut.tris.length) count = writeTris(0.05, count, s.dynOut);
    geo.setDrawRange(0, count);
    posAttr.needsUpdate = true; edgeAttr.needsUpdate = true; shadeAttr.needsUpdate = true;
  }
  flush();

  const holdSpots = cfg.holdSpots || [];   // [[x, z, r]] — linger never accumulates here
  const inHold = (x, z) => holdSpots.some(h => Math.hypot(x - h[0], z - h[1]) < h[2]);
  let armed = false, hintShown = false;
  let cine = null;

  function shapeDyn(s, P) {
    const out = s.dynOut; out.tris.length = 0; out.edge.length = 0; out.shade.length = 0; out.tips.length = 0; out.lay.length = 0; out.L = 0;
    if (s.st === 'idle' || s.st === 'cool') { s.dynBBox = null; return; }
    const tgt = s.st === 'stir' ? s.aim : s.target;
    if (!tgt) return;
    const dx = tgt[0] - s.palm.x, dz = tgt[1] - s.palm.z, d = Math.hypot(dx, dz);
    const dir = Math.atan2(dz, dx);
    const palmR = s.palm.r * (s.staticRest === false ? 0.8 : 0.55);   // inside the static rest palm: no visible seam
    const startR = palmR * 0.62;
    const restLen = s.reachRest ?? 1.6;
    // The hand opens AROUND Foto while it stirs (fingers pass beside him, never under him: the telegraph never
    // drains), then the fingers curl shut and a pool of shade fills under him (close / hold), then it lets go.
    const ANG = [-0.82, -0.4, 0, 0.4, 0.82];
    let lenK, spreadK, curl, pool = null, shadeK, midK;
    const past = d - startR + 1.0;
    const short = Math.max(restLen, d - startR - 1.4);   // the middle finger stops short of Foto while stirring
    if (s.st === 'stir') {
      const k = ease(clamp01(s.p));
      lenK = restLen + (past - restLen) * k; midK = restLen + (short - restLen) * k; spreadK = 0.7 + 0.3 * k; curl = 0.4 + 0.35 * k; shadeK = 0.9;
    } else if (s.st === 'close' || s.st === 'hold') {
      const k = s.st === 'close' ? ease(clamp01(s.p)) : 1;
      lenK = past + 1.2 * k; midK = short + (past + 0.8 - short) * k; spreadK = 1 - 0.26 * k; curl = 0.5 + 0.55 * k; shadeK = 0.4;
      pool = { x: tgt[0], z: tgt[1], r: 1.05 * k };
    } else {   // retract: the pool drains first, then the fingers slide back into the shadow
      const k = 1 - ease(clamp01(s.p));
      lenK = restLen + ((s.retractFrom || restLen) - restLen) * k; midK = lenK * 0.9; spreadK = 0.62 + 0.38 * (1 - k); curl = 0.4 + ((s.retractCurl ?? 0.4) - 0.4) * k; shadeK = 0.1;
      if (s.retractPool && s.retractPool[2] > 0) pool = { x: s.retractPool[0], z: s.retractPool[1], r: 1.05 * Math.max(0, 1 - 2 * ease(clamp01(s.p))) };
    }
    s.curLen = lenK; s.curCurl = curl;
    const fw = s.fingerW ?? 0.85;
    const mk = (L, M) => ANG.map((ag, i) => {
      const outer = i === 0 || i === 4;
      const len = i === 2 ? M : L * (outer ? 0.9 : 1);
      // broad, soft fingers: a long reach gets proportionally wider (concepts L1-B / L1-C), never pencil-thin streaks
      const wl = fw * (1 + 0.075 * Math.max(0, len - 3));
      return { a: dir + ag * spreadK, len, w: Math.min(wl, 2.1) * (outer ? 0.8 : i === 2 ? 1.1 : 0.95), curl: -Math.sign(ag) * curl * (outer ? 1.2 : 0.8) };
    });
    lenK = Math.max(lenK, 0.5); midK = Math.max(midK, 0.5);
    const H = { cx: s.palm.x, cz: s.palm.z, palmR, r0: s.r0 || 0, elong: 0.2, dir, ignore: s.ignore, fingers: mk(lenK, midK), pool, shade: shadeK };
    buildHand(out, H, obst);
    if (s.st === 'stir' && pointInTris(out.tris, P.pos.x - OX, P.pos.z - OZ)) {
      // safety: a stirring hand must not touch Foto; shorten the reach until it clears him
      for (let L = lenK - 0.5; L > restLen; L -= 0.5) {
        out.tris.length = 0; out.edge.length = 0; out.shade.length = 0; out.tips.length = 0; out.lay.length = 0; out.L = 0;
        H.fingers = mk(L, Math.min(midK, L)); buildHand(out, H, obst);
        if (!pointInTris(out.tris, P.pos.x - OX, P.pos.z - OZ)) { s.curLen = L; break; }
      }
    }
    s.dynBBox = out.tris.length ? trisBBox(out.tris) : null;
  }

  function setState(s, st) {
    if (st === 'retract') { s.retractFrom = s.curLen; s.retractCurl = s.curCurl; s.retractPool = (s.target && s.st !== 'stir') ? [s.target[0], s.target[1], 1.5] : null; }
    s.st = st; s.t = 0; s.p = 0;
  }

  function tick(dt, P, opts = {}) {
    uni.uTime.value += dt;
    const lx = P.pos.x - OX, lz = P.pos.z - OZ;
    if (!armed && opts.arm) armed = true;
    let dirty = false;
    for (const s of sources) {
      if (cine && cine.src === s) continue;
      const prevSt = s.st;
      const dPalm = Math.hypot(lx - s.palm.x, lz - s.palm.z);
      const near = dPalm < s.palm.r + (s.reachR ?? 5);
      const safe = opts.lamp || inHold(lx, lz) || opts.resting || !opts.alive;
      const canLinger = armed && s.linger !== false && opts.alive && !safe && opts.evilUp !== false;
      s.t += dt;
      if (s.st === 'idle') {
        if (canLinger && near) s.lingerT = (s.lingerT || 0) + dt; else s.lingerT = Math.max(0, (s.lingerT || 0) - dt * 1.5);
        if (s.lingerT >= T.linger) { s.lingerT = 0; s.aim = [lx, lz]; setState(s, 'stir'); if (opts.onStir) opts.onStir(s, !hintShown); hintShown = true; }
      } else if (s.st === 'stir') {
        s.p = s.t / T.stir;
        // follow Foto softly while stirring (the reach reads as aimed at him)
        s.aim[0] += (lx - s.aim[0]) * Math.min(1, dt * 2.5); s.aim[1] += (lz - s.aim[1]) * Math.min(1, dt * 2.5);
        if (!near || safe) setState(s, 'retract');
        else if (s.t >= T.stir) { s.target = [lx, lz]; setState(s, 'close'); if (opts.onClose) opts.onClose(s); }
      } else if (s.st === 'close') {
        s.p = s.t / T.close;
        if (s.t >= T.close) setState(s, 'hold');
      } else if (s.st === 'hold') {
        if (s.t >= T.hold) setState(s, 'retract');
      } else if (s.st === 'retract') {
        s.p = s.t / T.retract;
        if (s.t >= T.retract) { s.target = null; setState(s, 'cool'); }
      } else if (s.st === 'cool') {
        if (s.t >= T.cooldown) setState(s, 'idle');
      }
      if (s.st !== 'idle' && s.st !== 'cool') { shapeDyn(s, P); dirty = true; }
      else if (prevSt !== s.st || s.dynOut.tris.length) { shapeDyn(s, P); dirty = true; }
    }
    if (cine) { tickCine(dt, P); dirty = true; }
    if (dirty) flush();
  }

  // Live drain test for the dynamic (linger / cutscene) fingers: the same triangle lists that were just drawn.
  function dynHit(lx, lz) {
    for (const s of sources) if (s.dynOut.tris.length && pointInTris(s.dynOut.tris, lx, lz, s.dynBBox)) return s.id;
    return null;
  }

  // ---------------- Stile cutscene reach (scripted: same builder, same drain test)
  function startCine(srcId, foto) {
    const s = sources.find(q => q.id === srcId);
    if (!s) return null;
    s.lingerT = 0;
    cine = { src: s, t: 0, foto: [foto[0], foto[1]], reach: 0 };
    s.st = 'stir'; s.aim = [foto[0], foto[1]]; s.t = 0; s.p = 0;
    wisps.visible = true;
    return cine;
  }
  function setCineReach(k) { if (cine) cine.reach = clamp01(k); }
  function endCine() {
    if (!cine) return;
    const s = cine.src;
    s.curLen = s.curLen || 1.6; setState(s, 'retract');
    cine = null; wisps.visible = false; wispMat.opacity = 0;
  }
  function tickCine(dt, P) {
    const s = cine.src;
    cine.t += dt;
    s.st = 'stir'; s.p = cine.reach; s.aim = [cine.foto[0], cine.foto[1]];
    shapeDyn(s, P);
    // wisps: from Foto's glow to the nearest fingertip
    const tips = s.dynOut.tips;
    const fx = P.pos.x, fy = P.pos.y + 0.9, fz = P.pos.z;
    let tx = fx, tz = fz;
    if (tips.length) { let best = Infinity; for (let i = 0; i < tips.length; i += 2) { const d = Math.hypot(OX + tips[i] - fx, OZ + tips[i + 1] - fz); if (d < best) { best = d; tx = OX + tips[i]; tz = OZ + tips[i + 1]; } } }
    const ty = K.groundAt(tx, tz) + 0.15;
    const k = clamp01((cine.reach - 0.45) / 0.3);
    wispMat.opacity = 0.85 * k;
    for (let i = 0; i < NW; i++) {
      const [ph, ox, oz, sp] = wispSeed[i];
      const u = (ph + cine.t * sp) % 1;
      const sway = Math.sin(u * Math.PI) * 0.35;
      wispPos[i * 3] = fx + (tx - fx) * u + ox * sway;
      wispPos[i * 3 + 1] = fy + (ty - fy) * u + Math.sin(u * Math.PI) * 0.6;
      wispPos[i * 3 + 2] = fz + (tz - fz) * u + oz * sway;
    }
    wispGeo.attributes.position.needsUpdate = true;
  }

  function reset() {
    for (const s of sources) { s.st = 'idle'; s.t = 0; s.p = 0; s.lingerT = 0; s.target = null; s.aim = null; const o = s.dynOut; o.tris.length = o.edge.length = o.shade.length = o.tips.length = o.lay.length = 0; o.L = 0; s.dynBBox = null; }
    armed = false; cine = null; wisps.visible = false; flush();
  }

  return {
    mesh, sources, staticParts, obstacles: obst, tick, dynHit, reset, startCine, setCineReach, endCine,
    get armed() { return armed; }, arm() { armed = true; },
    get drawCount() { return count; },
    // test hook: the exact triangles drawn right now (local XZ), straight from the GPU buffer
    drawnTris() {
      const out = [];
      for (let v = 0; v < count; v++) out.push(pos[v * 3] - OX, pos[v * 3 + 2] - OZ);
      return out;
    },
    state() { return sources.map(s => ({ id: s.id, st: s.st, t: +s.t.toFixed(2), linger: +(s.lingerT || 0).toFixed(2), tris: s.dynOut.tris.length / 6 })); },
  };
}
