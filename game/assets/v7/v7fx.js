// Lumen v7 art FX kit (Lumen Art Bot). One module, no dependencies beyond the game's three.js (r170).
// Everything here is VISUAL ONLY: the rules (drain, drag, movers, eclipse timing) stay in game/movers.js + solver.js.
// The visuals are built from the same authored numbers the rules read (rects, sectors, wedges, radii), so
// "what you see is what drains". See art/v7/docs/V7_ART_INTEGRATION.md for wiring.
//
//   import { V7FX } from './assets/v7/v7fx.js';
//   const fx = new V7FX(THREE, { quality, base: 'assets/v7/' });   await fx.load();   // textures (optional; procedural fallback)
//   fx.update(dt, camera);                                                             // once per frame
//
// Mobile budget per feature is listed next to each factory. All factories return { object, ... } with object a THREE.Object3D.
const TAU = Math.PI * 2;
const sat = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- shared GLSL
const GLSL_HASH = /* glsl */`
float v7h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float v7n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(v7h(i), v7h(i+vec2(1,0)), f.x), mix(v7h(i+vec2(0,1)), v7h(i+vec2(1,1)), f.x), f.y); }
`;
// The umbral surface: near-black indigo ink, slow drift, a cold violet-grey rim on every edge (edge = metres to the boundary).
const GLSL_UMBRAL = /* glsl */`
uniform float uTime; uniform vec3 uInkCol; uniform vec3 uRimCol; uniform sampler2D uInk; uniform float uHasInk; uniform float uPulse;
uniform vec4 uLamps[8];
${GLSL_HASH}
// metres from p to the nearest lamp-ward circle (negative inside a ward). Lamps beat every wall in the rule (nearLamp refills
// before any zone is read), so every umbral surface is cut out of the ward circles, swollen or not. Unused slots have r = 0.
float lampGap(vec2 p){ float g = 1e3; for (int i = 0; i < 8; i++) { vec4 L = uLamps[i]; if (L.z <= 0.0) continue; g = min(g, length(p - L.xy) - L.z); } return g; }
vec3 umbralSurface(vec2 wxz, float edge){
  float ink = uHasInk > 0.5 ? texture2D(uInk, wxz * 0.085 + vec2(uTime * 0.006, -uTime * 0.004)).r * 3.2
                            : v7n(wxz * 0.7 + uTime * 0.05) * 0.6 + 0.2;
  vec3 c = uInkCol * (0.7 + 0.55 * ink);
  float rim = 1.0 - smoothstep(0.0, 0.38, edge);
  float line = 1.0 - smoothstep(0.03, 0.11, edge);
  return c + uRimCol * (rim * 0.3 + line * 1.45) * (1.0 + 0.8 * uPulse);
}
`;

export class V7FX {
  constructor(THREE, o = {}) {
    this.T = THREE; this.quality = o.quality ?? 'high'; this.base = o.base ?? 'assets/v7/';
    this.low = this.quality !== 'high';
    this.time = { value: 0 };
    this.tex = {};
    this.umbral = {   // shared by every umbral surface (static walls, movers, decals): one look, one set of uniforms
      uTime: this.time, uInkCol: { value: new THREE.Color(0x0e0a1c) }, uRimCol: { value: new THREE.Color(0xbeb5e0) },
      uInk: { value: null }, uHasInk: { value: 0 }, uPulse: { value: 0 }, uSwell: { value: 0 },
      uLamps: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    };
    this._tick = [];
  }
  // optional: Neon textures (umbral ink, corona, flame). Falls back to procedural if missing.
  async load(names = ['umbral_ink', 'counter_sun_corona', 'sun_flame']) {
    const T = this.T, L = new T.TextureLoader();
    await Promise.all(names.map(n => L.loadAsync(`${this.base}${n}.webp`).then(t => {
      t.colorSpace = n === 'umbral_ink' ? T.NoColorSpace : T.SRGBColorSpace;
      if (n === 'umbral_ink') { t.wrapS = t.wrapT = T.RepeatWrapping; this.umbral.uInk.value = t; this.umbral.uHasInk.value = 1; }
      this.tex[n] = t;
    }).catch(() => {})));
    return this;
  }
  // setLamps(lamps, cx?, cz?): the lamp wards every umbral surface is cut out of (lamps keep their rings: the eclipse swell never
  // covers one). lamps = K.lamps ({ pos: Vector3, r }) or [[x, z, r], ...] in world metres. Up to 8; with more, pass Foto's x/z and
  // the 8 nearest are kept (call again when he moves a few metres, or on room change). Cheap: 8 uniforms shared by all surfaces.
  setLamps(lamps, cx = 0, cz = 0) {
    const L = (lamps || []).map(l => Array.isArray(l) ? l : [l.pos.x, l.pos.z, l.r ?? 4.5]);
    if (L.length > 8) L.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
    this.umbral.uLamps.value.forEach((v, i) => { const l = L[i]; if (l) v.set(l[0], l[1], l[2], 0); else v.set(0, 0, 0, 0); });
  }
  // liftShade(hemi, sun): the three-tier grey ladder (v7 pass 2): sun ~180, ordinary shade ~55, umbral walls 3-4 (greyscale,
  // mobile preset, ACES). Call every frame AFTER the sky/time-of-day code and fx.applyEclipse() have set the intensities; it
  // scales them: hemi x1.45 (cool sky fill lifts every shadow evenly, no warm specks, so shade never reads as dapple) and
  // sun x0.91 (keeps sunlit ground where it was). Umbral surfaces are unlit, so walls stay at 3-4.
  liftShade(hemi, sun, k = 1) {
    if (hemi) hemi.intensity *= 1 + 0.45 * k;
    if (sun) sun.intensity *= 1 - 0.09 * k;
  }
  update(dt, camera) { this.time.value += dt; for (const f of this._tick) f(dt, camera); }

  _canvasTex(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new this.T.CanvasTexture(c); t.colorSpace = this.T.SRGBColorSpace; return t;
  }
  _glow() { return this.tex._glow ??= this._canvasTex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }); }
  _fogU() { return this.T.UniformsUtils.clone(this.T.UniformsLib.fog); }

  // =============================================================== A1 umbral walls
  // umbralBand(rects, o): static or moving wall bands. rects: [[x, z, w, d, yaw?], ...] (same as def.walls.rects, metres, world or
  // parent-local). o: { y=0 ground height, h=0.22 slab height, veil=1.5 veil height (0 = none), motes=true, swell=true }.
  // Edge contract (pass 2): the slab covers exactly the rect (plus fx.umbral.uSwell on every face during an eclipse), the bright
  // rim line sits 0.03-0.11 m INSIDE the edge, the veil stands on the edge and leans 0.18 m inward at its top, and lamp-ward
  // circles are cut out. So the visible wall is never narrower than the drain and never shows dark outside it.
  // Returns { object, setOn(k), setF(f) } — setOn(0..1) fades a moving wall in/out (louvre span closed/open, etc.).
  // setF(f) is the day fraction (or -1 at night). A rect may end with win0, win1; those verts are visible only while
  // win0 <= f <= win1 (same rule as inDayWindows). Always-on rects omit the window (stored as -1). One merged band can
  // therefore dissolve a windowed wall (act3RidgeGate) with no extra draw calls.
  // Mobile: 1 draw call for the slab + 1 for the veil + 1 for motes, per call (merge many rects into one call).
  umbralBand(rects, o = {}) {
    const T = this.T, y0 = o.y ?? 0, h = o.h ?? 0.12, vh = o.veil ?? 1.5, gAt = o.groundAt || null;
    const P = [], OUT = [], LOC = [], UP = [], IDX = [], VP = [], VOUT = [], VUP = [], VIDX = [], MOTE = [];
    const pushV = (arrP, arrO, arrU, x, y, z, ox, oz, up) => { arrP.push(x, y, z); arrO.push(ox, oz); arrU.push(up); };
    const WIN = [], VWIN = [], MWIN = [];
    for (const r of rects) {
      const [cx, cz, w, d, yaw = 0, ry = y0, rh = h, win0 = -1, win1 = -1] = r, hx = w / 2, hz = d / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      const w0 = (win0 == null ? -1 : win0), w1 = (win1 == null ? -1 : win1);
      // local (lx, lz) -> world: x = cx + lx c + lz s ; z = cz - lx s + lz c   (three.js rotation.y = yaw convention)
      const W = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
      const O = (sx, sz) => [sx * c + sz * s, -sx * s + sz * c];
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const baseAt = (x, z) => gAt ? gAt(x, z) : ry;
      const skirt = gAt ? 0.08 : 0;
      // Terrain drape (groundAt): tessellate the top, sides and veil at <= 1 m so the slab follows the heightfield everywhere.
      // With only 4 corners on a 9-12 m rect the terrain between them poked through the 0.12 m slab, so walls read as
      // shaded grass (grey 12-31) instead of near-black ink. Flat bands keep the original 4-corner geometry (nU = nV = 1).
      const nU = gAt ? Math.max(1, Math.ceil(w / 1.0)) : 1, nV = gAt ? Math.max(1, Math.ceil(d / 1.0)) : 1;
      let b = P.length / 3;
      for (let jv = 0; jv <= nV; jv++) {
        for (let iu = 0; iu <= nU; iu++) {
          const sx = -1 + 2 * iu / nU, sz = -1 + 2 * jv / nV;
          const [x, z] = W(sx * hx, sz * hz), [ox, oz] = O(Math.abs(sx) > 0.999 ? Math.sign(sx) : 0, Math.abs(sz) > 0.999 ? Math.sign(sz) : 0);
          pushV(P, OUT, UP, x, baseAt(x, z) + rh, z, ox, oz, 1); LOC.push(sx * hx, sz * hz, hx, hz); WIN.push(w0, w1);
        }
      }
      for (let jv = 0; jv < nV; jv++) for (let iu = 0; iu < nU; iu++) {
        const a0 = b + jv * (nU + 1) + iu, a1 = a0 + 1, a3 = a0 + (nU + 1), a2 = a3 + 1;
        IDX.push(a0, a2, a1, a0, a3, a2);
      }
      // sides (4 edges, each split into segments)
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
        const segs = (ax !== bx) ? nU : nV;
        for (let q = 0; q < segs; q++) {
          const t0 = q / segs, t1 = (q + 1) / segs;
          const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
          const eo = O((ax === bx) ? ax : 0, (az === bz) ? az : 0);
          b = P.length / 3;
          for (const [sx, sz, up] of [[p0[0], p0[1], 0], [p1[0], p1[1], 0], [p1[0], p1[1], 1], [p0[0], p0[1], 1]]) {
            const [x, z] = W(sx * hx, sz * hz);
            const isC = Math.abs(sx) > 0.999 && Math.abs(sz) > 0.999, [ox, oz] = isC ? O(sx, sz) : eo;
            const gy = baseAt(x, z);
            pushV(P, OUT, UP, x, up ? gy + rh : gy - skirt, z, ox, oz, up); LOC.push(sx * hx, sz * hz, hx, hz); WIN.push(w0, w1);
          }
          IDX.push(b, b + 1, b + 2, b, b + 2, b + 3);
          if (vh > 0) {   // veil: a soft dark curtain standing on the slab edge, so the band reads as a wall from a tilted camera
            const vb = VP.length / 3;
            for (const [sx, sz, up] of [[p0[0], p0[1], 0], [p1[0], p1[1], 0], [p1[0], p1[1], 1], [p0[0], p0[1], 1]]) {
              const isC = Math.abs(sx) > 0.999 && Math.abs(sz) > 0.999, [ox, oz] = isC ? O(sx, sz) : eo;
              const ins = up * 0.18, [x, z] = W(sx * (hx - ins), sz * (hz - ins)); pushV(VP, VOUT, VUP, x, baseAt(x, z) + rh + up * vh, z, ox, oz, up); VWIN.push(w0, w1);
            }
            VIDX.push(vb, vb + 1, vb + 2, vb, vb + 2, vb + 3);
          }
        }
      }
      if (o.motes !== false) {   // motes drifting inward from the edges
        const n = Math.min(this.low ? 24 : 80, Math.ceil(w * d / (this.low ? 7 : 2.5)));
        const cy = baseAt(cx, cz) + rh;
        for (let i = 0; i < n; i++) { MOTE.push(cx, cz, hx, hz, yaw, Math.random(), cy); MWIN.push(w0, w1); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aOut', new T.Float32BufferAttribute(OUT, 2));
    g.setAttribute('aLoc', new T.Float32BufferAttribute(LOC, 4)); g.setAttribute('aUp', new T.Float32BufferAttribute(UP, 1));
    g.setAttribute('aWin', new T.Float32BufferAttribute(WIN, 2)); g.setIndex(IDX);
    g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    const on = { value: 1 }, uF = { value: 0 };
    const uni = { ...this.umbral, ...this._fogU(), uOn: on, uH: { value: h }, uF };
    if (o.swell === false) uni.uSwell = { value: 0 };   // e.g. the front: its position already includes the rule's eclipse push
    if (o.palette) {   // per-level look (L1 shade fingers: deep grey-green shade, no lilac rim)
      if (o.palette.ink != null) uni.uInkCol = { value: new T.Color(o.palette.ink) };
      if (o.palette.rim != null) uni.uRimCol = { value: new T.Color(o.palette.rim) };
    }
    const slabMat = new T.ShaderMaterial({ uniforms: uni, fog: true,
      vertexShader: /* glsl */`
        uniform float uSwell; uniform float uOn; uniform float uH; uniform float uF;
        attribute vec2 aOut; attribute vec4 aLoc; attribute float aUp; attribute vec2 aWin;
        varying vec2 vLoc; varying vec2 vHalf; varying float vUp; varying vec3 vW; varying float vOn;
        #include <fog_pars_vertex>
        void main(){
          float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y);
          vOn = uOn * win;
          vec3 transformed = position; transformed.xz += aOut * uSwell; transformed.y -= (1.0 - vOn) * aUp * uH;
          vLoc = aLoc.xy + sign(aLoc.xy) * uSwell; vHalf = aLoc.zw + uSwell; vUp = aUp;
          vec4 wp = modelMatrix * vec4(transformed, 1.0); vW = wp.xyz;
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vLoc; varying vec2 vHalf; varying float vUp; varying vec3 vW; varying float vOn;
        ${GLSL_UMBRAL}
        #include <fog_pars_fragment>
        void main(){
          if (vOn < 0.001) discard;
          float edge = min(vHalf.x - abs(vLoc.x), vHalf.y - abs(vLoc.y));
          float lg = lampGap(vW.xz); if (lg < 0.0) discard; edge = min(edge, lg);   // ward circles stay clear, with a rim along them
          vec3 c = umbralSurface(vW.xz, edge);
          c = mix(c * 0.8, c + uRimCol * 0.25, smoothstep(0.75, 1.0, vUp) * (1.0 - step(0.999, vUp)));   // top lip on the sides
          gl_FragColor = vec4(c, vOn);
          #include <fog_fragment>
        }`,
      transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const grp = new T.Group(); grp.name = 'UmbralBand';
    const slab = new T.Mesh(g, slabMat); slab.name = 'UmbralBand_Slab'; slab.receiveShadow = false; slab.castShadow = false; grp.add(slab);
    if (vh > 0 && VP.length) {
      const vg = new T.BufferGeometry();
      vg.setAttribute('position', new T.Float32BufferAttribute(VP, 3)); vg.setAttribute('aOut', new T.Float32BufferAttribute(VOUT, 2));
      vg.setAttribute('aUp', new T.Float32BufferAttribute(VUP, 1)); vg.setAttribute('aWin', new T.Float32BufferAttribute(VWIN, 2)); vg.setIndex(VIDX); vg.computeBoundingSphere(); vg.boundingSphere.radius += 6;
      const veilMat = new T.ShaderMaterial({ uniforms: uni, fog: true, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: /* glsl */`
          uniform float uSwell; uniform float uOn; uniform float uTime; uniform float uF; attribute vec2 aOut; attribute float aUp; attribute vec2 aWin; varying float vUp; varying vec3 vW; varying float vOn;
          #include <fog_pars_vertex>
          void main(){ float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y); vOn = uOn * win;
            vec3 transformed = position; transformed.xz += aOut * uSwell;
            transformed.y -= aUp * (1.0 - vOn) * 1.4;
            vUp = aUp; vec4 wp = modelMatrix * vec4(transformed, 1.0); vW = wp.xyz;
            vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          varying float vUp; varying vec3 vW; varying float vOn;
          ${GLSL_UMBRAL}
          #include <fog_pars_fragment>
          void main(){
            if (vOn < 0.001) discard;
            if (lampGap(vW.xz) < 0.0) discard;
            float n = v7n(vec2(vW.x + vW.z, vW.y * 2.0 - uTime * 0.6) * 1.3);
            float a = pow(1.0 - vUp, 2.0) * (0.75 + 0.25 * n) * vOn;
            vec3 c = uInkCol * 0.9;
            gl_FragColor = vec4(c, a);
            #include <fog_fragment>
          }` });
      const veil = new T.Mesh(vg, veilMat); veil.name = 'UmbralBand_Veil'; veil.renderOrder = 2; grp.add(veil);
    }
    if (MOTE.length) {
      const mg = new T.BufferGeometry(), n = MOTE.length / 7;
      mg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
      mg.setAttribute('aRect', new T.Float32BufferAttribute(MOTE.filter((_, i) => i % 7 < 4), 4));
      mg.setAttribute('aYS', new T.Float32BufferAttribute(MOTE.filter((_, i) => i % 7 >= 4), 3));
      mg.setAttribute('aWin', new T.Float32BufferAttribute(MWIN, 2));
      mg.boundingSphere = g.boundingSphere.clone();
      const mm = new T.ShaderMaterial({ uniforms: { ...uni, uPx: { value: this.low ? 26 : 34 } }, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: /* glsl */`
          uniform float uTime; uniform float uSwell; uniform float uPx; uniform float uOn; uniform float uPulse; uniform float uF; uniform vec4 uLamps[8];
          attribute vec4 aRect; attribute vec3 aYS; attribute vec2 aWin; varying float vA;
          float hh(float x){ return fract(sin(x * 91.7) * 43758.5); }
          void main(){
            float s = aYS.y, sp = 0.09 + 0.05 * hh(s * 7.0) + 0.12 * uPulse;
            float t = fract(s + uTime * sp);
            vec2 half_ = aRect.zw + uSwell;
            // start on a random edge point, drift inward ~1.6 m and rise
            float side = floor(hh(s * 3.1) * 4.0), u = hh(s * 5.3) * 2.0 - 1.0;
            vec2 e = side < 1.0 ? vec2(u, -1.0) : side < 2.0 ? vec2(1.0, u) : side < 3.0 ? vec2(u, 1.0) : vec2(-1.0, u);
            vec2 inward = -vec2(e.x * step(0.999, abs(e.x)), e.y * step(0.999, abs(e.y)));
            vec2 lp = e * half_ + inward * min(1.6, min(half_.x, half_.y)) * t;
            float c = cos(aYS.x), sn = sin(aYS.x);
            vec3 wpos = vec3(aRect.x + lp.x * c + lp.y * sn, aYS.z + 0.05 + t * 0.9, aRect.y - lp.x * sn + lp.y * c);
            vec4 mv = viewMatrix * modelMatrix * vec4(wpos, 1.0); gl_Position = projectionMatrix * mv;
            gl_PointSize = uPx * (0.5 + hh(s)) / max(1.0, -mv.z) * 6.0;
            float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y);
            vA = sin(t * 3.14159) * uOn * win;
            for (int i = 0; i < 8; i++) { vec4 L = uLamps[i]; if (L.z > 0.0 && length(wpos.xz - L.xy) < L.z) vA = 0.0; }
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uRimCol; varying float vA;
          void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); if (d > 0.25) discard;
            gl_FragColor = vec4(uRimCol * 0.9 * vA * (1.0 - d * 4.0), 1.0); }` });
      const motes = new T.Points(mg, mm); motes.name = 'UmbralBand_Motes'; motes.renderOrder = 3; grp.add(motes);
    }
    return { object: grp, setOn: k => { on.value = sat(k); grp.visible = on.value > 0.001; }, setF: f => { uF.value = (f == null || Number.isNaN(f)) ? -1 : f; } };
  }

  // umbralWrap(object): re-skin real geometry (Bush/Bush_Flowers hedges, Wall_Block bands, black-twin puffs) in the wall look.
  // Keeps alpha-tested leaf cards (map + alphaTest) and instancing. Put an umbralBand under it for the exact drain footprint.
  umbralWrap(root, o = {}) {
    const T = this.T, cache = new Map();
    const make = (src) => {
      const map = src && src.alphaTest > 0 ? src.map : null;
      return new T.ShaderMaterial({ uniforms: { ...this.umbral, ...this._fogU(), uMap: { value: map }, uAT: { value: map ? src.alphaTest : 0 }, uInflate: { value: o.inflate ?? 0 } },
        fog: true, side: map ? T.DoubleSide : T.FrontSide, defines: map ? { V7MAP: 1 } : {},
        vertexShader: /* glsl */`
          uniform float uInflate; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
          #include <common>
          #include <fog_pars_vertex>
          void main(){
            #include <beginnormal_vertex>
            #include <defaultnormal_vertex>
            #include <begin_vertex>
            transformed += normal * uInflate;
            #include <project_vertex>
            vN = normalize(transformedNormal); vV = -mvPosition.xyz; vUv = uv;
            vec4 wp = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              wp = instanceMatrix * wp;
            #endif
            vW = (modelMatrix * wp).xyz;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uMap; uniform float uAT; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec2 vUv;
          ${GLSL_UMBRAL}
          #include <fog_pars_fragment>
          void main(){
            #ifdef V7MAP
              if (texture2D(uMap, vUv).a < uAT) discard;
            #endif
            vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
            float fr = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
            vec3 c = umbralSurface(vW.xz + vW.y * 0.3, 9.0) * 0.8 + uRimCol * fr * fr * (0.45 + 0.6 * uPulse);
            gl_FragColor = vec4(c, 1.0);
            #include <fog_fragment>
          }` });
    };
    root.traverse(m => { if (!m.isMesh) return;
      const one = mm => { if (!cache.has(mm)) cache.set(mm, make(mm)); return cache.get(mm); };
      m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
    return root;
  }

  // fitHedge(instancedMesh, rects, margin = 0.05) -> { before, after } (metres of worst overhang). Hedge bushes are dressing INSIDE
  // the drain rect: any instance whose world bounding box pokes past its band rect (+ margin inward) is nudged in and, if still
  // too big, scaled down about its own centre until it fits. Run once after placing bushes (L1-L3). Uses the geometry's bounding
  // box (conservative: alpha-card corners count), so the visible wall can never look wider than its drain.
  //   lamps ([[x, z, r], ...] or K.lamps): bushes touching a lamp-ward circle are removed (scale 0): the ward clears its ground.
  fitHedge(mesh, rects, margin = 0.05, lamps = []) {
    const T = this.T, g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), C = new T.Vector3();
    const corners = []; for (let i = 0; i < 8; i++) corners.push(new T.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z));
    const local = (r, x, z) => { const [cx, cz, , , yaw = 0] = r, c = Math.cos(yaw), s = Math.sin(yaw), dx = x - cx, dz = z - cz; return [dx * c - dz * s, dx * s + dz * c]; };
    const over = (r, m) => { let o = -1e9; for (const k of corners) { const w = k.clone().applyMatrix4(m).applyMatrix4(mesh.matrixWorld); const [lx, lz] = local(r, w.x, w.z);
      o = Math.max(o, Math.abs(lx) - r[2] / 2, Math.abs(lz) - r[3] / 2); } return o; };
    mesh.updateMatrixWorld(true); let before = -1e9, after = -1e9;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, M); M.decompose(P, Q, S); C.copy(P).applyMatrix4(mesh.matrixWorld);
      let best = null, bo = 1e9; for (const r of rects) { const [lx, lz] = local(r, C.x, C.z); const d = Math.max(Math.abs(lx) - r[2] / 2, Math.abs(lz) - r[3] / 2); if (d < bo) { bo = d; best = r; } }
      if (!best) continue; let o = over(best, M); before = Math.max(before, o);
      for (let it = 0; it < 24 && o > -margin; it++) {
        const [lx, lz] = local(best, C.x, C.z), yaw = best[4] || 0, c = Math.cos(yaw), s = Math.sin(yaw);
        const ix = -Math.sign(lx) * Math.min(0.08, Math.max(0, Math.abs(lx) - 0)), iz = -Math.sign(lz) * Math.min(0.08, Math.max(0, Math.abs(lz) - 0));
        if (it % 2 === 0 && (Math.abs(lx) > 0.05 || Math.abs(lz) > 0.05)) { const wx = ix * c + iz * s, wz = -ix * s + iz * c; P.x += wx; P.z += wz; C.x += wx; C.z += wz; }
        else S.multiplyScalar(0.95);
        M.compose(P, Q, S); o = over(best, M);
      }
      for (const l of lamps) { const [lx, lz, lr] = Array.isArray(l) ? l : [l.pos.x, l.pos.z, l.r ?? 4.5];
        let hit = false; for (const k of corners) { const w = k.clone().applyMatrix4(M).applyMatrix4(mesh.matrixWorld); if (Math.hypot(w.x - lx, w.z - lz) < lr) { hit = true; break; } }
        if (Math.hypot(C.x - lx, C.z - lz) < lr + 0.9) hit = true;
        if (hit) { S.setScalar(0); M.compose(P, Q, S); o = -1e9; break; } }
      mesh.setMatrixAt(i, M); after = Math.max(after, o);
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.();
    return { before, after };
  }

  // ------------------------------------------------ flat umbral decals (moving walls drawn on the ground: sectors, gaze, twin)
  _flatMat(fragBody, extraUni = {}, extraDecl = '') {
    const T = this.T;
    return new T.ShaderMaterial({ uniforms: { ...this.umbral, ...this._fogU(), uOn: { value: 1 }, ...extraUni }, fog: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: /* glsl */`
        varying vec3 vW; varying vec2 vL;
        #include <fog_pars_vertex>
        void main(){ vL = position.xy; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn; varying vec3 vW; varying vec2 vL;
        ${GLSL_UMBRAL}
        ${extraDecl}
        #include <fog_pars_fragment>
        void main(){ vec4 outc = vec4(0.0); ${fragBody}
          gl_FragColor = vec4(outc.rgb, outc.a * uOn);
          #include <fog_fragment>
        }` });
  }
  _flat(geo, mat, y) { const m = new this.T.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 2; return m; }

  // umbralDisc(r): ground footprint of a round moving wall (black-twin shadow). 1 draw call.
  umbralDisc(r, o = {}) {
    const pad = (o.swellMax ?? 4) + 0.1;
    const mat = this._flatMat(`float d = length(vL); float edge = uR + uSwell - d; float lg = lampGap(vW.xz); if (edge < 0.0 || lg < 0.0) discard;
      outc = vec4(umbralSurface(vW.xz, min(edge, lg)), 1.0);`, { uR: { value: r } }, 'uniform float uR; uniform float uSwell;');
    const m = this._flat(new this.T.CircleGeometry(r + pad, 48), mat, o.y ?? 0.03); m.name = 'UmbralDisc'; m.userData.gr = r + pad;
    return { object: m, setOn: k => { mat.uniforms.uOn.value = sat(k); },
      setR: v => { mat.uniforms.uR.value = v; if (v + pad > m.userData.gr) { m.geometry.dispose(); m.geometry = new this.T.CircleGeometry(v + pad, 48); m.userData.gr = v + pad; } } };
  }

  // =============================================================== A3 L4 orrery: rib sectors on the floor + lead darkening
  // sectorDecal({ r0, r1, arms=2, width=80 (deg), lead=33 (deg ahead = 2.75 s at 1 turn / 30 s), dir=1 })
  // set(angle): rib centre angle in radians (same as the rotor mover's yaw). 1 draw call.
  sectorDecal(o = {}) {
    const r0 = o.r0 ?? 0, r1 = o.r1 ?? 22.4;
    const mat = this._flatMat(/* glsl */`
      float r = length(vL); if (r < max(0.0, uR.x - uSwell) || r > uR.y + uSwell) discard;
      float lg = lampGap(vW.xz); if (lg < 0.0) discard;
      float swA = uSwell > 0.0 ? atan(uSwell, max(r, 0.5)) : 0.0;   // the rule's angular swell (atan2(swell, r))
      float a = atan(vL.y, vL.x);                       // plane local: x = world x, y = -world z (rotation.x = -PI/2)
      float best = 1e3, lead = 0.0;
      for (int k = 0; k < 4; k++) { if (float(k) >= uArms) break;
        float c = uAng + float(k) * 6.2831853 / uArms;
        float da = mod(a - c + 3.14159265, 6.2831853) - 3.14159265;          // signed angle from rib centre
        float inside = uHalf + swA - abs(da);                                // >0 inside the rib sector
        best = min(best, -inside * r);                                       // metres to the sector edge (neg inside)
        float ahead = da * uDir - uHalf - swA;                               // radians past the leading edge
        if (ahead > 0.0 && ahead < uLead) lead = max(lead, 1.0 - ahead / uLead);
      }
      float edge = min(min(-best, lg), min(r - uR.x + uSwell, uR.y + uSwell - r));
      if (best < 0.0) outc = vec4(umbralSurface(vW.xz, edge), 1.0);
      else { float l = lead; float ln = smoothstep(0.93, 1.0, lead); outc = vec4(mix(uInkCol * 1.6 + uRimCol * 0.25 * l, uRimCol * 1.3, ln), max(0.5 * l * l, 0.85 * ln)); }`,
      { uR: { value: [r0, r1] }, uAng: { value: 0 }, uArms: { value: o.arms ?? 2 }, uHalf: { value: (o.width ?? 80) * Math.PI / 360 },
        uLead: { value: (o.lead ?? 33) * Math.PI / 180 }, uDir: { value: o.dir ?? 1 } },
      'uniform vec2 uR; uniform float uAng; uniform float uArms; uniform float uHalf; uniform float uLead; uniform float uDir; uniform float uSwell;');
    const m = this._flat(new this.T.CircleGeometry(r1 + (o.swellMax ?? 4) + 0.5, 72), mat, o.y ?? 0.03); m.name = 'Orrery_Sectors';
    // three's rotation.y = yaw turns +x toward -z; plane-local angle a = atan(-z, x) = yaw for the same direction.
    return { object: m, set: yaw => { mat.uniforms.uAng.value = yaw; }, uniforms: mat.uniforms };
  }

  // =============================================================== A3 L8 gaze: wall wedge from a pivot, pillar lee, glare line
  // Built from the SAME numbers as the v7-engine 'gaze' zone (game/zones.js), so the art is the rule:
  //   gaze({ mech: { cx, cz, r0, r1, arms=1, armW (deg, full width), center, amp, period=16, phase=0, pillars: [[x, z, r], ...] (<= 8) },
  //          origin: [OX, OZ], rect: [x0, z0, x1, z1] (zone rect, level-local), from (deg), lead = 2.75 (s), y })
  //   from: the room's gaze direction, a level-data parameter (engine bearing convention, deg, atan2(dz, dx)): the side the
  //     Counter-Sun watches from. The pillar lees fall on the far side of each pillar from it, every sweep. Default = bearing from
  //     the rect centre to the pivot (cx, cz); a warning is logged if level data puts `from` > 30 deg off the pivot side (the lee
  //     would then contradict the visible source). It is fixed for the room: feed fx.bearingDir(g.from) to cs.setRoom(), and change
  //     it only with cs.announce() (never silently inside a room).
  //   update(tw): tw = the level clock the rule uses. Wedge = gazeBaseAngle(tw); glare line = where the wedge's leading edge
  //     will be at tw + lead, so the warning line is exact, sweep reversals included. Lee strips are the rule's (proj/perp test),
  //     with a rim line along their edges. Swells with fx.umbral.uSwell like the rule (r +/- swell, angle + atan2(swell, r)).
  //   set(angleDeg, futureAngleDeg): manual drive. 1 draw call.
  gaze(o) {
    const T = this.T, m = o.mech || {}, [OX, OZ] = o.origin ?? [0, 0], rect = o.rect || [-20, -20, 20, 20];
    const cx = m.cx ?? 0, cz = m.cz ?? 0, pil = (m.pillars ?? []).slice(0, 8);
    const pv = []; for (let i = 0; i < 8; i++) { const p = pil[i]; pv.push(p ? new T.Vector3(p[0] + OX, p[1] + OZ, p[2]) : new T.Vector3(0, 0, 0)); }
    const D2R = Math.PI / 180, posMod = (a, n) => ((a % n) + n) % n;
    const rcx = (rect[0] + rect[2]) / 2, rcz = (rect[1] + rect[3]) / 2, toPivot = Math.atan2(cz - rcz, cx - rcx) / D2R;
    const from = o.from ?? toPivot;
    if (Math.abs(posMod(from - toPivot + 180, 360) - 180) > 30) console.warn('[v7fx] gaze.from', from, 'is', Math.round(posMod(from - toPivot + 180, 360) - 180), 'deg off the pivot side; pillar lees fall away from the pivot');
    const base = (tw) => { const per = m.period || 16, u = posMod((tw + (m.phase || 0)) / per, 1), tri = 4 * Math.abs(u - 0.5) - 1; return posMod((m.center ?? 0) + (m.amp ?? 0) * tri, 360); };
    const mat = this._flatMat(/* glsl */`
      vec2 p = vW.xz - uPivot; float r = length(p); float a = atan(p.y, p.x);
      if (r < max(0.0, uR.x - uSwell) || r > uR.y + uSwell) discard;
      float lg = lampGap(vW.xz); if (lg < 0.0) discard;
      float swA = uSwell > 0.0 ? atan(uSwell, max(r, 0.5)) : 0.0;
      float best = -1e3, bestDa = 0.0;
      for (int k = 0; k < 4; k++) { if (float(k) >= uArms) break;
        float da = mod(a - (uAng + float(k) * 6.2831853 / uArms) + 3.14159265, 6.2831853) - 3.14159265;
        float ins = uHalf + swA - abs(da); if (ins > best) { best = ins; bestDa = da; } }
      float lee = 0.0, leeEdge = 1e3;
      for (int k = 0; k < 8; k++) { vec3 q = uPil[k]; if (q.z <= 0.0) continue;
        vec2 c = q.xy - uPivot; float proj = dot(c, p) / max(r, 1e-3);
        if (proj > 0.0 && proj < r) { float perp = abs(c.x * p.y - c.y * p.x) / max(r, 1e-3);
          leeEdge = min(leeEdge, abs(perp - q.z)); if (perp <= q.z) lee = 1.0; } }
      if (best > 0.0 && lee < 0.5) {
        float edge = min(min(best * r, leeEdge), min(lg, min(r - uR.x + uSwell, uR.y + uSwell - r)));
        outc = vec4(umbralSurface(vW.xz, edge), 1.0);
      } else {
        float ahead = bestDa * uDir - uHalf - swA;              // radians past the current leading edge
        float g = (ahead > 0.0 && uLead > 0.01) ? exp(-pow((ahead - uLead) * r / 0.8, 2.0)) : 0.0;
        float fan = (ahead > 0.0 && ahead < uLead) ? (1.0 - ahead / uLead) * 0.3 : 0.0;
        g *= (1.0 - lee * 0.85); fan *= (1.0 - lee);
        float core = smoothstep(0.55, 0.95, g);
        outc = vec4(mix(uGlare * 1.5, vec3(0.96, 0.93, 1.0), core) * g + uInkCol * fan, max(g * 0.95, fan * 1.6));
      }`,
      { uPivot: { value: new T.Vector2(cx + OX, cz + OZ) }, uR: { value: new T.Vector2(m.r0 ?? 0, m.r1 ?? 10) }, uArms: { value: m.arms || 1 },
        uAng: { value: 0 }, uDir: { value: 1 }, uHalf: { value: (m.armW ?? 30) * D2R / 2 }, uLead: { value: 0 }, uPil: { value: pv },
        uGlare: { value: new T.Color(0xb46cff) } },
      'uniform vec2 uPivot; uniform vec2 uR; uniform float uArms; uniform float uAng; uniform float uDir; uniform float uHalf; uniform float uLead; uniform vec3 uPil[8]; uniform vec3 uGlare; uniform float uSwell;');
    const mesh = this._flat(new T.PlaneGeometry(rect[2] - rect[0], rect[3] - rect[1]), mat, o.y ?? 0.03);
    mesh.position.x = OX + rcx; mesh.position.z = OZ + rcz; mesh.name = 'Gaze';
    const U = mat.uniforms, lead = o.lead ?? 2.75;
    const set = (angDeg, futDeg = angDeg) => { const d = posMod(futDeg - angDeg + 180, 360) - 180;
      U.uAng.value = angDeg * D2R; U.uDir.value = d >= 0 ? 1 : -1; U.uLead.value = Math.abs(d) * D2R; };
    return { object: mesh, uniforms: U, from, base, set, update: (tw) => set(base(tw), base(tw + lead)) };
  }
  // bearingDir(deg, elevDeg = 28): unit direction for a level-data bearing (engine convention atan2(dz, dx)), for cs.setRoom().
  bearingDir(deg, elev = 28) { const b = deg * Math.PI / 180, e = elev * Math.PI / 180;
    return new this.T.Vector3(Math.cos(b) * Math.cos(e), Math.sin(e), Math.sin(b) * Math.cos(e)); }

  // =============================================================== A3 L3 tide of dark: breathing surface with ripples + glints
  // tide([w, d]) -> { object, set(level y, warn 0..1) }. warn ramps 0->1 over the 3 s before a swell (from the tide mover's clock).
  // Put the tide-stones' material through fx.rim() so they read bright above it. 1 draw call.
  tide(size, o = {}) {
    const [w, d] = size, mat = this._flatMat(/* glsl */`
      vec2 q = vW.xz;
      float rip = 0.0;
      for (int k = 0; k < 4; k++) { vec2 c = vec2(v7h(vec2(float(k), 3.0)), v7h(vec2(float(k), 7.0))) * uSize - uSize * 0.5;
        float dd = length(vL - c); rip += sin(dd * 2.4 - uTime * (2.0 + 4.0 * uWarn)) * exp(-dd * 0.08); }
      rip = rip * 0.25 * (0.25 + uWarn);
      float edge = min(uSize.x * 0.5 - abs(vL.x), uSize.y * 0.5 - abs(vL.y));
      float lg = lampGap(vW.xz); if (lg < 0.0) discard; edge = min(edge, lg);
      vec3 c = umbralSurface(q, edge) * (1.0 + rip * 0.6) + uRimCol * max(rip, 0.0) * 0.5;
      float gl = step(0.985 - 0.05 * uWarn, v7n(q * 3.0 + uTime * 0.7)) * uWarn;     // wet glints rise before the swell
      outc = vec4(c + vec3(0.8, 0.85, 1.0) * gl, 0.92);`,
      { uSize: { value: new this.T.Vector2(w, d) }, uWarn: { value: 0 } }, 'uniform vec2 uSize; uniform float uWarn;');
    const m = this._flat(new this.T.PlaneGeometry(w, d), mat, o.y ?? 0); m.name = 'Tide';
    return { object: m, set: (y, warn = 0) => { m.position.y = y; mat.uniforms.uWarn.value = sat(warn); } };
  }

  // =============================================================== A3 L6/L8 tug-of-war front: boiling, leaning edge
  // front({ width (along the edge), depth (dark side, -x), y }) -> { object, set(lean 0..1, surge 0..1) }.
  // Local frame: the front line is x = 0 running along z; the Counter-Sun's dark is x < 0. Move/rotate the group with the mover.
  // lean: ramp 0->1 over the 2.5-3 s before a surge. surge: during the surge. o.lead = metres the surge covers in ~2.75 s. 4 draw calls.
  front(o = {}) {
    const T = this.T, w = o.width ?? 24, dep = o.depth ?? 30;
    const band = this.umbralBand([[-dep / 2, 0, dep, w, 0]], { y: o.y ?? 0, h: 0.12, veil: 0, motes: true, swell: false });
    const seg = this.low ? 24 : 48, P = [], UV = [], I = [];
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= 1; j++) { P.push(0, j, -w / 2 + w * i / seg); UV.push(i / seg, j); }
    for (let i = 0; i < seg; i++) { const a = i * 2; I.push(a, a + 2, a + 3, a, a + 3, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    const uni = { ...this.umbral, ...this._fogU(), uLean: { value: 0 }, uSurge: { value: 0 }, uHt: { value: o.height ?? 3.2 } };
    const mat = new T.ShaderMaterial({ uniforms: uni, fog: true, transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: /* glsl */`
        uniform float uTime; uniform float uLean; uniform float uSurge; uniform float uHt; varying vec2 vUv; varying vec3 vW;
        #include <fog_pars_vertex>
        ${GLSL_HASH}
        void main(){ vUv = uv; vec3 p = position;
          float n = v7n(vec2(p.z * 0.5, uTime * (0.8 + 2.0 * uLean)));
          p.y = uv.y * uHt * (0.75 + 0.5 * n + 0.3 * uSurge);
          p.x += uv.y * uHt * (0.15 + 0.55 * uLean + 0.35 * uSurge) + (n - 0.5) * 0.4 * uv.y;   // leans forward (+x) before a surge
          vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uLean; uniform float uSurge; varying vec2 vUv; varying vec3 vW;
        ${GLSL_UMBRAL}
        #include <fog_pars_fragment>
        void main(){
          float boil = v7n(vec2(vW.z * 1.2, vUv.y * 3.0 - uTime * (1.2 + 3.0 * uLean)));
          float top = 1.0 - smoothstep(0.55 + 0.3 * boil, 1.0, vUv.y);
          vec3 c = uInkCol * 1.1 + uRimCol * (0.25 + 0.6 * uLean) * smoothstep(0.4, 0.9, boil) * (1.0 - vUv.y);
          gl_FragColor = vec4(c, top * (0.82 + 0.15 * uLean));
          #include <fog_fragment>
        }` });
    const curtain = new T.Mesh(g, mat); curtain.name = 'Front_Edge'; curtain.renderOrder = 2;
    // lead wash on the floor ahead of the edge (x > 0), as deep as the surge travels in ~2.75 s (o.lead, default 8 m),
    // with a bright leading line at its far edge. Fades in with lean, so it doubles as the 2.5-3 s floor telegraph.
    const lead = o.lead ?? 8, leadMat = this._flatMat(/* glsl */`
      float u = (vL.x + uLeadW * 0.5) / uLeadW;               // 0 at the front line .. 1 at the far edge of the reach
      float ln = exp(-pow((1.0 - u) * uLeadW / 0.25, 2.0));
      outc = vec4(mix(uInkCol * 1.8 + uRimCol * 0.2, vec3(0.91, 0.88, 1.0), ln), (0.55 * (1.0 - u) + 0.9 * ln) * uLeanL);`,
      { uLeadW: { value: lead }, uLeanL: uni.uLean }, 'uniform float uLeadW; uniform float uLeanL;');
    const leadM = this._flat(new T.PlaneGeometry(lead, w), leadMat, (o.y ?? 0) + 0.025); leadM.position.x = lead / 2; leadM.name = 'Front_Lead';
    const grp = new T.Group(); grp.name = 'Front'; grp.add(band.object); grp.add(curtain); grp.add(leadM);
    return { object: grp, set: (lean, surge = 0) => { uni.uLean.value = sat(lean); uni.uSurge.value = sat(surge); leadM.visible = lean > 0.01; } };
  }

  // =============================================================== A3 braziers: permanent flame + light blast ring that shoves the front
  // brazier(model) -> { object(model), light(), lit } . model = lib.clone('Sun_Brazier') from lumen-v7.glb. 2 draw calls when lit.
  brazier(model) {
    const T = this.T, coals = model.getObjectByName('Sun_Brazier_Coals');
    const flameTex = this.tex.sun_flame || this._glow();
    const fl = new T.Sprite(new T.SpriteMaterial({ map: flameTex, color: 0xffe0b0, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
    fl.position.set(0, 2.45, 0); fl.scale.set(1.9, 2.4, 1); model.add(fl);
    const ringMat = this._flatMat(/* glsl */`
      float r = length(vL); float x = r - uR; float a = exp(-x * x / 0.6) * uA;
      outc = vec4(vec3(1.0, 0.82, 0.5) * 1.4, a);`, { uR: { value: 0 }, uA: { value: 0 } }, 'uniform float uR; uniform float uA;');
    ringMat.blending = T.AdditiveBlending;
    const ring = this._flat(new T.CircleGeometry(1, 48), ringMat, 0.05); ring.visible = false; ring.name = 'Brazier_Blast'; model.add(ring);
    const st = { lit: false, t: 9 };
    if (coals) coals.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.emissiveIntensity = 0.15; } });
    this._tick.push(dt => {
      st.t += dt;
      if (st.lit) { const k = 0.85 + 0.15 * Math.sin(this.time.value * 9 + model.id) * Math.sin(this.time.value * 5.3);
        fl.material.opacity = Math.min(1, st.t * 3) * k; fl.scale.set(1.9 * (0.95 + 0.1 * k), 2.4 * k, 1); }
      const u = st.t / 1.2; ring.visible = u < 1;
      if (u < 1) { const R = 1 + 13 * (1 - (1 - u) ** 2); ring.scale.setScalar(R + 1.5); ringMat.uniforms.uR.value = R; ringMat.uniforms.uA.value = (1 - u) * 0.9; }
    });
    return { object: model, get lit() { return st.lit; },
      light: () => { if (st.lit) return; st.lit = true; st.t = 0;
        if (coals) coals.traverse(m => { if (m.isMesh) m.material.emissiveIntensity = 2.2; }); } };
  }

  // =============================================================== A3 L2 bough telegraph: falling leaves where the shadow will land
  // leafFall({ n }) -> { object, setTarget(x, z, r, y), setOn(k) }. Drive setOn 0->1 over the 2.5-3 s before a swing, at the
  // spot the bough's wall-shadow will land (from the sway mover evaluated 2.75 s ahead). 1 draw call.
  leafFall(o = {}) {
    const T = this.T, n = o.n ?? (this.low ? 40 : 90), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aS', new T.Float32BufferAttribute(Array.from({ length: n }, () => Math.random()), 1));
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
    const uni = { uTime: this.time, uC: { value: new T.Vector4(0, 0, 3, 0) }, uOn: { value: 0 }, uPx: { value: this.low ? 22 : 30 } };
    const mat = new T.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec4 uC; uniform float uOn; uniform float uPx; attribute float aS; varying float vA; varying float vS;
        float hh(float x){ return fract(sin(x * 78.233) * 43758.5); }
        void main(){ float t = fract(aS * 7.0 + uTime / 2.6); float a = hh(aS) * 6.2831, rr = sqrt(hh(aS + 1.3)) * uC.z;
          vec3 p = vec3(uC.x + cos(a) * rr + sin(uTime * 2.0 + aS * 30.0) * 0.4 * (1.0 - t), uC.w + 7.0 * (1.0 - t), uC.y + sin(a) * rr);
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx / max(1.0, -mv.z) * 6.0;
          vA = uOn * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t)); vS = aS; }`,
      fragmentShader: /* glsl */`
        varying float vA; varying float vS;
        void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vS * 40.0), s = sin(vS * 40.0); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
          if (q.x * q.x * 9.0 + q.y * q.y * 2.6 > 0.25 * 2.6 * 0.5 * 2.0) discard;
          vec3 col = mix(vec3(0.72, 0.86, 0.5), vec3(1.0, 0.78, 0.55), step(0.6, fract(vS * 13.0)));
          gl_FragColor = vec4(col, vA); }` });
    const pts = new T.Points(g, mat); pts.name = 'LeafFall'; pts.frustumCulled = false;
    return { object: pts, setTarget: (x, z, r = 3, y = 0) => uni.uC.value.set(x, z, r, y), setOn: k => { uni.uOn.value = sat(k); pts.visible = k > 0.001; } };
  }

  // =============================================================== A2 the Counter-Sun
  // counterSun({ dist }) -> { object, update(camera, goodSunDir, { mode: 'hidden'|'smudge'|'full', dir?, eclipse: 0..1 }) }
  //   mode 'smudge' (L3-L4): a faint dark smudge low on the horizon, no corona. 'full' (L5+): black disc + thin bright corona.
  //   dir: its own direction (default: beside the good sun, 35 deg round, on the side away from s.travel). eclipse: 0 = home,
  //   1 = centred on the sun. With cs.setRoom() the home is frozen per room and only cs.announce() can move it.
  //   It is never a light: no THREE.Light, no lit material. 2 draw calls.
  counterSun(o = {}) {
    const T = this.T, dist = o.dist ?? 380, size = o.size ?? 26;
    const grp = new T.Group(); grp.name = 'CounterSun';   // keep dist < the sky sun disc's distance: the disc writes depth and hides it
    const disc = new T.Mesh(new T.CircleGeometry(size / 2, 40), new T.MeshBasicMaterial({ color: 0x06050c, fog: false, transparent: true, depthWrite: true }));
    disc.renderOrder = 10; grp.add(disc);
    const corTex = this.tex.counter_sun_corona || this._canvasTex(256, (g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s); const c = s / 2;
      for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, l = c * (0.42 + 0.12 * Math.random()); g.strokeStyle = `rgba(255,236,200,${0.05 + 0.08 * Math.random()})`;
        g.lineWidth = 2; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.4, c + Math.sin(a) * c * 0.4); g.lineTo(c + Math.cos(a) * l, c + Math.sin(a) * l); g.stroke(); }
      const r = g.createRadialGradient(c, c, c * 0.37, c, c, c * 0.47); r.addColorStop(0, 'rgba(255,250,235,0)'); r.addColorStop(0.3, 'rgba(255,250,235,1)'); r.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = r; g.beginPath(); g.arc(c, c, c * 0.5, 0, TAU); g.fill(); });
    const cor = new T.Mesh(new T.PlaneGeometry(size * 1.45, size * 1.45), new T.MeshBasicMaterial({ map: corTex, color: 0xffffff, fog: false, transparent: true,
      depthWrite: false, blending: T.AdditiveBlending }));
    cor.renderOrder = 11; grp.add(cor);
    // a soft cold halo around the disc so it reads against a bright sky in greyscale
    const halo = new T.Sprite(new T.SpriteMaterial({ map: this._glow(), color: 0x2a1f44, fog: false, transparent: true, depthWrite: false, opacity: 0.5 }));
    halo.scale.setScalar(size * 2.0); halo.renderOrder = 9; grp.add(halo);
    grp.visible = false;
    const D = new T.Vector3(), H = new T.Vector3(), S = new T.Vector3(), N = new T.Vector3(), AX = new T.Vector3();
    const UP = new T.Vector3(0, 1, 0), side = new T.Vector3(), hz = new T.Vector3();
    // default home: beside the good sun (o.beside = 35 deg round the horizon) on the side AWAY from the room's travel direction
    const besideSun = (out, sun, travel) => {
      hz.set(sun.x, 0, sun.z); if (hz.lengthSq() < 1e-6) hz.set(1, 0, 0); hz.normalize();
      side.crossVectors(UP, hz).normalize(); if (travel && side.x * travel.x + side.z * travel.z > 0) side.negate();
      const b = (o.beside ?? 35) * Math.PI / 180, el = Math.max(Math.asin(Math.min(1, Math.max(-1, sun.y))), 10 * Math.PI / 180);
      hz.multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b)).normalize();
      return out.set(hz.x * Math.cos(el), Math.sin(el), hz.z * Math.cos(el));
    };
    let room = null, ann = null; const H0 = new T.Vector3(), lastT = { v: this.time.value };
    const update = (camera, sunDir, s = {}) => {
      const mode = s.mode ?? 'full'; grp.visible = mode !== 'hidden'; if (!grp.visible) return;
      S.copy(sunDir).normalize();
      const dt = Math.max(0, this.time.value - lastT.v); lastT.v = this.time.value;
      if (ann) { ann.t += dt; const u = smooth(0, 1, ann.t / ann.dur); H0.copy(ann.from).lerp(ann.to, u).normalize(); if (ann.t >= ann.dur) ann = null; }
      if (room !== null) H.copy(H0);                       // locked for the room: s.dir is ignored (use announce())
      else if (s.dir) H.copy(s.dir).normalize(); else besideSun(H, S, s.travel);
      // eclipse travel in two legs: home -> a staging point ~3 sun-widths beside the sun (first 30 %), then it edges onto the
      // disc (last 70 %, >= 3 s with the default 5 s lead), so the "black disc edges onto the sun" beat is always readable.
      const e = sat(s.eclipse ?? 0);
      AX.crossVectors(S, H); if (AX.lengthSq() < 1e-6) AX.set(0, 1, 0); AX.normalize();
      N.copy(S).applyAxisAngle(AX, -(o.stage ?? 0.2));          // staging point, on the home side of the sun
      if (e < 0.3) D.copy(H).lerp(N, smooth(0, 0.3, e)).normalize(); else D.copy(N).lerp(S, smooth(0.3, 1, e)).normalize();
      grp.position.copy(camera.position).addScaledVector(D, dist); grp.quaternion.copy(camera.quaternion);
      const smudge = mode === 'smudge';
      grp.scale.setScalar(smudge ? 0.7 : 1);
      disc.material.opacity = smudge ? 0.28 : 1;
      halo.material.opacity = (smudge ? 0.3 : 0.35) + (ann ? 0.3 * (0.5 + 0.5 * Math.sin(this.time.value * 6)) : 0);   // pulses while announcing a move
      cor.visible = !smudge;
      cor.material.color.setScalar(0.9 + 1.6 * smooth(0.6, 1, e));   // corona flares as it covers the sun (bloom picks it up)
      cor.rotation.z += 0.0008;
    };
    return { object: grp, update,
      // setRoom(id, { dir?, travel?, sunDir? }): freeze the Counter-Sun's home for this room (call on room entry). dir wins (e.g.
      // fx.bearingDir(gaze.from) in L8 R2-R3); else beside the good sun, away from travel (Vector3, xz used). Same id = no-op.
      setRoom: (id, r = {}) => { if (room === id) return; room = id; ann = null;
        if (r.dir) H0.copy(r.dir).normalize(); else besideSun(H0, S.copy(r.sunDir ?? new T.Vector3(0.3, 0.8, 0.2)).normalize(), r.travel); },
      // announce(dir, secs = 3): the only way to move it inside a room: a visible slide (>= 2.5 s) with a pulsing halo. Pair it with
      // a level event / hint and a sound; re-time any gaze.from that depends on it at the same moment.
      announce: (dir, secs = 3) => { ann = { from: H0.clone(), to: dir.clone().normalize(), t: 0, dur: Math.max(2.5, secs) }; },
      clearRoom: () => { room = null; ann = null; },
      get announcing() { return !!ann; } };
  }

  // Eclipse look (A2): from the eclipse rule window [t0, t1] (seconds on the level clock) and the rule's swell (m),
  // returns everything the visuals need. Feed out.swell to fx.umbral.uSwell.value (every umbral surface swells together).
  //   approach: Counter-Sun travel (starts lead=5 s before t0; the last 3.5 s are the disc edging onto the sun), dim: 0..1 dimming,
  //   inhale: 0..1 pulse just before the swell (rims brighten, motes rush inward; the footprint never shrinks),
  //   swell: visual swell in metres: reaches full 0.4 s BEFORE the rule does and releases only after it (never understates).
  eclipse(t, t0, t1, swellMax = 4, o = {}) {
    const lead = o.lead ?? 5, rel = o.release ?? 1.5;
    const approach = smooth(t0 - lead, t0, t) * (1 - smooth(t1, t1 + rel, t));
    const dim = smooth(t0 - 1.2, t0, t) * (1 - smooth(t1, t1 + rel, t));
    const inhale = smooth(t0 - 1.4, t0 - 0.5, t) * (1 - smooth(t0 - 0.5, t0 + 0.4, t));
    const swell = swellMax * (smooth(t0 - 1.0, t0 - 0.4, t) * (1 - smooth(t1 + 0.05, t1 + 0.8, t)));
    return { approach, dim, inhale, swell };
  }
  // applyEclipse(e, { sun, hemi, ambient, fog, base }) — cheap world grade, no extra post pass (60 fps on phones):
  // base = { sun: intensity, hemi: intensity, amb: intensity, fogColor: THREE.Color } captured once per level.
  applyEclipse(e, r) {
    const T = this.T, k = e.dim;
    if (r.sun) r.sun.intensity = r.base.sun * (1 - 0.72 * k);
    if (r.hemi) r.hemi.intensity = r.base.hemi * (1 - 0.35 * k);
    if (r.ambient) r.ambient.intensity = r.base.amb * (1 - 0.3 * k);
    if (r.fog && r.base.fogColor) r.fog.color.copy(r.base.fogColor).lerp(this._cool ??= new T.Color(0x5a5f8c), 0.55 * k);
    this.umbral.uSwell.value = e.swell; this.umbral.uPulse.value = e.inhale;
  }

  // =============================================================== A4 lamp ward ring (absolute ward, readable on the ground)
  // lampWard(r = 4.5) -> { object }. Replaces the thin 4.2-4.5 ring in K.lamp. 1 draw call. Drawn above umbral surfaces.
  lampWard(r = 4.5, o = {}) {
    const mat = this._flatMat(/* glsl */`
      float d = length(vL); float x = d - uR;
      float band = exp(-x * x / 0.02) * 0.8; float stroke = exp(-pow(x - 0.24, 2.0) / 0.006) * 0.55;
      float fill = (1.0 - smoothstep(uR - 0.6, uR, d)) * 0.10;
      float a = atan(vL.y, vL.x); float tick = step(0.78, fract(a / 6.2831853 * 16.0 + uTime * 0.03)) * exp(-pow(x + 0.35, 2.0) / 0.01) * 0.45;
      vec3 wc = uWard * (0.75 + 0.35 * band); wc = mix(wc, vec3(0.12, 0.08, 0.05), stroke / max(0.001, band + stroke));
      outc = vec4(wc, clamp(band + fill + tick + stroke, 0.0, 0.9));`,
      { uR: { value: r }, uWard: { value: new this.T.Color(o.color ?? 0xffc46a) } }, 'uniform float uR; uniform vec3 uWard;');
    const m = this._flat(new this.T.CircleGeometry(r + 0.35, 64), mat, o.y ?? 0.06); m.renderOrder = 4; m.name = 'LampWard';
    return { object: m, uniforms: mat.uniforms };
  }
  // lampWards(list, o): merge N lamp ward rings [{ x, y, z, r }] into ONE draw call per level.
  lampWards(list, o = {}) {
    const T = this.T, segs = this.low ? 40 : 64, yOff = o.y ?? 0.06;
    const pos = [], locR = [], idx = [];
    for (const it of list) {
      const r = it.r ?? 4.5, rad = r + 0.35, base = pos.length / 3;
      const cx = it.x, cy = (it.y ?? 0) + yOff, cz = it.z;
      pos.push(cx, cy, cz);
      locR.push(0, 0, r);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const lx = Math.cos(a) * rad, ly = Math.sin(a) * rad;
        pos.push(cx + lx, cy, cz - ly);
        locR.push(lx, ly, r);
      }
      for (let i = 0; i < segs; i++) {
        idx.push(base, base + 1 + i, base + 1 + ((i + 1) % segs));
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLocR', new T.Float32BufferAttribute(locR, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mat = new T.ShaderMaterial({
      uniforms: { ...this.umbral, ...this._fogU(), uOn: { value: 1 }, uWard: { value: new T.Color(o.color ?? 0xffc46a) } },
      fog: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: /* glsl */`
        attribute vec3 aLocR; varying vec2 vL; varying float vR;
        #include <fog_pars_vertex>
        void main(){ vL = aLocR.xy; vR = aLocR.z; vec4 wp = modelMatrix * vec4(position, 1.0);
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn; uniform vec3 uWard; varying vec2 vL; varying float vR;
        ${GLSL_UMBRAL}
        #include <fog_pars_fragment>
        void main(){
          float d = length(vL); float x = d - vR;
          float band = exp(-x * x / 0.02) * 0.8; float stroke = exp(-pow(x - 0.24, 2.0) / 0.006) * 0.55;
          float fill = (1.0 - smoothstep(vR - 0.6, vR, d)) * 0.10;
          float a = atan(vL.y, vL.x); float tick = step(0.78, fract(a / 6.2831853 * 16.0 + uTime * 0.03)) * exp(-pow(x + 0.35, 2.0) / 0.01) * 0.45;
          vec3 wc = uWard * (0.75 + 0.35 * band); wc = mix(wc, vec3(0.12, 0.08, 0.05), stroke / max(0.001, band + stroke));
          gl_FragColor = vec4(wc, clamp(band + fill + tick + stroke, 0.0, 0.9) * uOn);
          #include <fog_fragment>
        }`,
    });
    const m = new T.Mesh(g, mat); m.renderOrder = 4; m.name = 'LampWards';
    return { object: m, uniforms: mat.uniforms };
  }

  // =============================================================== Foto's light ring with a red evil-sun rim (Mobile/Low cue)
  // patchFotoRing(lightRing.material): keeps the existing ring (map/color/opacity API unchanged) and adds .userData.setEvil(0..1).
  patchFotoRing(mat) {
    const u = { value: 0 }, T = this.T, time = this.time;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uEvil = u; sh.uniforms.uTime = time;
      sh.fragmentShader = 'uniform float uEvil; uniform float uTime;\n' + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        #ifdef USE_MAP
          float v7d = length(vMapUv - 0.5) * 2.0;
          float v7r = smoothstep(0.84, 0.9, v7d) * (1.0 - smoothstep(0.95, 1.0, v7d)) * uEvil * (0.8 + 0.2 * sin(uTime * 9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.1, 0.18), v7r);
          diffuseColor.a = max(diffuseColor.a, v7r * 0.95);
        #endif`);
    };
    mat.customProgramCacheKey = () => 'v7fotoring';
    mat.needsUpdate = true;
    mat.userData.setEvil = v => { u.value = sat(v); };
    return mat;
  }

  // =============================================================== evil-sun ground tint (red-violet), works on every preset
  // evilTint({ cells=24, cell=2, threshold, lead=2.75 }) -> { patch(material), update(cx, cz, evilAt, o?), uniforms }
  //   evilAt(x, z, dt) -> the rule's evil-sun exposure at world (x, z), dt seconds from now (movers/suns are deterministic, so
  //   evaluate them at t + dt). Tint shows ONLY where exposure >= threshold now (the drain threshold), stronger the further over.
  //   A fainter flickering edge + wash marks cells that will cross the threshold within `lead` s (sampled at lead and lead/2),
  //   so the red always arrives with a 2.5-3 s warning. Foto's ring rim (patchFotoRing) should use the same threshold.
  //   patch() every ground/terrain material once (chains any existing onBeforeCompile). Call update() at 4-5 Hz around Foto;
  //   o.rows (e.g. 6) refreshes part of the grid per call (each cell = 3 evilAt calls). 1 RGBA texture, no extra draw calls.
  evilTint(o = {}) {
    const T = this.T, N = o.cells ?? 24, cell = o.cell ?? 2, data = new Uint8Array(N * N * 4);
    const thr0 = o.threshold ?? 0.5, lead0 = o.lead ?? 2.75;
    const tex = new T.DataTexture(data, N, N, T.RGBAFormat); tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
    const uni = { uEvilTex: { value: tex }, uEvilRect: { value: new T.Vector4(0, 0, N * cell, 0) }, uEvilTime: this.time, uEvilSoft: { value: 0 } };
    let row = 0, ox = 0, oz = 0;
    return { uniforms: uni,
      patch: (mat) => {
        if (mat.userData.v7evil) return mat; mat.userData.v7evil = true;
        const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
        mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
          Object.assign(sh.uniforms, uni);
          sh.vertexShader = 'varying vec3 vV7w;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 v7p = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              v7p = instanceMatrix * v7p;
            #endif
            vV7w = (modelMatrix * v7p).xyz; }`);
          sh.fragmentShader = 'uniform sampler2D uEvilTex; uniform vec4 uEvilRect; uniform float uEvilTime; uniform float uEvilSoft; varying vec3 vV7w;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            { // uEvilSoft (def.art.organicTint): world-space warp of ~half a cell so burn edges are ragged, not a 2 m tile grid
              vec2 v7j = vec2(sin(vV7w.x * 1.7 + vV7w.z * 0.9) + sin(vV7w.z * 2.3 - vV7w.x * 0.6),
                              sin(vV7w.z * 1.9 + vV7w.x * 1.1) + sin(vV7w.x * 2.9 - vV7w.z * 0.7)) * 0.28 * uEvilSoft;
              vec2 v7uv = (vV7w.xz + v7j - uEvilRect.xy) / uEvilRect.z;
              vec4 v7t = texture2D(uEvilTex, v7uv) * step(0.0, v7uv.x) * step(v7uv.x, 1.0) * step(0.0, v7uv.y) * step(v7uv.y, 1.0) * uEvilRect.w;
              float v7e = smoothstep(0.25, 0.4, v7t.r) * (0.55 + 0.45 * v7t.r);          // over the threshold now (hard edge)
              float v7s = v7t.g * (1.0 - smoothstep(0.1, 0.3, v7t.r));                   // will be over it within the lead
              float v7edge = smoothstep(0.08, 0.45, v7s) * (1.0 - smoothstep(0.55, 0.92, v7s));
              float v7f = 0.6 + 0.4 * sin(uEvilTime * 7.0 + vV7w.x * 0.9 + vV7w.z * 0.7);
              float v7h = step(0.62, fract((vV7w.x + vV7w.z) * 0.9 - uEvilTime * 0.6));      // faint moving hatch: "coming", not "here"
              float v7l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
              vec3 v7c = vec3(0.95, 0.26, 0.55) * (0.45 + 0.7 * v7l);
              // soft look: the burn darkens the ground toward violet and keeps its texture (inverse light), instead of a flat pink fill
              v7c = mix(v7c, diffuseColor.rgb * vec3(0.55, 0.34, 0.82) + vec3(0.09, 0.015, 0.13), uEvilSoft);
              float v7p = 1.0 - uEvilSoft * 0.18 * (0.5 + 0.5 * sin(vV7w.x * 0.45 + 1.3 * sin(vV7w.z * 0.37)));
              diffuseColor.rgb = mix(diffuseColor.rgb, v7c, clamp((v7e * 0.62 + (v7edge * 0.5 + v7s * (0.16 + 0.24 * v7h)) * v7f) * v7p, 0.0, 0.75)); }`);
        };
        mat.customProgramCacheKey = () => prevKey() + '|v7evil2';
        mat.needsUpdate = true; return mat;
      },
      update: (cx, cz, evilAt, uo = {}) => {
        if (typeof uo === 'number') uo = { rows: uo };
        const rows = uo.rows ?? N, thr = uo.threshold ?? thr0, lead = uo.lead ?? lead0;
        if (row === 0) { ox = Math.round(cx / cell) * cell - N * cell / 2; oz = Math.round(cz / cell) * cell - N * cell / 2; }
        for (let k = 0; k < rows && row < N; k++, row++) for (let i = 0; i < N; i++) {
          const x = ox + (i + 0.5) * cell, z = oz + (row + 0.5) * cell, e0 = evilAt(x, z, 0);
          const over = e0 >= thr ? 0.4 + 0.6 * sat((e0 - thr) / Math.max(1e-3, thr)) : 0;
          const soon = over > 0 ? 0 : (evilAt(x, z, lead * 0.5) >= thr || evilAt(x, z, lead) >= thr) ? 1 : 0;
          const j = (row * N + i) * 4; data[j] = over * 255; data[j + 1] = soon * 255; data[j + 2] = 0; data[j + 3] = 255; }
        if (row >= N) { row = 0; uni.uEvilRect.value.set(ox, oz, N * cell, 1); tex.needsUpdate = true; }
      } };
  }

  // =============================================================== small helpers
  // rim(material, color, power): bright fresnel rim (tide-stones above the tide, islet moss in reach). Standard/Lambert/Phong.
  rim(mat, color = 0xe8f0ff, power = 2.0, strength = 0.9) {
    const T = this.T, u = { uRimC: { value: new T.Color(color) }, uRimP: { value: power }, uRimK: { value: strength } };
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); Object.assign(sh.uniforms, u);
      sh.fragmentShader = 'uniform vec3 uRimC; uniform float uRimP; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uRimC * uRimK * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), uRimP);`); };
    const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    mat.customProgramCacheKey = () => pk() + '|v7rim'; mat.needsUpdate = true;
    mat.userData.setRim = k => { u.uRimK.value = k; };
    return mat;
  }
  // glow(object, k, color?): emissive ramp on a node's materials (moonpetals opening, islet moss in reach, hour-mark pulse,
  // pipe mouth before pouring, light-bridge anchor dimming). Clones materials once per node so instances stay independent.
  glow(obj, k, color) {
    obj.traverse(m => { if (!m.isMesh || !m.material.emissive) return;
      if (!m.userData.v7base) { m.material = m.material.clone(); m.userData.v7base = m.material.emissiveIntensity || 1; }
      if (color !== undefined) m.material.emissive.set(color);
      m.material.emissiveIntensity = m.userData.v7base * k; });
  }
  // creak(u, dir): L2 bough telegraph. u = 0..1 over the 2.5-3 s before a swing; returns a lean (radians) to ADD to the
  // bough visual's rotation: a creaking wobble that grows into a lean toward the swing direction (dir = +1 / -1).
  creak(u, dir = 1) { if (u <= 0) return 0; const t = this.time.value;
    return u * (0.025 * Math.sin(t * 11.0) + 0.015 * Math.sin(t * 17.3)) + dir * u * u * 0.07; }
  // moonpetal(model, open 0..1): petals open at dusk (scale + silver glow). model = lib.clone('Moonpetal').
  moonpetal(model, open) {
    const b = model.getObjectByName('Moonpetal_Bloom'); if (!b) return;
    const s = 0.35 + 0.65 * smooth(0, 1, open); b.scale.set(s, 0.5 + 0.5 * s, s); this.glow(b, 0.05 + 0.95 * open);
  }
  // moonpetalPool({ r = 3 }) -> { object, set(open 0..1) }: the petal's lit SAFE zone on the ground (+12 at night, like moonlight
  // and crystal pools). r must be the rule's radius: levels-draft.js (design/levels) uses R = 3.0 m in Gloamcap's def.light;
  // pass the level's value if it changes. Silver-white fill with a gold core, and a crisp bright ring exactly at r (inside edge on
  // r), drawn above umbral surfaces and over the tide (the petal wins inside r, confirmed). Never violet. Light: use pool.light()
  // or a PointLight with distance = pool.lightRange (o.lightRange, default 1.3 r = 3.9 m, decay 2); the safe edge stays crisp at r.
  // 1 draw call per petal.
  moonpetalPool(o = {}) {
    const r = o.r ?? 3.0, mat = this._flatMat(/* glsl */`
      float d = length(vL); if (d > uR + 0.25) discard;
      float x = d - uR;
      float ring = exp(-pow((x + 0.07) / 0.06, 2.0));                        // bright line just inside the safe edge
      float fill = (1.0 - smoothstep(uR - 0.12, uR - 0.02, d)) * (0.42 + 0.18 * (1.0 - d / uR));   // even lit floor right up to the edge
      float core = exp(-d * d / (uR * uR * 0.06));
      float shim = 0.92 + 0.08 * sin(uTime * 1.3 + d * 2.0);
      vec3 c = mix(vec3(0.78, 0.84, 0.95), vec3(1.0, 0.85, 0.5), core * 0.7);
      outc = vec4(c * (1.0 + 0.6 * ring + 0.4 * core), clamp((fill + core * 0.3 + ring * 0.9) * shim, 0.0, 0.95) * uOpen);`,
      { uR: { value: r }, uOpen: { value: 0 } }, 'uniform float uR; uniform float uOpen;');
    const m = this._flat(new this.T.CircleGeometry(r + 0.3, 48), mat, o.y ?? 0.07); m.renderOrder = 4; m.name = 'Moonpetal_Pool';
    const lightRange = o.lightRange ?? r * 1.3;
    return { object: m, r, lightRange, set: k => { mat.uniforms.uOpen.value = sat(k); m.visible = k > 0.001; },
      light: (color = 0x9fd8ff, intensity = 6) => { const L = new this.T.PointLight(color, intensity, lightRange, 2); L.position.y = 1.2; return L; } };
  }
  // flicker(u): light-bridge fade telegraph. u = 0 steady .. 1 about to vanish (ramp over the 1.5 s before fading).
  // Returns a 0..1 visibility multiplier for plank opacity / emissive (deterministic in time).
  flicker(u) {
    if (u <= 0) return 1; const t = this.time.value, h = Math.sin(t * 61.7) * Math.sin(t * 23.3 + 1.7);
    return 1 - u * (0.35 + 0.65 * (h > 0.2 - u * 0.6 ? 1 : 0));
  }
  // louvre(model): drive a Louvre_Span's slats (8 slats, 0.5 m pitch, each pivots about its own long axis).
  // set(open 0..1, rattle 0..1): rattle = the 1 s before opening (small shaking and a crack of light). 1 extra draw call per span.
  louvre(model) {
    const sl = model.getObjectByName('Louvre_Span_Slats'); if (!sl) return { set() {} };
    const mesh = sl.isMesh ? sl : sl.getObjectByProperty('isMesh', true);
    const u = { uOpen: { value: 0 }, uRat: { value: 0 }, uTime: this.time };
    mesh.material = mesh.material.clone();
    mesh.material.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u);
      sh.vertexShader = 'uniform float uOpen; uniform float uRat; uniform float uTime;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { float k = floor((transformed.z + 2.0) / 0.5); float pz = -1.75 + 0.5 * k;
            float ang = uOpen * 1.35 + uRat * (0.07 + 0.05 * sin(uTime * 38.0 + k * 1.7));
            float c = cos(ang), s = sin(ang); vec2 q = vec2(transformed.z - pz, transformed.y);
            transformed.z = pz + c * q.x - s * q.y; transformed.y = s * q.x + c * q.y; }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          { float k = floor((position.z + 2.0) / 0.5); float ang = uOpen * 1.35 + uRat * 0.07; float c = cos(ang), s = sin(ang);
            objectNormal.zy = vec2(c * objectNormal.z - s * objectNormal.y, s * objectNormal.z + c * objectNormal.y); }`); };
    mesh.material.customProgramCacheKey = () => 'v7louvre'; mesh.frustumCulled = false;
    if (mesh.customDepthMaterial === undefined) mesh.castShadow = true;
    return { set: (open, rattle = 0) => { u.uOpen.value = sat(open); u.uRat.value = sat(rattle); } };
  }
  // louvreRow({ mech, spans, leakDrop = 4.2, onRattle, onOpen, onClose, bands? }) -> { update(tw, sunDir?), state[] }
  //   Drives a whole gallery from the v7-engine 'shutter' mech (zones.js): mech = { segs: [[a, b], ...], period=16, open=7,
  //   step=2.86, phase=0 } and spans[k] = the Louvre_Span model over segs[k] (span by span). Per span k the rule is a wall while
  //   ph = posMod(tw + phase - k*step, period) >= open; it OPENS when ph wraps to 0.
  //   * rattle cue: for the last 1.0 s before each opening the slats shake and onRattle(k, span) fires ONCE at exactly 1.0 s
  //     (bind the rattle sound there). onOpen(k) fires at the opening, onClose(k) when the slats start closing.
  //   * leaked light: warm light stripes on the floor under the slat gaps ramp up over that same 1 s (decal, leakDrop m below the
  //     slats, shifted along the sun so it lands where the real light will). It fades as the slats open and real sun arrives.
  //   * visuals never understate the wall: slats finish closing 0.1 s BEFORE the rule closes and only start opening at ph = 0.
  //   bands[k] (optional): the umbralBand under span k; setOn() follows the slats. 2 draw calls per span (slats + leak decal).
  louvreRow(o = {}) {
    const T = this.T, m = o.mech || {}, spans = o.spans || [], drop = o.leakDrop ?? 4.2, posMod = (a, n) => ((a % n) + n) % n;
    const per = m.period || 16, openAt = m.open ?? 7, step = m.step ?? 2.86, ph0 = m.phase || 0, CLOSE = 0.6, OPEN = 0.5;
    const state = spans.map((sp, k) => {
      const drv = this.louvre(sp);
      const leakMat = this._flatMat(/* glsl */`
        float zz = vL.y;                                                     // plane local y = span local -z
        float g = fract((zz + 2.0) / 0.5); float gap = exp(-pow(min(g, 1.0 - g) * 0.5 / 0.05, 2.0)) * step(abs(zz), 2.02) * step(abs(vL.x), 2.05);
        float fl = 0.75 + 0.25 * sin(uTime * 31.0 + zz * 5.0);
        outc = vec4(vec3(1.0, 0.86, 0.6) * (1.2 + gap), gap * uLeak * fl * 0.9);`,
        { uLeak: { value: 0 } }, 'uniform float uLeak;');
      leakMat.blending = T.AdditiveBlending;
      const leak = this._flat(new T.PlaneGeometry(4.3, 4.2), leakMat, -drop + 0.26);   // just above the 0.22 m band slab leak.renderOrder = 5; leak.name = 'Louvre_Leak'; leak.visible = false;
      sp.add(leak);
      return { k, drv, leak, leakMat, closed: true, rattled: false, open: 0, rattle: 0, toOpen: 0 };
    });
    const _v = new T.Vector3(), _v2 = new T.Vector3();
    const update = (tw, sunDir) => {
      for (const st of state) {
        const ph = posMod(tw + ph0 - st.k * step, per), wall = ph >= openAt, toOpen = wall ? per - ph : 0;
        // slats: open over OPEN s after ph = 0; close over CLOSE s ending 0.1 s before the rule turns the wall on
        let op = wall ? 0 : Math.min(smooth(0, OPEN, ph), 1 - smooth(openAt - CLOSE - 0.1, openAt - 0.1, ph));
        const rat = wall && toOpen <= 1 ? 1 - toOpen : 0;
        if (wall && toOpen <= 1 && !st.rattled) { st.rattled = true; o.onRattle?.(st.k, spans[st.k]); }
        if (!wall && st.closed) { st.closed = false; st.rattled = false; o.onOpen?.(st.k, spans[st.k]); }
        if (!wall && !st.closed && ph >= openAt - CLOSE - 0.1 && !st.closing) { st.closing = true; o.onClose?.(st.k, spans[st.k]); }
        if (wall) { st.closed = true; st.closing = false; }
        st.drv.set(op, rat); st.open = op; st.rattle = rat; st.toOpen = toOpen;
        const lk = Math.max(rat, wall ? 0 : 1 - smooth(0, OPEN * 1.6, ph));
        st.leakMat.uniforms.uLeak.value = lk; st.leak.visible = lk > 0.01;
        if (sunDir && sunDir.y > 0.05 && st.leak.visible) {   // land the stripes where the real light will fall (span-local)
          const sp = spans[st.k]; sp.updateWorldMatrix(true, false); const P = sp.localToWorld(_v.set(0, -drop + 0.26, 0)), top = sp.localToWorld(_v2.set(0, 0, 0)), hgt = top.y - P.y;
          P.x -= sunDir.x / sunDir.y * hgt; P.z -= sunDir.z / sunDir.y * hgt; st.leak.position.copy(sp.worldToLocal(P)); }
        o.bands?.[st.k]?.setOn(1 - op);
      }
    };
    return { update, state };
  }
  // blackTwin({ r, puffs, seed }) -> { object, setVel(vx, vz) }: the Counter-Sun's copy of a white cloud, in the wall look,
  // trailing smoke. Pair with umbralDisc(r) on the ground for its exact wall footprint. 2 draw calls (+1 for the disc).
  blackTwin(o = {}) {
    const T = this.T, r = o.r ?? 4, n = o.puffs ?? 5, grp = new T.Group(); grp.name = 'BlackTwin';
    const geos = []; let s = o.seed ?? 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const g = new T.IcosahedronGeometry(r * (0.45 + 0.3 * rnd()), 1); g.scale(1, 0.55, 1);
      g.translate((rnd() - 0.5) * r * 1.3, (rnd() - 0.5) * r * 0.2, (rnd() - 0.5) * r * 1.3); geos.push(g); }
    const merged = mergeGeos(T, geos); const puff = new T.Mesh(merged, new T.MeshBasicMaterial()); this.umbralWrap(puff); puff.castShadow = true; grp.add(puff);
    const m = this.low ? 30 : 70, g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(m * 3), 3));
    g.setAttribute('aS', new T.Float32BufferAttribute(Array.from({ length: m }, () => Math.random()), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
    const uni = { uTime: this.time, uV: { value: new T.Vector2(1, 0) }, uR: { value: r }, uPx: { value: this.low ? 70 : 90 }, uInkCol: this.umbral.uInkCol };
    const sm = new T.Points(g, new T.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        uniform float uTime; uniform vec2 uV; uniform float uR; uniform float uPx; attribute float aS; varying float vA;
        float hh(float x){ return fract(sin(x * 57.31) * 43758.5); }
        void main(){ float t = fract(aS * 5.0 + uTime / 3.0); vec2 back = -normalize(uV + 1e-4);
          vec3 p = vec3(back.x, 0.0, back.y) * (uR * 0.6 + t * uR * 2.2) + vec3((hh(aS) - 0.5) * uR, (hh(aS + 2.0) - 0.4) * uR * 0.5 + t * 1.5, (hh(aS + 4.0) - 0.5) * uR);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (0.6 + t) / max(1.0, -mv.z) * 6.0; vA = (1.0 - t) * 0.55; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uInkCol; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); if (d > 0.25) discard;
          gl_FragColor = vec4(uInkCol * 1.6, vA * (1.0 - d * 4.0)); }` }));
    sm.frustumCulled = false; grp.add(sm);
    return { object: grp, setVel: (vx, vz) => uni.uV.value.set(vx, vz) };
  }
  // sunMote() -> { object, collect() }: the optional warm mote (A7). 1 sprite + 1 small Points. Never place on the main path.
  sunMote() {
    const T = this.T, grp = new T.Group(); grp.name = 'SunMote';
    const sp = new T.Sprite(new T.SpriteMaterial({ map: this._glow(), color: 0xffd27a, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    sp.scale.setScalar(0.9); grp.add(sp);
    const core = new T.Sprite(new T.SpriteMaterial({ map: this._glow(), color: 0xfff4d6, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    core.scale.setScalar(0.35); grp.add(core);
    const st = { got: false, t: 0 };
    this._tick.push(dt => { st.t += dt; const b = 0.6 + 0.12 * Math.sin(this.time.value * 2.2);
      if (!st.got) { grp.position.y = (grp.userData.y0 ??= grp.position.y) + 0.15 * Math.sin(this.time.value * 1.6); sp.scale.setScalar(0.9 * (1 + 0.15 * b)); }
      else { const k = Math.max(0, 1 - st.t / 0.6); sp.scale.setScalar(0.9 + 3 * (1 - k)); sp.material.opacity = k; core.material.opacity = k; grp.visible = k > 0; } });
    return { object: grp, collect: () => { if (!st.got) { st.got = true; st.t = 0; } } };
  }
}

// tiny local merge (position/normal only) so the kit does not need BufferGeometryUtils
function mergeGeos(T, geos) {
  const P = [], N = [], I = []; let off = 0;
  for (let g of geos) { g = g.index ? g : g; const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) I.push(i + off);
    off += p.count; }
  const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); out.setIndex(I); out.computeBoundingSphere(); return out;
}
