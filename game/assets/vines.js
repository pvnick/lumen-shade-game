// Vine texture redo is pending a Neon image-quota reset (~3 AM ET).
// When new textures land, change only this map (or pass VineKit { files }). Do not retouch build().
export const VINE_TEXTURES = {
  bark: 'vine_bark.webp',
  barkN: 'vine_bark_n.webp',
  leaves: 'vine_leaves.webp',
  flowers: 'vine_flowers.webp',
  moss: 'vine_moss.webp',
  mossN: 'vine_moss_n.webp',
};

// Lumen vines: tube-along-curve stems + alpha leaf/flower cards, one draw call per material per vine set.
// Textures (vine-tex/web): vine_bark.webp (+_n), vine_leaves.webp (2x2 atlas, alpha), vine_flowers.webp (2x2 atlas, alpha),
// vine_moss.webp (+_n, tileable overlay for walls/trunks).
//
// Usage:
//   import { VineKit } from './vines.js';
//   const vines = new VineKit(THREE, { base: 'assets/vines/' });
//   const g = vines.build([
//     vines.spiral(new THREE.Vector3(x, 0, z), 1.6, 7.6, 3.2),          // wraps a trunk (radius, height, turns)
//     vines.drape(a, b, 1.2),                                            // sags between two points (rope bridge rails)
//     vines.hang(new THREE.Vector3(x, 9, z), 4),                          // dangles from a ledge
//   ], { radius: 0.07, leafEvery: 0.35, leafSize: 0.42, flowers: 0.12, seed: 7 });
//   scene.add(g);   // g.userData.update(t) for wind (or call vines.tick(t) once per frame for all built sets)
//
// Notes: leaves use alphaTest (works with shadow maps; a customDepthMaterial is set so shadows get leaf silhouettes).
// Merge all vines of a level into one build() call to keep draw calls to 2-3.

export class VineKit {
  constructor(THREE, o = {}) {
    this.T = THREE; this.base = o.base ?? 'assets/vines/'; this.anisotropy = o.anisotropy ?? 4;
    const L = new THREE.TextureLoader(), tex = (f, srgb = true, rep = false) => {
      const t = L.load(this.base + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.anisotropy;
      if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    };
    const F = o.files || VINE_TEXTURES;
    this.tex = { bark: tex(F.bark, true, true), barkN: tex(F.barkN, false, true),
      leaves: tex(F.leaves), flowers: tex(F.flowers),
      moss: tex(F.moss, true, true), mossN: tex(F.mossN, false, true) };
    this.uni = { uTime: { value: 0 }, uWind: { value: o.wind ?? 1 } };
    this.mat = {
      stem: new THREE.MeshStandardMaterial({ map: this.tex.bark, normalMap: this.tex.barkN, roughness: 0.9, color: 0xffffff }),
      leaf: this._windy(new THREE.MeshStandardMaterial({ map: this.tex.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75,
        emissive: 0x2a6650, emissiveIntensity: 0.12 })),          // faint teal glow in the veins/edges reads as "mystical" in shade
      flower: this._windy(new THREE.MeshStandardMaterial({ map: this.tex.flowers, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6,
        emissiveMap: this.tex.flowers, emissive: 0xffffff, emissiveIntensity: 0.55 })), // flowers glow softly (bloom pass picks them up)
    };
    this.depth = { leaf: this._windy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex.leaves, alphaTest: 0.45 })),
      flower: this._windy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex.flowers, alphaTest: 0.4 })) };
  }
  // per-vertex attribute "sway" (0 at the stem, 1 at leaf tip) drives a cheap wind flutter in the vertex shader
  _windy(m) {
    const uni = this.uni;
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uni.uTime; s.uniforms.uWind = uni.uWind;
      s.vertexShader = 'attribute float sway;\nuniform float uTime, uWind;\n' + s.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        { vec4 wp = modelMatrix * vec4(position, 1.0); float ph = wp.x * 0.7 + wp.z * 0.5 + wp.y * 0.3;
          transformed += vec3(sin(uTime * 2.1 + ph), sin(uTime * 2.7 + ph * 1.3) * 0.5, cos(uTime * 1.7 + ph)) * 0.06 * sway * uWind; }`);
    };
    m.customProgramCacheKey = () => 'lumen-vine-wind';
    return m;
  }
  tick(t) { this.uni.uTime.value = t; }

  // ---- curve helpers (return arrays of Vector3) ----
  spiral(c, r, h, turns, y0 = 0.2, jitter = 0.08) {
    const V = this.T.Vector3, n = Math.max(12, Math.round(turns * 24)), p = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2, rr = r * (1 - t * 0.12) + Math.sin(i * 1.7) * jitter;
      p.push(new V(c.x + Math.cos(a) * rr, c.y + y0 + t * h, c.z + Math.sin(a) * rr)); }
    return p;
  }
  drape(a, b, sag = 1, n = 16) {
    const p = []; for (let i = 0; i <= n; i++) { const t = i / n, v = a.clone().lerp(b, t); v.y -= Math.sin(t * Math.PI) * sag; p.push(v); }
    return p;
  }
  hang(top, len, curl = 0.35, n = 10) {
    const V = this.T.Vector3, p = [], ph = Math.random() * 6.28;
    for (let i = 0; i <= n; i++) { const t = i / n; p.push(new V(top.x + Math.sin(ph + t * 3) * curl * t, top.y - t * len, top.z + Math.cos(ph + t * 2) * curl * t)); }
    return p;
  }

  // ---- build: merged stems + merged leaf cards + merged flower cards ----
  build(curves, o = {}) {
    const T = this.T, rnd = mulberry(o.seed ?? 1), radius = o.radius ?? 0.07, every = o.leafEvery ?? 0.35, size = o.leafSize ?? 0.42,
      fl = o.flowers ?? 0.1, radial = o.radial ?? 5, outward = o.outward ?? null; // outward(point) -> Vector3 normal for wall-hugging vines
    const stems = [], L = { pos: [], uv: [], sway: [], idx: [] }, F = { pos: [], uv: [], sway: [], idx: [] };
    const tmp = new T.Vector3(), up = new T.Vector3(0, 1, 0), side = new T.Vector3(), nrm = new T.Vector3(), q = new T.Quaternion();
    for (const pts of curves) {
      const curve = new T.CatmullRomCurve3(pts), len = curve.getLength(), seg = Math.max(8, Math.round(len * 6));
      const g = new T.TubeGeometry(curve, seg, radius, radial, false);
      // taper towards the tip + scale UVs so bark texel density is constant
      const pa = g.attributes.position, uv = g.attributes.uv, frames = curve.computeFrenetFrames(seg, false);
      for (let i = 0; i < pa.count; i++) {
        const ring = Math.floor(i / (radial + 1)), t = ring / seg, c = curve.getPointAt(t), k = 1 - t * 0.6;
        tmp.fromBufferAttribute(pa, i).sub(c).multiplyScalar(k).add(c); pa.setXYZ(i, tmp.x, tmp.y, tmp.z);
        uv.setXY(i, uv.getY(i) * 1.0, uv.getX(i) * len / (radius * 2 * Math.PI * 4));
      }
      g.computeVertexNormals(); stems.push(g);
      const n = Math.floor(len / every);
      for (let i = 0; i < n; i++) {
        const t = (i + rnd()) / n, p = curve.getPointAt(Math.min(t, 1)), tan = curve.getTangentAt(Math.min(t, 1));
        const isF = rnd() < fl, S = isF ? size * 0.55 : size * (0.7 + rnd() * 0.6) * (1 - t * 0.35);
        if (outward) nrm.copy(outward(p)); else nrm.set(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5).normalize();
        side.crossVectors(tan, nrm).normalize(); if (side.lengthSq() < 0.01) side.set(1, 0, 0);
        const ang = (rnd() - 0.5) * 1.6; q.setFromAxisAngle(tan, ang);
        const dirOut = nrm.clone().applyQuaternion(q).normalize();      // leaf grows outward from the stem
        const along = dirOut.clone().multiplyScalar(0.6).add(tan.clone().multiplyScalar(0.4 * (rnd() < 0.5 ? -1 : 1))).normalize();
        const wide = side.clone().applyQuaternion(q);
        const base = p.clone().addScaledVector(dirOut, radius);
        const cell = Math.floor(rnd() * 4), u0 = (cell % 2) * 0.5, v0 = cell < 2 ? 0.5 : 0; // 2x2 atlas, stems at the cell bottom
        const B = isF ? F : L, o0 = B.pos.length / 3, hw = S * 0.5;
        const corners = [[-hw, 0], [hw, 0], [hw, S], [-hw, S]], uvs = [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]];
        for (let k = 0; k < 4; k++) { const [x, y] = corners[k]; const v = base.clone().addScaledVector(wide, x).addScaledVector(along, y);
          B.pos.push(v.x, v.y, v.z); B.uv.push(...uvs[k]); B.sway.push(y / S); }
        B.idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
      }
    }
    const grp = new T.Group(); grp.name = 'vines';
    const stemM = new T.Mesh(mergeSimple(T, stems), this.mat.stem); stemM.castShadow = true; stemM.receiveShadow = true; grp.add(stemM);
    for (const [B, m, d] of [[L, this.mat.leaf, this.depth.leaf], [F, this.mat.flower, this.depth.flower]]) {
      if (!B.idx.length) continue;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(B.uv, 2)); g.setAttribute('sway', new T.Float32BufferAttribute(B.sway, 1));
      g.setIndex(B.idx); g.computeVertexNormals();
      const mm = new T.Mesh(g, m); mm.customDepthMaterial = d; mm.castShadow = true; mm.receiveShadow = true; grp.add(mm);
    }
    return grp;
  }

  // a moss/ivy overlay material for walls, trunks and temple stone: blend vine_moss over the base map by world-up facing + noise
  mossify(material, amount = 0.5) {
    const moss = this.tex.moss, prev = material.onBeforeCompile;
    material.onBeforeCompile = (s, r) => {
      prev && prev(s, r);
      s.uniforms.uMoss = { value: moss }; s.uniforms.uMossAmt = { value: amount };
      s.vertexShader = 'varying vec3 vWPos; varying vec3 vWN;\n' + s.vertexShader.replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      s.fragmentShader = `uniform sampler2D uMoss; uniform float uMossAmt; varying vec3 vWPos; varying vec3 vWN;
        float lhash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float lnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(lhash(i), lhash(i + vec3(1,0,0)), f.x), mix(lhash(i + vec3(0,1,0)), lhash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(lhash(i + vec3(0,0,1)), lhash(i + vec3(1,0,1)), f.x), mix(lhash(i + vec3(0,1,1)), lhash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        ` + s.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>
        { vec3 an = abs(vWN); vec2 uvm = an.y > 0.6 ? vWPos.xz : (an.x > an.z ? vWPos.zy : vWPos.xy);
          vec3 mc = texture2D(uMoss, uvm * 0.35).rgb;
          float n = lnoise(vWPos * 0.45) * 0.65 + lnoise(vWPos * 1.7) * 0.35;
          // moss gathers on top faces and creeps down from the top edge of walls
          float w = smoothstep(0.5, 0.62, n + vWN.y * 0.3 + (uMossAmt - 0.5) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, mc, w); }`);
    };
    material.customProgramCacheKey = () => 'lumen-moss-' + amount;
    material.needsUpdate = true; return material;
  }
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mergeSimple(T, geos) {
  let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of geos) { P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3); U.set(g.attributes.uv.array, ov * 2);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + ov; ov += g.attributes.position.count; oi += ix.length; g.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3));
  g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
}
