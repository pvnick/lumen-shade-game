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
${GLSL_HASH}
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
  // parent-local). o: { y=0 ground height, h=0.22 slab height, veil=1.5 veil height (0 = none), motes=true }.
  // Returns { object, setOn(k) } — setOn(0..1) fades a moving wall in/out (louvre span closed/open, etc.).
  // Mobile: 1 draw call for the slab + 1 for the veil + 1 for motes, per call (merge many rects into one call).
  umbralBand(rects, o = {}) {
    const T = this.T, y0 = o.y ?? 0, h = o.h ?? 0.22, vh = o.veil ?? 1.5;
    const P = [], OUT = [], LOC = [], UP = [], IDX = [], VP = [], VOUT = [], VUP = [], VIDX = [], MOTE = [];
    const pushV = (arrP, arrO, arrU, x, y, z, ox, oz, up) => { arrP.push(x, y, z); arrO.push(ox, oz); arrU.push(up); };
    for (const r of rects) {
      const [cx, cz, w, d, yaw = 0] = r, hx = w / 2, hz = d / 2, c = Math.cos(yaw), s = Math.sin(yaw);
      // local (lx, lz) -> world: x = cx + lx c + lz s ; z = cz - lx s + lz c   (three.js rotation.y = yaw convention)
      const W = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
      const O = (sx, sz) => [sx * c + sz * s, -sx * s + sz * c];
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      // top face (4 verts)
      let b = P.length / 3;
      for (const [sx, sz] of corners) { const [x, z] = W(sx * hx, sz * hz), [ox, oz] = O(sx, sz); pushV(P, OUT, UP, x, y0 + h, z, ox, oz, 1); LOC.push(sx * hx, sz * hz, hx, hz); }
      IDX.push(b, b + 2, b + 1, b, b + 3, b + 2);
      // sides (4 quads)
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4]; b = P.length / 3;
        for (const [sx, sz, up] of [[ax, az, 0], [bx, bz, 0], [bx, bz, 1], [ax, az, 1]]) {
          const [x, z] = W(sx * hx, sz * hz), [ox, oz] = O(sx, sz); pushV(P, OUT, UP, x, y0 + up * h, z, ox, oz, up); LOC.push(sx * hx, sz * hz, hx, hz);
        }
        IDX.push(b, b + 1, b + 2, b, b + 2, b + 3);
        if (vh > 0) {   // veil: a soft dark curtain standing on the slab edge, so the band reads as a wall from a tilted camera
          const vb = VP.length / 3;
          for (const [sx, sz, up] of [[ax, az, 0], [bx, bz, 0], [bx, bz, 1], [ax, az, 1]]) {
            const [x, z] = W(sx * hx, sz * hz), [ox, oz] = O(sx, sz); pushV(VP, VOUT, VUP, x, y0 + h + up * vh, z, ox, oz, up);
          }
          VIDX.push(vb, vb + 1, vb + 2, vb, vb + 2, vb + 3);
        }
      }
      if (o.motes !== false) {   // motes drifting inward from the edges
        const n = Math.min(this.low ? 24 : 80, Math.ceil(w * d / (this.low ? 7 : 2.5)));
        for (let i = 0; i < n; i++) MOTE.push(cx, cz, hx, hz, yaw, Math.random());
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aOut', new T.Float32BufferAttribute(OUT, 2));
    g.setAttribute('aLoc', new T.Float32BufferAttribute(LOC, 4)); g.setAttribute('aUp', new T.Float32BufferAttribute(UP, 1)); g.setIndex(IDX);
    g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    const on = { value: 1 };
    const uni = { ...this.umbral, ...this._fogU(), uOn: on, uH: { value: h } };
    const slabMat = new T.ShaderMaterial({ uniforms: uni, fog: true,
      vertexShader: /* glsl */`
        uniform float uSwell; uniform float uOn; uniform float uH;
        attribute vec2 aOut; attribute vec4 aLoc; attribute float aUp;
        varying vec2 vLoc; varying vec2 vHalf; varying float vUp; varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){
          vec3 transformed = position; transformed.xz += aOut * uSwell; transformed.y -= (1.0 - uOn) * aUp * uH;
          vLoc = aLoc.xy + sign(aLoc.xy) * uSwell; vHalf = aLoc.zw + uSwell; vUp = aUp;
          vec4 wp = modelMatrix * vec4(transformed, 1.0); vW = wp.xyz;
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn;
        varying vec2 vLoc; varying vec2 vHalf; varying float vUp; varying vec3 vW;
        ${GLSL_UMBRAL}
        #include <fog_pars_fragment>
        void main(){
          float edge = min(vHalf.x - abs(vLoc.x), vHalf.y - abs(vLoc.y));
          vec3 c = umbralSurface(vW.xz, edge);
          c = mix(c * 0.8, c + uRimCol * 0.25, smoothstep(0.75, 1.0, vUp) * (1.0 - step(0.999, vUp)));   // top lip on the sides
          gl_FragColor = vec4(c, uOn);
          #include <fog_fragment>
        }`,
      transparent: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const grp = new T.Group(); grp.name = 'UmbralBand';
    const slab = new T.Mesh(g, slabMat); slab.name = 'UmbralBand_Slab'; slab.receiveShadow = false; slab.castShadow = false; grp.add(slab);
    if (vh > 0 && VP.length) {
      const vg = new T.BufferGeometry();
      vg.setAttribute('position', new T.Float32BufferAttribute(VP, 3)); vg.setAttribute('aOut', new T.Float32BufferAttribute(VOUT, 2));
      vg.setAttribute('aUp', new T.Float32BufferAttribute(VUP, 1)); vg.setIndex(VIDX); vg.computeBoundingSphere(); vg.boundingSphere.radius += 6;
      const veilMat = new T.ShaderMaterial({ uniforms: uni, fog: true, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: /* glsl */`
          uniform float uSwell; uniform float uOn; uniform float uTime; attribute vec2 aOut; attribute float aUp; varying float vUp; varying vec3 vW;
          #include <fog_pars_vertex>
          void main(){ vec3 transformed = position; transformed.xz += aOut * uSwell;
            transformed.y -= aUp * (1.0 - uOn) * 1.4;
            vUp = aUp; vec4 wp = modelMatrix * vec4(transformed, 1.0); vW = wp.xyz;
            vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          uniform float uOn; varying float vUp; varying vec3 vW;
          ${GLSL_UMBRAL}
          #include <fog_pars_fragment>
          void main(){
            float n = v7n(vec2(vW.x + vW.z, vW.y * 2.0 - uTime * 0.6) * 1.3);
            float a = pow(1.0 - vUp, 2.0) * (0.75 + 0.25 * n) * uOn;
            vec3 c = uInkCol * 0.9;
            gl_FragColor = vec4(c, a);
            #include <fog_fragment>
          }` });
      const veil = new T.Mesh(vg, veilMat); veil.name = 'UmbralBand_Veil'; veil.renderOrder = 2; grp.add(veil);
    }
    if (MOTE.length) {
      const mg = new T.BufferGeometry(), n = MOTE.length / 6;
      mg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
      mg.setAttribute('aRect', new T.Float32BufferAttribute(MOTE.filter((_, i) => i % 6 < 4), 4));
      mg.setAttribute('aYS', new T.Float32BufferAttribute(MOTE.filter((_, i) => i % 6 >= 4), 2));
      mg.boundingSphere = g.boundingSphere.clone();
      const mm = new T.ShaderMaterial({ uniforms: { ...uni, uY: { value: y0 + h }, uPx: { value: this.low ? 26 : 34 } }, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: /* glsl */`
          uniform float uTime; uniform float uSwell; uniform float uY; uniform float uPx; uniform float uOn; uniform float uPulse;
          attribute vec4 aRect; attribute vec2 aYS; varying float vA;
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
            vec3 wpos = vec3(aRect.x + lp.x * c + lp.y * sn, uY + 0.05 + t * 0.9, aRect.y - lp.x * sn + lp.y * c);
            vec4 mv = viewMatrix * modelMatrix * vec4(wpos, 1.0); gl_Position = projectionMatrix * mv;
            gl_PointSize = uPx * (0.5 + hh(s)) / max(1.0, -mv.z) * 6.0;
            vA = sin(t * 3.14159) * uOn;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uRimCol; varying float vA;
          void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); if (d > 0.25) discard;
            gl_FragColor = vec4(uRimCol * 0.9 * vA * (1.0 - d * 4.0), 1.0); }` });
      const motes = new T.Points(mg, mm); motes.name = 'UmbralBand_Motes'; motes.renderOrder = 3; grp.add(motes);
    }
    return { object: grp, setOn: k => { on.value = sat(k); grp.visible = on.value > 0.001; } };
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
            vec3 c = umbralSurface(vW.xz + vW.y * 0.3, 9.0) + uRimCol * fr * (0.85 + 0.6 * uPulse);
            gl_FragColor = vec4(c, 1.0);
            #include <fog_fragment>
          }` });
    };
    root.traverse(m => { if (!m.isMesh) return;
      const one = mm => { if (!cache.has(mm)) cache.set(mm, make(mm)); return cache.get(mm); };
      m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
    return root;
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
    const mat = this._flatMat(`float d = length(vL); float edge = uR - d; if (edge < 0.0) discard; outc = vec4(umbralSurface(vW.xz, edge), 1.0);`, { uR: { value: r } }, 'uniform float uR;');
    const m = this._flat(new this.T.CircleGeometry(r + 0.01, 40), mat, o.y ?? 0.03); m.name = 'UmbralDisc';
    return { object: m, setR: v => { mat.uniforms.uR.value = v; m.scale.setScalar(v / r); }, setOn: k => { mat.uniforms.uOn.value = sat(k); } };
  }

  // =============================================================== A3 L4 orrery: rib sectors on the floor + lead darkening
  // sectorDecal({ r0, r1, arms=2, width=80 (deg), lead=33 (deg ahead = 2.75 s at 1 turn / 30 s), dir=1 })
  // set(angle): rib centre angle in radians (same as the rotor mover's yaw). 1 draw call.
  sectorDecal(o = {}) {
    const r0 = o.r0 ?? 0, r1 = o.r1 ?? 22.4;
    const mat = this._flatMat(/* glsl */`
      float r = length(vL); if (r < uR.x || r > uR.y) discard;
      float a = atan(vL.y, vL.x);                       // plane local: x = world x, y = -world z (rotation.x = -PI/2)
      float best = 1e3, lead = 0.0;
      for (int k = 0; k < 4; k++) { if (float(k) >= uArms) break;
        float c = uAng + float(k) * 6.2831853 / uArms;
        float da = mod(a - c + 3.14159265, 6.2831853) - 3.14159265;          // signed angle from rib centre
        float inside = uHalf - abs(da);                                      // >0 inside the rib sector
        best = min(best, -inside * r);                                       // metres to the sector edge (neg inside)
        float ahead = da * uDir - uHalf;                                     // radians past the leading edge
        if (ahead > 0.0 && ahead < uLead) lead = max(lead, 1.0 - ahead / uLead);
      }
      float edge = min(-best, min(r - uR.x, uR.y - r));
      if (best < 0.0) outc = vec4(umbralSurface(vW.xz, edge), 1.0);
      else { float l = lead; float ln = smoothstep(0.93, 1.0, lead); outc = vec4(mix(uInkCol * 1.6 + uRimCol * 0.25 * l, uRimCol * 1.3, ln), max(0.5 * l * l, 0.85 * ln)); }`,
      { uR: { value: [r0, r1] }, uAng: { value: 0 }, uArms: { value: o.arms ?? 2 }, uHalf: { value: (o.width ?? 80) * Math.PI / 360 },
        uLead: { value: (o.lead ?? 33) * Math.PI / 180 }, uDir: { value: o.dir ?? 1 } },
      'uniform vec2 uR; uniform float uAng; uniform float uArms; uniform float uHalf; uniform float uLead; uniform float uDir;');
    const m = this._flat(new this.T.CircleGeometry(r1 + 0.05, 72), mat, o.y ?? 0.03); m.name = 'Orrery_Sectors';
    // three's rotation.y = yaw turns +x toward -z; plane-local angle a = atan(-z, x) = yaw for the same direction.
    return { object: m, set: yaw => { mat.uniforms.uAng.value = yaw; }, uniforms: mat.uniforms };
  }

  // =============================================================== A3 L8 gaze: wall wedge from an off-map pivot, pillar lee, glare line
  // gaze({ rect:[x0,z0,x1,z1] floor area, pivot:[x,z], half=deg, lead=deg ahead (speed * 2.75 s), pillars:[[x,z,r],...] (<= 8) })
  // set(angle, dir): wedge centre angle (radians, atan2(-dz, dx) from the pivot) and sweep direction (+1 / -1). 1 draw call.
  gaze(o) {
    const T = this.T, [x0, z0, x1, z1] = o.rect, pil = (o.pillars ?? []).slice(0, 8);
    const pv = []; for (let i = 0; i < 8; i++) { const p = pil[i] ?? [0, 0, 0]; pv.push(new T.Vector3(p[0], -p[1], p[2])); }
    const mat = this._flatMat(/* glsl */`
      vec2 p = vec2(vW.x, -vW.z) - uPivot; float r = length(p); float a = atan(p.y, p.x);
      float da = mod(a - uAng + 3.14159265, 6.2831853) - 3.14159265;
      float lee = 0.0;
      for (int k = 0; k < 8; k++) { vec3 q = uPil[k]; if (q.z <= 0.0) continue;
        vec2 c = q.xy - uPivot; float dc = length(c); if (r < dc) continue;
        float ac = atan(c.y, c.x); float half_ = asin(min(1.0, q.z / dc));
        float d2 = abs(mod(a - ac + 3.14159265, 6.2831853) - 3.14159265);
        if (d2 < half_) lee = 1.0; }
      float inside = uHalf - abs(da);
      if (inside > 0.0 && lee < 0.5) { outc = vec4(umbralSurface(vW.xz, inside * r), 1.0); }
      else {
        float ahead = da * uDir - uHalf;                                     // the glare line slides ahead of the wedge
        float g = (ahead > 0.0) ? exp(-pow((ahead - uLead) * r / 0.8, 2.0)) : 0.0;
        float fan = (ahead > 0.0 && ahead < uLead) ? (1.0 - ahead / uLead) * 0.3 : 0.0;
        g *= (1.0 - lee * 0.85); fan *= (1.0 - lee);
        float core = smoothstep(0.55, 0.95, g);
        outc = vec4(mix(uGlare * 1.5, vec3(0.96, 0.93, 1.0), core) * g + uInkCol * fan, max(g * 0.95, fan * 1.6));
      }`,
      { uPivot: { value: new T.Vector2(o.pivot[0], -o.pivot[1]) }, uAng: { value: 0 }, uDir: { value: 1 }, uHalf: { value: (o.half ?? 10) * Math.PI / 180 },
        uLead: { value: (o.lead ?? 28) * Math.PI / 180 }, uPil: { value: pv }, uGlare: { value: new T.Color(0xb46cff) } },
      'uniform vec2 uPivot; uniform float uAng; uniform float uDir; uniform float uHalf; uniform float uLead; uniform vec3 uPil[8]; uniform vec3 uGlare;');
    const m = this._flat(new T.PlaneGeometry(x1 - x0, z1 - z0), mat, o.y ?? 0.03); m.position.x = (x0 + x1) / 2; m.position.z = (z0 + z1) / 2; m.name = 'Gaze';
    return { object: m, set: (ang, dir = 1) => { mat.uniforms.uAng.value = ang; mat.uniforms.uDir.value = dir; }, uniforms: mat.uniforms };
  }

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
    const band = this.umbralBand([[-dep / 2, 0, dep, w, 0]], { y: o.y ?? 0, h: 0.22, veil: 0, motes: true });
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
  //   dir: its own direction (default: opposite the good sun, kept at least 6 deg up). eclipse: 0 = home, 1 = centred on the sun.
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
    const update = (camera, sunDir, s = {}) => {
      const mode = s.mode ?? 'full'; grp.visible = mode !== 'hidden'; if (!grp.visible) return;
      S.copy(sunDir).normalize();
      if (s.dir) H.copy(s.dir).normalize(); else { H.set(-S.x, Math.max(0.1, S.y * 0.5), -S.z).normalize(); }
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
      halo.material.opacity = smudge ? 0.3 : 0.35;
      cor.visible = !smudge;
      cor.material.color.setScalar(0.9 + 1.6 * smooth(0.6, 1, e));   // corona flares as it covers the sun (bloom picks it up)
      cor.rotation.z += 0.0008;
    };
    return { object: grp, update };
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
  // evilTint({ cells=24, cell=2 }) -> { patch(material), update(cx, cz, evilAt(x, z) -> 0..1, rows?), uniforms }
  //   patch() every ground/terrain material once (chains any existing onBeforeCompile). Call update() at 4-5 Hz around Foto;
  //   pass rows (e.g. 6) to refresh only part of the grid per call and spread the cost. 1 RGBA texture, no extra draw calls.
  evilTint(o = {}) {
    const T = this.T, N = o.cells ?? 24, cell = o.cell ?? 2, data = new Uint8Array(N * N * 4);
    const tex = new T.DataTexture(data, N, N, T.RGBAFormat); tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
    const uni = { uEvilTex: { value: tex }, uEvilRect: { value: new T.Vector4(0, 0, N * cell, 0) } };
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
          sh.fragmentShader = 'uniform sampler2D uEvilTex; uniform vec4 uEvilRect; varying vec3 vV7w;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            { vec2 v7uv = (vV7w.xz - uEvilRect.xy) / uEvilRect.z;
              float v7e = texture2D(uEvilTex, v7uv).r * step(0.0, v7uv.x) * step(v7uv.x, 1.0) * step(0.0, v7uv.y) * step(v7uv.y, 1.0) * uEvilRect.w;
              float v7l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.26, 0.55) * (0.45 + 0.7 * v7l), v7e * 0.6); }`);
        };
        mat.customProgramCacheKey = () => prevKey() + '|v7evil';
        mat.needsUpdate = true; return mat;
      },
      update: (cx, cz, evilAt, rows = N) => {
        if (row === 0) { ox = Math.round(cx / cell) * cell - N * cell / 2; oz = Math.round(cz / cell) * cell - N * cell / 2; }
        for (let k = 0; k < rows && row < N; k++, row++) for (let i = 0; i < N; i++) {
          const e = sat(evilAt(ox + (i + 0.5) * cell, oz + (row + 0.5) * cell)); const j = (row * N + i) * 4; data[j] = data[j + 1] = data[j + 2] = e * 255; data[j + 3] = 255; }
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
