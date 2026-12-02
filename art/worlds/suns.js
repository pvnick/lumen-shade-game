// Lumen — the two suns, drawn as sky discs (Art, v7-terrain 733f461 compatible). three.js r170, THREE passed in.
//
//   Good sun : ORBIT-L1 says "do not add a second good-sun disc if one exists": the sky dome (main.js) already draws an
//              ordinary warm disc + glow at K.sunDir, so on L1 the good instance stays OFF (opts.goodDisc to enable it on a
//              level whose sky has no disc: warm disc, soft gold corona, faint rays; mild bloom on Mobile/High).
//   Counter-sun (ORBIT-L1 "Western Gaze"): the inverse. A dark-violet hole (0xb828ff family, darkens what it covers), a thin
//              violet rim kept under the bloom threshold, and a soft halo that DARKENS the sky around it, as if it drinks the
//              light (premultiplied "negative glow"). No additive core, no bloom, never a second key light.
//
// Both discs are ONE InstancedMesh (2 instances, 1 draw call, frustum-culled to whichever disc is up). On L1 it replaces the
// v7fx Counter-Sun visual (3 draw calls when shown), which the world hides; gameplay is untouched.
//
// Positions are data-driven:  sunPositions(levelId, t, opts) -> { good: {dir, active}, evil: {dir, active, intensity, soon} }
//   * A level registers its sun spec with registerSunSpec(levelId, { day, night, suns }), where `suns` is the level JSON
//     block (same schema the engine reads: suns.good / suns.evil with motion {type:'keys'|'orbit'|'path'|'static'|'arc'},
//     window [f0,f1], telegraph.lead). evalMotion below mirrors movers.js evalMotion for keys/orbit/path/static, so the
//     disc sits exactly where the drain comes from.
//   * When LD publishes the per-level three-body orbit spec, drop it in as `suns.<good|evil>.motion` (or the new
//     `type:'threeBody'` block documented at evalThreeBody) and nothing else changes.
//   * At runtime, if the engine exposes its live sun states (w.v7.evilSun / w.v7.goodSun, see patch v7t-suns-props.patch)
//     those win, so the disc can never disagree with the drain even if the spec has triggers this evaluator can't see.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- motion evaluation (mirrors game/movers.js)
function resolvePeriod(p, ctx) {
  if (p === 'day') return ctx.day || 120;
  if (p === 'cycle') return ctx.cycle || ((ctx.day || 120) + (ctx.night || 30));
  return +p || 1;
}
function computeU(t, P, phase = 0, mode = 'loop') {      // same as movers.js computeU (pingpong: full period = there AND back)
  const x = t / P + (phase || 0);
  if (mode === 'clamp' || mode === 'once') return clamp(x, 0, 1);
  const c = ((x % 1) + 1) % 1;
  return mode === 'pingpong' ? (c <= 0.5 ? c * 2 : (1 - c) * 2) : c;
}
function evalKeys(m, t, ctx) {
  const keys = m.keys || []; if (!keys.length) return { p: [0, 0, 0] };
  const lastAt = keys[keys.length - 1].at ?? 1;
  const P = m.period !== undefined ? resolvePeriod(m.period, ctx) : (lastAt > 0 ? lastAt : 1);
  const isFrac = m.unit ? m.unit === 'f' : (P > 1 && lastAt <= 1);
  const u = computeU(t, P, m.phase, m.mode || 'loop');
  const s = isFrac ? u : u * P;
  let k0 = keys[0], k1 = keys[keys.length - 1];
  if (s <= keys[0].at) k0 = k1 = keys[0];
  else if (s >= k1.at) k0 = k1;
  else for (let i = 0; i < keys.length - 1; i++) if (s >= keys[i].at && s <= keys[i + 1].at) { k0 = keys[i]; k1 = keys[i + 1]; break; }
  const span = k1.at - k0.at; let a = span > 1e-8 ? clamp((s - k0.at) / span, 0, 1) : 0;
  if (m.ease === 'smooth') a = a * a * (3 - 2 * a);
  const out = { p: [0, 0, 0], u };
  const ch = new Set(); for (const k of keys) for (const nm of Object.keys(k)) if (nm !== 'at') ch.add(nm);
  for (const nm of ch) {
    const v0 = k0[nm], v1 = k1[nm];
    if (Array.isArray(v0) && Array.isArray(v1)) out[nm] = v0.map((v, i) => lerp(v, v1[i], a));
    else if (typeof v0 === 'number' && typeof v1 === 'number') out[nm] = lerp(v0, v1, a);
    else if (v0 !== undefined) out[nm] = v0; else if (v1 !== undefined) out[nm] = v1;
  }
  return out;
}
function evalOrbit(m, t, ctx) {
  const P = resolvePeriod(m.period ?? 'day', ctx), u = computeU(t, P, m.phase, m.mode || 'loop');
  const a = u * TAU * (m.dir ?? 1), c = m.center || [0, 0, 0], r = m.radius ?? 1;
  // axis 'y' (horizontal circle) | 'x' | 'z'; tilt (deg) leans the orbit plane toward +y
  const ax = m.axis || 'y', tilt = (m.tilt ?? 0) * Math.PI / 180;
  let x = Math.cos(a) * r, y = 0, z = Math.sin(a) * r;
  if (ax === 'x') { y = x; x = 0; } else if (ax === 'z') { y = z; z = 0; }
  if (tilt) { const yy = y * Math.cos(tilt) + z * Math.sin(tilt); z = -y * Math.sin(tilt) + z * Math.cos(tilt); y = yy; }
  return { p: [c[0] + x, c[1] + y, c[2] + z], u };
}
function evalPath(m, t, ctx) {
  const pts = m.points || [[0, 0, 0]]; if (pts.length < 2) return { p: pts[0].slice() };
  const P = resolvePeriod(m.period ?? 'day', ctx), u = computeU(t, P, m.phase, m.mode || 'loop');
  const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])); L.push(d); tot += d; }
  let s = u * tot, i = 0; while (i < L.length - 1 && s > L[i]) { s -= L[i]; i++; }
  const a = L[i] > 0 ? clamp(s / L[i], 0, 1) : 0;
  return { p: pts[i].map((v, k) => lerp(v, pts[i + 1][k], a)), u };
}
// 'arc': az/el keyed over the day fraction, the friendliest authoring form for a sky body:
//   { type:'arc', keys:[{ f:0.24, az:200, el:20, i:1 }, ...] }   az: 0 = +X (east), 90 = +Z (north), 180 = -X (west)
function evalArc(m, t, ctx) {
  const f = clamp(t / (ctx.day || 120), 0, 1), ks = m.keys || [];
  if (!ks.length) return { dir: [0, 1, 0] };
  let k0 = ks[0], k1 = ks[ks.length - 1];
  if (f <= k0.f) k1 = k0; else if (f >= k1.f) k0 = k1;
  else for (let i = 0; i < ks.length - 1; i++) if (f >= ks[i].f && f <= ks[i + 1].f) { k0 = ks[i]; k1 = ks[i + 1]; break; }
  const a = k1.f > k0.f ? smooth(0, 1, (f - k0.f) / (k1.f - k0.f)) : 0;
  const az = lerp(k0.az, k1.az, a) * Math.PI / 180, el = lerp(k0.el, k1.el, a) * Math.PI / 180;
  return { dir: [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], i: lerp(k0.i ?? 1, k1.i ?? 1, a) };
}
// 'threeBody' (placeholder schema, ready for LD's spec): each sun rides a slow precessing ellipse around a shared barycentre
// direction. { type:'threeBody', bary:{az,el}, a:deg, b:deg, period:s, precess:s, phase }  -> small, readable wander.
function evalThreeBody(m, t, ctx) {
  const P = resolvePeriod(m.period ?? 'day', ctx), u = computeU(t, P, m.phase, 'loop') * TAU;
  const pr = m.precess ? (t / resolvePeriod(m.precess, ctx)) * TAU : 0;
  const ea = (m.a ?? 20) * Math.cos(u), eb = (m.b ?? 6) * Math.sin(u);
  const az = (m.bary?.az ?? 180) + ea * Math.cos(pr) - eb * Math.sin(pr), el = (m.bary?.el ?? 20) + ea * Math.sin(pr) + eb * Math.cos(pr);
  const A = az * Math.PI / 180, E = el * Math.PI / 180;
  return { dir: [Math.cos(A) * Math.cos(E), Math.sin(E), Math.sin(A) * Math.cos(E)] };
}
export function evalMotion(m, t, ctx = {}) {
  const cyc = ctx.cycle > 0 ? ctx.cycle : 0, tw = cyc ? ((t % cyc) + cyc) % cyc : t;
  switch (m && m.type) {
    case 'keys': return evalKeys(m, tw, ctx);
    case 'orbit': return evalOrbit(m, tw, ctx);
    case 'path': return evalPath(m, tw, ctx);
    case 'arc': return evalArc(m, tw, ctx);
    case 'threeBody': return evalThreeBody(m, tw, ctx);
    default: return { p: m && m.p ? m.p.slice() : [0, 1, 0] };
  }
}
function dirOf(pose, m) {
  if (pose.dir) { const l = Math.hypot(...pose.dir) || 1; return pose.dir.map(v => v / l); }
  const c = (m && m.center) || [0, 0, 0]; const d = pose.p.map((v, i) => v - c[i]); const l = Math.hypot(...d) || 1;
  return d.map(v => v / l);
}

// ---------------------------------------------------------------- per-level registry + sunPositions()
const SPECS = new Map();
export function registerSunSpec(levelId, spec) { SPECS.set(levelId, spec); return spec; }
export function sunSpec(levelId) { return SPECS.get(levelId) || null; }

// The engine's default good-sun arc (main.js setSunAt) for levels without a good-sun motion.
export function defaultGoodSunDir(f) {
  const a = Math.PI * clamp(f, 0, 1);
  const x = Math.cos(a), y = Math.sin(a) * 0.87, z = -Math.sin(a) * 0.49, l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

// t: level clock seconds (clockT). opts.lead (s) adds evil.soon = will it be burning `lead` seconds from now.
export function sunPositions(levelId, t, opts = {}) {
  const spec = SPECS.get(levelId) || {}, day = spec.day || 120, ctx = { day, night: spec.night || 30, cycle: spec.cycle || 0 };
  const S = spec.suns || {}, f = clamp(t / day, 0, 1), isDay = t < day;
  const out = { f, isDay, good: { dir: defaultGoodSunDir(f), active: isDay }, evil: null };
  if (S.good && S.good.motion) { const p = evalMotion(S.good.motion, t, ctx); out.good = { dir: dirOf(p, S.good.motion), active: isDay && (p.i === undefined || p.i > 0) }; }
  if (S.evil && S.evil.motion) {
    const ev = S.evil, win = ev.window || [0, 1], lead = opts.lead ?? ev.telegraph?.lead ?? 2.75;
    const at = (tt) => { const p = evalMotion(ev.motion, tt, ctx), ff = clamp(tt / day, 0, 1), pi = p.i !== undefined ? p.i : 1;
      return { p, on: tt < day && ff >= win[0] && ff <= win[1] && pi > 0, pi }; };
    const now = at(t), soon = at(t + lead);
    out.evil = { dir: dirOf(now.p, ev.motion), active: now.on, intensity: now.on ? (ev.intensity ?? 1) * now.pi : 0, soon: soon.on, window: win };
  }
  return out;
}

// ---------------------------------------------------------------- the discs
const VERT = /* glsl */`
attribute vec4 aSun;          // x: kind (0 good, 1 evil)  y: strength 0..1  z: ring/burn 0..1  w: smudge 0..1
varying vec2 vUv; varying vec4 vSun;
void main(){
  vUv = uv * 2.0 - 1.0; vSun = aSun;
  // billboard: instance matrix carries world position + uniform scale; face the camera
  vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(instanceMatrix[0].xyz);
  vec4 mv = viewMatrix * wp; mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uTime, uLow; uniform vec3 uGoodCore, uGoodRim, uEvilDisc, uEvilRim, uEvilHalo;
varying vec2 vUv; varying vec4 vSun;
float hash(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  float k = vSun.y; if (k <= 0.001) discard;
  if (vSun.x < 0.5) {
    // GOOD: disc (r < 0.2) with limb glow, soft corona, faint slow rays. Premultiplied, alpha 0 -> purely additive.
    float disc = 1.0 - smoothstep(0.185, 0.205, r);
    float limb = smoothstep(0.0, 0.2, r) * disc;
    float cor = exp(-r * 5.2) * 0.55 + exp(-r * 11.0) * 0.5;
    float rays = pow(0.5 + 0.5 * sin(a * 12.0 + uTime * 0.08) * sin(a * 7.0 - uTime * 0.05), 3.0) * exp(-r * 4.0) * 0.1;
    vec3 c = uGoodCore * disc * (1.25 - 0.35 * limb) + uGoodRim * (cor + rays) * (1.0 - disc);
    c *= k * smoothstep(1.0, 0.7, r);
    gl_FragColor = vec4(c, 0.0);
  } else {
    // EVIL: near-black violet disc, thin violet rim, and a halo that removes light (alpha-darkens the sky) with
    // slow inward-drifting dark rays. Smudge = faint, rimless ghost low on the horizon.
    float burn = vSun.z, sm = vSun.w;
    float R = 0.22;
    float disc = 1.0 - smoothstep(R - 0.012, R + 0.004, r);
    float rimW = mix(0.036, 0.018, sm);
    float rim = exp(-pow((r - R - 0.006) / rimW, 2.0));
    float pulse = 0.85 + 0.15 * sin(uTime * 1.3);
    float inward = fract(r * 2.2 + uTime * 0.06);                              // rings that crawl toward the disc
    float spokes = pow(0.5 + 0.5 * sin(a * 9.0 + sin(a * 3.0 + uTime * 0.1) * 1.5), 4.0);
    float drink = exp(-(r - R) * 3.6) * (1.0 - disc) * smoothstep(1.0, 0.55, r);
    drink *= 0.55 + 0.25 * spokes * (0.6 + 0.4 * inward);
    float haloA = clamp(drink * mix(0.75, 0.32, sm), 0.0, 1.0);
    float discA = disc * mix(0.97, 0.55, sm);
    float A = max(discA, haloA) * k;
    // colour (premultiplied): disc almost black with a violet sheen near the limb; halo is a dim bruise; rim is light.
    vec3 dc = uEvilDisc * (0.6 + 0.4 * smoothstep(0.0, R, r));
    vec3 c = dc * discA + uEvilHalo * haloA * 0.35;
    c *= k;
    vec3 rimC = uEvilRim * rim * (0.45 + 0.75 * burn) * pulse * (1.0 - 0.7 * sm) * k * (1.0 + 1.0 * uLow);   // max lum ~0.2 (no bloom on Mobile/High); Low has no bloom pass, rim x2
    gl_FragColor = vec4(c + rimC, A);
  }
}`;

// createSunDiscs(THREE, { quality, dist }) -> { object, update(camera, state), stats }
//   state: { good: { dir:[3]|Vector3, vis:0..1 }, evil: { dir, vis:0..1, burn:0..1, smudge:0..1 }, time }
export function createSunDiscs(THREE, o = {}) {
  const q = o.quality || 'high', low = q === 'low' ? 1 : 0, dist = o.dist ?? 420;
  const quad = new THREE.PlaneGeometry(2, 2);
  const im = new THREE.InstancedMesh(quad, null, 2);
  const aSun = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); aSun.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('aSun', aSun);
  const U = {
    uTime: { value: 0 }, uLow: { value: low },
    uGoodCore: { value: new THREE.Color(1.0, 0.93, 0.74).multiplyScalar(low ? 1.0 : 1.35) },
    uGoodRim: { value: new THREE.Color(1.0, 0.74, 0.40).multiplyScalar(0.8) },
    uEvilDisc: { value: new THREE.Color(0xb828ff).multiplyScalar(0.07) },   // ORBIT-L1: disc colour 0xb828ff, as a hole
    uEvilRim: { value: new THREE.Color(0xb828ff).multiplyScalar(0.8) },    // thin violet rim, kept under the bloom threshold
    uEvilHalo: { value: new THREE.Color(0xb828ff).multiplyScalar(0.12) },
  };
  im.material = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  im.name = 'L1_SunDiscs'; im.renderOrder = -0.5; im.castShadow = false; im.receiveShadow = false;
  im.frustumCulled = true; im.boundingSphere = new THREE.Sphere();
  // angular radii: good disc 1.75 deg (quad = 5x disc), evil disc 3.0 deg (quad = 4.5x disc)
  const goodScale = dist * Math.tan(1.75 * Math.PI / 180) / 0.195;
  const evilScale = dist * Math.tan(3.0 * Math.PI / 180) / 0.22;
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Sx = new THREE.Vector3(), D = new THREE.Vector3();
  const pts = [new THREE.Vector3(), new THREE.Vector3()];
  const setDir = (v, d) => (Array.isArray(d) ? v.set(d[0], d[1], d[2]) : v.copy(d)).normalize();
  const update = (camera, st) => {
    U.uTime.value = st.time ?? U.uTime.value;
    const g = st.good || {}, e = st.evil || {};
    const gv = clamp(g.vis ?? 0, 0, 1), ev = clamp(e.vis ?? 0, 0, 1);
    const sc = [goodScale, evilScale * (1 - 0.25 * (e.smudge ?? 0))], vis = [gv, ev];
    let n = 0;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? g : e;
      if (vis[i] > 0.001 && s.dir) setDir(D, s.dir); else D.set(0, -1, 0);
      P.copy(camera.position).addScaledVector(D, dist);
      Sx.setScalar(vis[i] > 0.001 ? sc[i] : 0);
      M.compose(P, Q, Sx); im.setMatrixAt(i, M);
      if (vis[i] > 0.001) pts[n++].copy(P);
    }
    aSun.setXYZW(0, 0, gv, 0, 0);
    aSun.setXYZW(1, 1, ev, clamp(e.burn ?? 0, 0, 1), clamp(e.smudge ?? 0, 0, 1));
    aSun.needsUpdate = true; im.instanceMatrix.needsUpdate = true;
    im.visible = n > 0;
    if (n === 1) im.boundingSphere.set(pts[0], Math.max(goodScale, evilScale) * 1.5);
    else if (n === 2) im.boundingSphere.set(P.copy(pts[0]).add(pts[1]).multiplyScalar(0.5), pts[0].distanceTo(pts[1]) * 0.5 + Math.max(goodScale, evilScale) * 1.5);
  };
  return { object: im, update, uniforms: U, stats: { drawCalls: 1, tris: 4, instances: 2 } };
}

// ---------------------------------------------------------------- act-aware state for the discs
// L1 ladder (acts.js): Act 1 hidden | Act 2 smudge (dormant ghost; firms up while it burns) | Act 3 full | resolve: parked.
// `engine` = w.v7.evilSun ({dir:Vector3, active, curIntensity}) when the engine exposes it; else the spec evaluator result.
export function evilDiscState(actState, pos, prev, dt) {
  const mode = actState ? actState.counterSunMode : 'hidden';
  const burning = !!(pos.evil && pos.evil.active), soon = !!(pos.evil && pos.evil.soon);
  const resolved = actState && actState.pushback >= 0.999;
  // visibility floor by act, but a burning sun is ALWAYS drawn (the drain must have a visible source)
  let vis = mode === 'full' ? 1 : mode === 'smudge' ? 0.62 : 0;
  if (burning) vis = Math.max(vis, mode === 'hidden' ? 0.75 : 0.9);
  if (resolved) vis = Math.min(vis, 0.55);
  // burn: rim flare. Ramps up over the telegraph lead (soon) so the hazard reads 2.5-3 s before it bites.
  const target = burning ? 1 : soon ? 0.75 : 0;
  const k = 1 - Math.exp(-(dt || 0.016) * (target > (prev.burn || 0) ? 1.1 : 2.2));
  const burn = lerp(prev.burn || 0, target, k);
  const smudge = mode === 'full' || burning ? (resolved ? 0.6 : 0) : 1;
  const sm = lerp(prev.smudge ?? smudge, smudge, 1 - Math.exp(-(dt || 0.016) * 1.5));
  const v = lerp(prev.vis ?? vis, vis, 1 - Math.exp(-(dt || 0.016) * 1.2));
  return { vis: v, burn, smudge: sm };
}
