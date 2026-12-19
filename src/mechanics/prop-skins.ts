// Visual prop skins (Style A ships by default; ?props= is a preview-only dev switch) for the Level 1 Optical-Trial kit: `?props=a|b|c`.
// (`?variant=` is already the solver-verified level-layout switch in core/preview.ts; the two compose.)
// VISUAL ONLY: the primitive meshes built by createPuzzleSystem() are hidden (not disposed, so names, tests and
// census probes still find them) and dropped from the shadow casters; .glb parts from game/assets/props/<v>/ are
// parented under the same runtime nodes. Colliders (w.cyls / w.boxes), occluders, beam origin and aim logic,
// interaction ids, switch indices and level data are untouched. In release builds __LUMEN_PREVIEW__ is `false`,
// so all of this folds away and live always renders the primitives. Any load failure leaves the primitives visible.
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Vector3, Matrix } from '@babylonjs/core/Maths/math';
import { Ray } from '@babylonjs/core/Culling/ray';
import { ensureOfflineMeshopt } from '../engine/assets.js';
import type { EngineKit } from '../types/index.js';

export type PropsVariant = 'a' | 'b' | 'c';

/** Style A (Dawn Reliquary) is the shipped default on every build, live included (Paul's pick, v8.0.15).
 *  Preview-only dev switch: ?props=a|b|c picks a style, ?props=none shows the old primitives. */
export const DEFAULT_PROPS: PropsVariant = 'a';
export function propsVariant(): PropsVariant | null {
  if (__LUMEN_PREVIEW__ && typeof location !== 'undefined') {
    const v = (new URLSearchParams(location.search).get('props') || '').toLowerCase();
    if (v === 'none') return null;
    if (v === 'a' || v === 'b' || v === 'c') return v;
  }
  return DEFAULT_PROPS;
}

/** Design dimensions the Blender parts are built to (art_src/props/props_lib.py). */
export const PROP_DESIGN = { pillarH: 4.09, lintelW: 6.34 } as const;
/** glb materials are swapped for the game's own kit materials (K.M), so the props share the trial kit's lighting
 *  pipeline (raw glTF PBR materials rendered blown-out white / teal under the L1 sun + grade). glTF base colours are
 *  linear and are converted back to the authored sRGB palette hex; this scale is a global value trim. */
export const PROP_ALBEDO_SCALE = 1.0;
/** Per-style look under the L1 dusk grade (phase 3): albedo lift, warm multiply and a small self-lit emissive share,
 *  so pale palettes read like their paint-overs instead of cool grey. No new lights. */
/** The gate arches face south with the sun behind them for most of the day, so their visible faces sit in their own
 *  shade; they get a stronger self-lit share so the arch reads at gameplay distance (material only, no lights). */
export const ARCH_GLOW_MUL = 2.0;
export const PROP_TUNE: Record<PropsVariant, { lift: number; warm: [number, number, number]; glow: number }> = {
  a: { lift: 1.12, warm: [1.0, 0.95, 0.84], glow: 0.22 },
  b: { lift: 1.08, warm: [1.0, 0.96, 0.9], glow: 0.16 },
  c: { lift: 1.05, warm: [0.98, 1.0, 1.0], glow: 0.18 },
};

let applied = '';
export const propSkinStatus = { variant: '', loaded: [] as string[], failed: [] as string[], skinned: 0, merged: 0 };

/** Call once after createPuzzleSystem() built every trial under `root` (the PuzzleSystem node). */
export function applyPropSkins(K: EngineKit, root: TransformNode): void {
  const v = propsVariant();
  if (!v || applied === root.uniqueId + v) return;
  applied = root.uniqueId + v;
  propSkinStatus.variant = v;
  void skinAll(K, root, v).catch((e) => console.warn('Lumen preview: ?props skin failed, keeping primitives', e));
}

async function skinAll(K: EngineKit, root: TransformNode, v: PropsVariant): Promise<void> {
  ensureOfflineMeshopt();
  const scene = K.scene;
  const cache = new Map<string, Promise<AssetContainer | null>>();
  const load = (prop: string): Promise<AssetContainer | null> => {
    let p = cache.get(prop);
    if (!p) {
      const url = new URL(`assets/props/${v}/${prop}.glb`, location.href).href;
      p = LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb' }).then(
        (c) => (propSkinStatus.loaded.push(prop), c),
        (e) => (propSkinStatus.failed.push(prop), console.warn(`Lumen preview: props ${v}/${prop}.glb unavailable`, e), null)
      );
      cache.set(prop, p);
    }
    return p;
  };
  const nodes = new Map<string, TransformNode>();
  for (const n of root.getDescendants(false)) if (n instanceof TransformNode) nodes.set(n.name, n);
  const hide = (name: string): AbstractMesh | null => {
    const m = nodes.get(name) as AbstractMesh | undefined;
    if (!m || !('isVisible' in m)) return null;
    m.isVisible = false;
    K.removeShadowCaster(m, false);
    return m;
  };
  const kitCache = new Map<string, PBRMaterial>();
  const kitMat = (src: PBRMaterial, tint?: Color3, glowMul = 1): PBRMaterial => {
    const key = src.name + (tint ? ':ecl' : '') + (glowMul !== 1 ? ':g' + glowMul : '');
    let km = kitCache.get(key);
    if (!km) {
      const tune = PROP_TUNE[v];
      let c = src.albedoColor.toGammaSpace().scale(PROP_ALBEDO_SCALE * tune.lift).multiply(new Color3(...tune.warm));
      if (tint) c = c.multiply(tint);
      // gold / brass trims: thin metallic facets sparkled frame-to-frame (specular aliasing under bloom); keep them satin
      const srcMetal = src.metallic ?? 0, srcRough = src.roughness ?? 0.85;
      const metal = srcMetal > 0.5 ? 0.45 : srcMetal, rough = srcMetal > 0.5 ? Math.max(srcRough, 0.62) : srcRough;
      km = K.M(c, tint ? { roughness: rough, metalness: metal, emissive: 0x220c3a, emissiveIntensity: 0.45 } : { roughness: rough, metalness: metal });
      if (!tint) km.emissiveColor = c.scale(tune.glow * glowMul);
      kitCache.set(key, km);
    }
    return km;
  };
  /** Gate numeral pips (Paul's call, v8.0.16): they no longer sit on pillar or wall faces (at gate III the pillar stands
   *  inside the courtyard wall and the bars z-fought on the wall face). Each side's numeral moves onto the FRONT face of
   *  the skinned lintel, above its pillar: a ray along the group's +Z finds the lintel face, the bar sinks 1 cm and
   *  stands ~5 cm proud (never flush), scaled to fit the lintel band, satin gold. No hit -> the pip is hidden. */
  const seatPipsOnLintel = (grp: TransformNode, lintel: TransformNode, prefix: string, yLocal: number, hLocal: number): void => {
    const ms = lintel.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
    for (const m of ms) m.computeWorldMatrix(true);
    const W = grp.computeWorldMatrix(true);
    const inv = Matrix.Invert(W);
    for (const [n, node] of nodes) {
      if (!n.startsWith(prefix)) continue;
      const pip = node as AbstractMesh;
      const ext = pip.getBoundingInfo().boundingBox.extendSize;
      const o = Vector3.TransformCoordinates(new Vector3(pip.position.x, yLocal, -4), W);
      const d = Vector3.TransformNormal(new Vector3(0, 0, 1), W).normalize();
      const ray = new Ray(o, d, 8);
      let best = Infinity;
      for (const m of ms) { const hit = ray.intersectsMesh(m as Mesh, false); if (hit.hit && hit.distance < best) best = hit.distance; }
      if (!isFinite(best)) { pip.isVisible = false; continue; }
      const faceLocalZ = Vector3.TransformCoordinates(o.add(d.scale(best)), inv).z;
      pip.scaling.y = Math.min(1, hLocal / (ext.y * 2));
      pip.position.y = yLocal;
      pip.position.z = faceLocalZ - ext.z + 0.01;
    }
  };
  /** Pillars standing inside a wall (Gate III's courtyard wall): the skinned pillar is deeper than the wall is thick, so
   *  its base slab and gold bands poked through the wall faces and read as floating gold bars. Generic check: rays from
   *  both sides (-Z and +Z) toward the pillar axis at two heights find any visible non-prop surface within 0.7 m of the
   *  axis; if one sits inside the pillar's depth, the skin is squeezed in Z so it stays 12 mm behind both faces (above
   *  the wall it is just shallower). Visual only: colliders and occluders are untouched. Returns true when embedded. */
  const fitPillarToWall = (grp: TransformNode, pr: TransformNode, px: number, pz: number, bottom: number): boolean => {
    const ms = pr.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
    if (!ms.length) return false;
    const W = grp.computeWorldMatrix(true);
    const inv = Matrix.Invert(W);
    let ext = 0;
    for (const m of ms) {
      m.computeWorldMatrix(true);
      for (const v of m.getBoundingInfo().boundingBox.vectorsWorld) ext = Math.max(ext, Math.abs(Vector3.TransformCoordinates(v, inv).z - pz));
    }
    let face = Infinity;
    const skip = (m: AbstractMesh) => !m.isVisible || !m.isEnabled() || m.getTotalVertices() === 0 || m.name.startsWith('prop') || m.name.startsWith('Pip_');
    for (const dir of [-1, 1]) for (const dy of [0.6, 1.4]) {
      const o = Vector3.TransformCoordinates(new Vector3(px, bottom + dy, pz + dir * 3), W);
      const d = Vector3.TransformNormal(new Vector3(0, 0, -dir), W).normalize();
      const hit = scene.pickWithRay(new Ray(o, d, 3.2), (m) => !skip(m), false);
      if (!hit || !hit.hit || !hit.pickedPoint) continue;
      const z = Math.abs(Vector3.TransformCoordinates(hit.pickedPoint, inv).z - pz);
      // only real walls count: a surface 0.2-0.7 m off the axis (fence rails and gate leaves run THROUGH the pillar line
      // at < 0.2 m and must not squeeze it; Gates I/II stand in the wooden fence)
      if (z >= 0.2 && z < 0.7) face = Math.min(face, z);
    }
    if (!(face < ext + 0.005)) return false;
    pr.scaling.z *= Math.max(0.25, (face - 0.012) / ext);
    return true;
  };
  const skinned: AbstractMesh[] = [];
  let seq = 0;
  /** Instance one top-level part of a container under `parent`; the glTF __root__ (handedness flip) is kept. */
  const place = (c: AssetContainer, part: string, parent: TransformNode, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, tint?: Color3, glowMul = 1): TransformNode | null => {
    const tag = `prop${seq++}:`;
    const res = c.instantiateModelsToScene((n) => tag + n, true, { doNotInstantiate: true });
    const r = res.rootNodes[0] as TransformNode | undefined;
    if (!r) return null;
    let keep: TransformNode | null = null;
    for (const ch of r.getChildren()) {
      if (ch.name === tag + part) keep = ch as TransformNode;
      else ch.dispose(false, true);
    }
    if (!keep) { r.dispose(false, true); return null; }
    keep.position.set(0, 0, 0);
    r.parent = parent;
    r.position.set(x, y, z);
    r.scaling.set(r.scaling.x * sx, r.scaling.y * sy, r.scaling.z * sz);
    const ms: AbstractMesh[] = keep.getChildMeshes(false);
    if (keep instanceof Mesh) ms.push(keep);
    for (const m of ms) {
      if (m.name.endsWith('Mirror_Face')) { m.dispose(false, true); continue; } // the primitive emissive face stays (beam readability)
      m.receiveShadows = true;
      m.isPickable = false;
      // instantiateModelsToScene leaves the clones without a material here, so read the source material from the container mesh
      const src = m.material ?? c.meshes.find((x) => x.name === m.name.slice(tag.length))?.material ?? null;
      if (src instanceof PBRMaterial) m.material = kitMat(src, tint, glowMul);
      else if (!m.material) { m.isVisible = false; continue; }
      K.addShadowCaster(m, false);
      skinned.push(m);
    }
    propSkinStatus.skinned++;
    return r;
  };

  const ECL_TINT = new Color3(0.46, 0.38, 0.58);
  for (const [name, grp] of nodes) {
    // ---- Sun-Prism / Eclipse mirrors: static base under Mirror_<id>, head under MirrorGimbal_<id> (inherits aim yaw)
    if (name.startsWith('Mirror_')) {
      const id = name.slice('Mirror_'.length);
      const gimbal = nodes.get('MirrorGimbal_' + id);
      const c = await load('Mirror');
      if (!c || !gimbal) continue;
      const face = nodes.get('MirrorFace_' + id) as AbstractMesh | undefined;
      const fm = face?.material;
      const ecl = fm instanceof StandardMaterial && fm.emissiveColor.b > fm.emissiveColor.r;
      const tint = ecl ? ECL_TINT : undefined;
      if (place(c, 'Mirror_Base', grp, 0, 0, 0, 1, 1, 1, tint) && place(c, 'Mirror_Head', gimbal, 0, 0, 0, 1, 1, 1, tint)) {
        hide('MirrorBase_' + id); hide('MirrorYoke_' + id); hide('MirrorPtr_' + id);
      }
    }
    // ---- Gate archways: two pillars (capital included), lintel stretched to the gate width, orb cradles
    else if (name.startsWith('TrialArch_')) {
      const g = name.slice('TrialArch_'.length);
      const c = await load('Arch');
      if (!c) continue;
      const lintel = nodes.get('ArchLintel_' + g) as AbstractMesh | undefined;
      if (!lintel) continue;
      lintel.computeWorldMatrix(true);
      const lb = lintel.getBoundingInfo().boundingBox;
      const lw = lb.extendSize.x * 2, lyBottom = lintel.position.y - lb.extendSize.y;
      const capSeat = new Map<number, { pr: TransformNode; y: number }>();
      for (const side of [-1, 1]) {
        const pil = nodes.get(`ArchPillar_${g}_${side}`) as AbstractMesh | undefined;
        if (!pil) continue;
        const pb = pil.getBoundingInfo().boundingBox;
        const bottom = pil.position.y - pb.extendSize.y;
        const h = lyBottom - bottom + 0.2; // pillar + capital reach just under the lintel top
        const pr = place(c, 'Arch_Pillar', grp, pil.position.x, bottom, pil.position.z, side, h / PROP_DESIGN.pillarH, 1, undefined, ARCH_GLOW_MUL);
        if (pr) {
          hide(`ArchPillar_${g}_${side}`); hide(`ArchCap_${g}_${side}`);
          // embedded in a wall: the lintel band can sit at/behind the wall top, so the numeral goes on the pillar head
          // shaft just under the capital (~80% of the skinned height, above the upper band) instead; Gates I/II keep the lintel placement
          if (fitPillarToWall(grp, pr, pil.position.x, pil.position.z, bottom)) capSeat.set(side, { pr, y: bottom + 0.8 * h });
        }
      }
      const lr = place(c, 'Arch_Lintel', grp, lintel.position.x, lyBottom, lintel.position.z, lw / PROP_DESIGN.lintelW, 1, 1, undefined, ARCH_GLOW_MUL);
      if (lr) {
        hide('ArchLintel_' + g);
        // numeral band: lower part of the lintel (A base slab 0..0.30, B/C log ~0..0.46), measured from the lintel bottom
        for (const side of [-1, 1]) {
          const cs = capSeat.get(side);
          if (cs) seatPipsOnLintel(grp, cs.pr, `Pip_${g}_${side}_`, cs.y, 0.28);
          else seatPipsOnLintel(grp, lr, `Pip_${g}_${side}_`, lyBottom + 0.12, 0.2);
        }
      }
      for (const [n2, cr] of nodes) {
        if (!n2.startsWith('OrbCradle_') || cr.parent !== grp) continue;
        const cm = cr as AbstractMesh;
        const cb = cm.getBoundingInfo().boundingBox;
        if (place(c, 'Arch_Cradle', grp, cm.position.x, cm.position.y - cb.extendSize.y, cm.position.z, 1, 1, 1, undefined, ARCH_GLOW_MUL)) hide(n2);
      }
    }
    // ---- Shadow-shutter slab: unit-box body scaled to the spec w x h x d under the MOVING Shutter_<id> node, so it
    //      matches and travels with the colBox/occBox exactly. The ground rail stays.
    else if (name.startsWith('Shutter_')) {
      const id = name.slice('Shutter_'.length);
      const slab = nodes.get('ShutterSlab_' + id) as AbstractMesh | undefined;
      const c = await load('Shutter');
      if (!c || !slab) continue;
      const e = slab.getBoundingInfo().boundingBox.extendSize;
      if (place(c, 'Shutter_Slab', grp, slab.position.x, slab.position.y - e.y, slab.position.z, e.x * 2, e.y * 2, e.z * 2)) {
        hide('ShutterSlab_' + id); hide('ShutterTrim_' + id); hide('ShutterMid_' + id);
      }
    }
    // ---- Lever: skin the static base only; the animated ShutterLeverHandle_<id> primitive stays as is
    else if (name.startsWith('ShutterLever_')) {
      const id = name.slice('ShutterLever_'.length);
      const c = await load('Shutter');
      if (c && place(c, 'Lever_Base', grp, 0, 0, 0)) { hide('ShutterLeverBase_' + id); hide('ShutterLeverCollar_' + id); }
    }
    // ---- Receptors: pedestal + rim, and (when hooded) roof + back wall at the SAME boxes as the occluder/collider hood
    else if (name.startsWith('Receptor_')) {
      const id = name.slice('Receptor_'.length);
      const c = await load('Receptor');
      if (!c) continue;
      // eclipse receptors use the obsidian pedestal (the only kit material here with an emissive); idle crystals are
      // slate-blue for both polarities, so the crystal colour can't tell them apart
      const pm = (nodes.get('RecPed_' + id) as AbstractMesh | undefined)?.material;
      const em = pm instanceof PBRMaterial ? pm.emissiveColor : null;
      const ecl = !!em && em.r + em.g + em.b > 0.05;
      const tint = ecl ? ECL_TINT : undefined;
      if (place(c, 'Receptor_Ped', grp, 0, 0, 0, 1, 1, 1, tint)) { hide('RecPed_' + id); hide('RecRim_' + id); }
      const roof = nodes.get('RecHoodTop_' + id) as AbstractMesh | undefined;
      const back = nodes.get('RecHoodBack_' + id) as AbstractMesh | undefined;
      if (roof && place(c, 'Receptor_Roof', grp, roof.position.x, roof.position.y - roof.getBoundingInfo().boundingBox.extendSize.y, roof.position.z, 1, 1, 1, tint)) hide('RecHoodTop_' + id);
      if (back) {
        const bx = back.position.x, bz = back.position.z;
        // wall is authored 1.75 wide along X with its inner face toward -Z; yaw it to the hood side
        const yaw = bx < -0.01 ? -Math.PI / 2 : bx > 0.01 ? Math.PI / 2 : bz < -0.01 ? Math.PI : 0;
        const pivot = new TransformNode('PropSkinYaw_' + id, scene);
        pivot.parent = grp;
        pivot.position.set(bx, back.position.y - back.getBoundingInfo().boundingBox.extendSize.y, bz);
        pivot.rotation.y = yaw;
        if (place(c, 'Receptor_Back', pivot, 0, 0, 0, 1, 1, 1, tint)) hide('RecHoodBack_' + id);
        else pivot.dispose();
      }
    }
  }
  mergeStaticSkins(K, skinned);
}

/** Perf (v8.0.18, Sentinel FPS fail on v8.0.17): every skinned part arrived as one mesh per glTF primitive (3 per part),
 *  so the Style A kit added ~110 draw calls and ~90 active meshes over the old primitives, plus the same again in the
 *  shadow map. Static parts (arches, mirror bases, receptors, lever bases) are now baked into ONE mesh per shared kit
 *  material (world transforms baked, negative-scale winding handled by VertexData), frozen, and cast as one shadow
 *  caster. Moving parts (mirror heads under MirrorGimbal_*, shutter slabs under Shutter_*) stay separate. */
function mergeStaticSkins(K: EngineKit, skinned: AbstractMesh[]): void {
  const moving = (m: AbstractMesh): boolean => {
    for (let n = m.parent; n; n = n.parent) if (n.name.startsWith('MirrorGimbal_') || n.name.startsWith('Shutter_')) return true;
    return false;
  };
  const byMat = new Map<unknown, Mesh[]>();
  for (const m of skinned) {
    if (m.isDisposed() || !m.isVisible || !(m instanceof Mesh) || !m.material || moving(m)) continue;
    const list = byMat.get(m.material) ?? [];
    list.push(m);
    byMat.set(m.material, list);
  }
  for (const list of byMat.values()) {
    if (list.length < 2) continue;
    for (const m of list) { m.computeWorldMatrix(true); K.removeShadowCaster(m, false); }
    const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false);
    if (!merged) { for (const m of list) K.addShadowCaster(m, false); continue; }
    merged.name = 'PropSkinStatic_' + (list[0].material?.name ?? 'm');
    merged.receiveShadows = true;
    merged.isPickable = false;
    K.addShadowCaster(merged, false);
    merged.freezeWorldMatrix();
    propSkinStatus.merged += list.length;
  }
}
