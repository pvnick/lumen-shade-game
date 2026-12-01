// Lumen asset loader: loads the meshopt-compressed packs once, hands out templates by node name,
// and builds InstancedMesh batches (one per template primitive) for things placed many times.
//
//   import { AssetLib } from './assets.js';
//   const lib = new AssetLib(THREE, GLTFLoader, MeshoptDecoder, { base: 'assets/packs/' });
//   await lib.load(['lumen-trees', 'lumen-foliage', 'lumen-mystic']);        // only the packs the level needs
//   const lamp = lib.clone('Lamp_Post');  root.add(lamp);                     // unique props (keeps child nodes e.g. Lamp_Post_Glow)
//   const trees = lib.instanced('Tree_Elder_A', transforms, { lod1: 'Tree_Elder_A_LOD1', lodDist: 70 });  root.add(trees);
//
// transforms: [{ x, y, z, yaw, s }] (or sx/sy/sz). Units are metres, Y up, same as the game.
export class AssetLib {
  constructor(THREE, GLTFLoader, MeshoptDecoder, o = {}) {
    this.T = THREE; this.base = o.base ?? 'assets/packs/'; this.nodes = new Map();
    this.loader = new GLTFLoader(); this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.tweak = o.tweak ?? (m => m);   // hook to patch materials (wind, moss, shade tint) once per material
    this.seen = new WeakSet();
  }
  async load(packs) {
    await Promise.all(packs.map(async p => {
      const g = await this.loader.loadAsync(`${this.base}${p}.glb`);
      for (const n of g.scene.children) {
        n.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mm of mats) if (!this.seen.has(mm)) { this.seen.add(mm); this._fix(mm); this.tweak(mm, n.name); } } });
        this.nodes.set(n.name, n);
      }
    }));
    return this;
  }
  _fix(m) {
    const T = this.T;
    if (m.alphaTest > 0) { m.side = T.DoubleSide; m.alphaToCoverage = false; }   // foliage cards
    if (m.map) m.map.anisotropy = 4;
  }
  has(name) { return this.nodes.has(name); }
  // Returns a Group you can freely position/rotate/scale; the asset keeps its authored offset inside it
  // (e.g. Prism_Head sits at y=1.45 above its base, Anchor_Crystal at y=1.4). Moving parts are found with getObjectByName:
  //   lib.clone('Lever_Base').getObjectByName('Lever_Arm').rotation.x = 0.6;
  clone(name) { const n = this.nodes.get(name); if (!n) throw new Error('asset ' + name); const g = new this.T.Group(); g.name = name; g.add(n.clone(true)); return g; }
  // leaf/alpha-tested meshes need a depth material so shadows get the leaf silhouette (used by the game's shade raycasts too)
  _depthFor(mat) {
    if (!mat.alphaTest || !mat.map) return null;
    return mat.userData.depth ??= new this.T.MeshDepthMaterial({ depthPacking: this.T.RGBADepthPacking, map: mat.map, alphaTest: mat.alphaTest });
  }
  _parts(nodeName) {
    if (!this._partCache) this._partCache = new Map();
    if (this._partCache.has(nodeName)) return this._partCache.get(nodeName);
    const T = this.T, src = this.nodes.get(nodeName);
    if (!src) throw new Error('asset ' + nodeName);
    src.parent ? src.parent.updateMatrixWorld(true) : src.updateMatrixWorld(true);
    const byMat = new Map(), parts = [], ID = new T.Matrix4();
    src.traverse(m => {
      if (!m.isMesh) return;
      if (Array.isArray(m.material)) { parts.push({ geo: m.geometry, mat: m.material, local: m.matrixWorld.clone() }); return; }
      let arr = byMat.get(m.material); if (!arr) byMat.set(m.material, arr = []);
      arr.push(m);
    });
    for (const [mat, list] of byMat) {
      if (list.length === 1) {
        parts.push({ geo: list[0].geometry, mat, local: list[0].matrixWorld.clone() });
        continue;
      }
      // Merge sibling meshes sharing the exact same material in node space (e.g. cottages: ~60 sub-meshes -> ~8 draw calls)
      let nv = 0, ni = 0, hasUv = true, hasNor = true, hasCol = true;
      for (const m of list) {
        const g = m.geometry, pA = g.attributes.position; if (!pA) continue;
        nv += pA.count; ni += g.index ? g.index.count : pA.count;
        if (!g.attributes.uv) hasUv = false;
        if (!g.attributes.normal) hasNor = false;
        if (!g.attributes.color) hasCol = false;
      }
      const posA = new Float32Array(nv * 3);
      const norA = hasNor ? new Float32Array(nv * 3) : null;
      const uvA = hasUv ? new Float32Array(nv * 2) : null;
      const colA = hasCol ? new Float32Array(nv * 3) : null;
      const idxA = new Uint32Array(ni);
      const v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
      let vo = 0, io = 0;
      for (const m of list) {
        const g = m.geometry, pA = g.attributes.position; if (!pA) continue;
        const nA = hasNor ? g.attributes.normal : null, uA = hasUv ? g.attributes.uv : null, cA = hasCol ? g.attributes.color : null;
        const matW = m.matrixWorld, flip = matW.determinant() < 0;
        if (hasNor) nm.getNormalMatrix(matW);
        for (let i = 0; i < pA.count; i++) {
          v.fromBufferAttribute(pA, i).applyMatrix4(matW);
          posA[(vo + i) * 3] = v.x; posA[(vo + i) * 3 + 1] = v.y; posA[(vo + i) * 3 + 2] = v.z;
          if (hasNor) { n.fromBufferAttribute(nA, i).applyMatrix3(nm).normalize(); norA[(vo + i) * 3] = n.x; norA[(vo + i) * 3 + 1] = n.y; norA[(vo + i) * 3 + 2] = n.z; }
          if (hasUv) { uvA[(vo + i) * 2] = uA.getX(i); uvA[(vo + i) * 2 + 1] = uA.getY(i); }
          if (hasCol) { colA[(vo + i) * 3] = cA.getX(i); colA[(vo + i) * 3 + 1] = cA.getY(i); colA[(vo + i) * 3 + 2] = cA.getZ(i); }
        }
        if (g.index) {
          const a = g.index;
          for (let i = 0; i < a.count; i += 3) {
            const i0 = a.getX(i) + vo, i1 = a.getX(i + 1) + vo, i2 = a.getX(i + 2) + vo;
            idxA[io++] = i0; idxA[io++] = flip ? i2 : i1; idxA[io++] = flip ? i1 : i2;
          }
        } else {
          for (let i = 0; i < pA.count; i += 3) {
            idxA[io++] = vo + i; idxA[io++] = vo + (flip ? i + 2 : i + 1); idxA[io++] = vo + (flip ? i + 1 : i + 2);
          }
        }
        vo += pA.count;
      }
      const merged = new T.BufferGeometry();
      merged.setAttribute('position', new T.BufferAttribute(posA, 3));
      if (hasNor) merged.setAttribute('normal', new T.BufferAttribute(norA, 3));
      if (hasUv) merged.setAttribute('uv', new T.BufferAttribute(uvA, 2));
      if (hasCol) merged.setAttribute('color', new T.BufferAttribute(colA, 3));
      merged.setIndex(new T.BufferAttribute(idxA, 1));
      if (!hasNor) merged.computeVertexNormals();
      merged.computeBoundingSphere();
      parts.push({ geo: merged, mat, local: ID });
    }
    this._partCache.set(nodeName, parts);
    return parts;
  }
  instanced(name, list, o = {}) {
    const T = this.T, grp = new T.Group(); grp.name = name + '_inst';
    const build = (nodeName, items) => {
      const parts = this._parts(nodeName);
      const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
      const out = [];
      for (const part of parts) {
        const im = new T.InstancedMesh(part.geo, part.mat, items.length);
        items.forEach((t, i) => { P.set(t.x, t.y ?? 0, t.z); Q.setFromAxisAngle(Y, t.yaw ?? 0); S.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
          M.compose(P, Q, S).multiply(part.local); im.setMatrixAt(i, M); if (t.color !== undefined) im.setColorAt(i, new T.Color(t.color)); });
        im.castShadow = o.cast ?? true; im.receiveShadow = true; im.frustumCulled = false; // instances span the level; cull per batch instead
        const d = this._depthFor(part.mat); if (d) im.customDepthMaterial = d;
        im.computeBoundingSphere(); im.frustumCulled = true;
        out.push(im);
      }
      return out;
    };
    if (!o.lod1) { build(name, list).forEach(m => grp.add(m)); return grp; }
    // simple distance LOD: two instanced sets; call grp.userData.updateLOD(camera) every ~0.5 s (re-buckets instances)
    const near = build(name, list), far = build(o.lod1, list), d2 = (o.lodDist ?? 70) ** 2;
    near.forEach(m => grp.add(m)); far.forEach(m => grp.add(m));
    const base = list.map(t => ({ ...t }));
    grp.userData.updateLOD = (cam) => {
      const nl = [], fl = []; for (const t of base) ((t.x - cam.position.x) ** 2 + (t.z - cam.position.z) ** 2 < d2 ? nl : fl).push(t);
      const fill = (ims, arr, srcName) => { const parts = this._parts(srcName), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
        ims.forEach((im, k) => { const local = parts[k].local;
          arr.forEach((t, i) => { P.set(t.x, t.y ?? 0, t.z); Q.setFromAxisAngle(Y, t.yaw ?? 0); S.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1); M.compose(P, Q, S).multiply(local); im.setMatrixAt(i, M); });
          im.count = arr.length; im.instanceMatrix.needsUpdate = true; }); };
      fill(near, nl, name); fill(far, fl, o.lod1);
    };
    return grp;
  }
}
