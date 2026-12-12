// Level 1 Sluice Bell: the named behaviour "sluiceBell" that level.json interactables[] reference by id.
// Places the Bell_Root kit model (or a procedural fallback), swings it when rung, and sets its switch.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';

import { cylVD, coneVD, vdToMesh } from '../../engine/geometry.js';
import type { L1_LEVEL } from '../../levels/first-light.js';
import type { EngineKit, WorldInstance } from '../../types/index.js';

function findDescendantByName(root: TransformNode | null | undefined, name: string): TransformNode | null {
  if (!root) return null;
  if (root.name === name) return root;
  const found = root.getDescendants(false, (n) => n.name === name);
  return (found[0] as TransformNode) || null;
}

// Optional prop placement via AssetLib, with optional fallback
function placeArt(
  K: EngineKit,
  w: WorldInstance,
  name: string,
  x: number,
  y: number,
  z: number,
  o: Record<string, any> = {}
): TransformNode | boolean {
  if (K.lib && K.lib.has(name)) {
    if (o.clone) return K.placeClone(name, x, y, z, o) || false;
    K.artInst(
      name,
      { x, y, z, yaw: o.yaw || 0, s: o.s ?? 1, sx: o.sx, sy: o.sy, sz: o.sz },
      { cast: o.cast !== false }
    );
    return true;
  }
  if (o.fallback) o.fallback(K, w, x, y, z, o);
  return false;
}

/** Named behaviour "sluiceBell" (level.json interactables): ring to set sw; the line names the pair switch. */
export function buildSluiceBell(K: EngineKit, w: WorldInstance, it: (typeof L1_LEVEL.interactables)[number], OX: number, OZ: number, gAt: (lx: number, lz: number) => number) {
  const scene = K.scene;
  const lx2 = it.x;
  const lz2 = it.z;
  const ly2 = gAt(lx2, lz2);
  let bellNode: TransformNode | null = null;
  const bm = placeArt(K, w, 'Bell_Root', OX + lx2, ly2, OZ + lz2, { s: 1.0, clone: true, cast: true });
  bellNode = bm && typeof bm !== 'boolean' ? findDescendantByName(bm, 'Bell_Root_Bell') : null;
  if (bellNode && bellNode.rotationQuaternion) {
    bellNode.rotation.copyFrom(bellNode.rotationQuaternion.toEulerAngles());
    bellNode.rotationQuaternion = null;
  }
  if (!bm) {
    const bg = new TransformNode('SluiceBell', scene);
    bg.position.set(OX + lx2, ly2, OZ + lz2);
    const frame = vdToMesh('SluiceBellFrame', cylVD(0.12, 0.15, 1.6, 8), K.mat.darkwood, scene);
    frame.position.y = 0.8;
    frame.receiveShadows = true;
    frame.parent = bg;
    K.addShadowCaster(frame, false);
    const bellMat = K.M(0xe6c870, { emissive: 0x705418, roughness: 0.35, metalness: 0.65 });
    const bell = vdToMesh('SluiceBellMesh', coneVD(0.32, 0.52, 10), bellMat, scene);
    bell.position.y = 1.35;
    bell.receiveShadows = true;
    bell.parent = bg;
    K.addShadowCaster(bell, false);
    bg.parent = w.group;
    bellNode = bell;
  }
  const bellRec = bellNode ? { node: bellNode, t: -1 } : null;
  if (bellRec) w._bells.push(bellRec);
  w.inter.push({
    pos: K.V3(OX + lx2, ly2, OZ + lz2),
    r: it.r,
    sfx: 'bell',
    label: () => (w.sw[it.sw] ? 'Sluice Bell (Orb locked ✓)' : 'Ring Sluice Bell (Trial II Orb)'),
    use: () => {
      w.sw[it.sw] = 1;
      if (bellRec) bellRec.t = 0;
    },
    say: () =>
      w.sw[it.pairSw]
        ? 'The Sluice Bell chimes — both Trial II Orbs ignite and Gate II opens!'
        : 'The Sluice Bell locks Gate II\'s right Orb (1/2)! Power the left Solar Receptor to open Gate II.',
  });
}
