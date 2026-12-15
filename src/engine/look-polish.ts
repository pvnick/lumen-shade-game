// Preview-only look polish (Paul's picks, Dec 15 2026), toggled by ?look=a|b|c. No param = v8.0.22 exactly.
// Everything happens ONCE at Level 1 load: material colour trims (uniform values only, no define changes) and one merged
// blob-AO mesh for prop contact grounding. No per-frame work, no runtime passes, no shader compiles after frame 1.
// Canon: no shadows inside a lamp's sanctuary radius - any blob that would reach into a lamp ring is faded out entirely.
import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

export type LookVariant = 'a' | 'b' | 'c';
export function lookVariant(): LookVariant | null {
  if (!__LUMEN_PREVIEW__ || typeof location === 'undefined') return null;
  const v = (new URLSearchParams(location.search).get('look') || '').toLowerCase();
  return v === 'a' || v === 'b' || v === 'c' ? v : null;
}

/** k = blend toward the target palette; ao = contact blob opacity; aoR = blob radius multiplier. */
export const LOOK_TUNE: Record<LookVariant, { pole: number; gate: number; roof: number; wall: number; rock: number; ao: number; aoR: number }> = {
  a: { pole: 0.3, gate: 0.28, roof: 0.35, wall: 0.3, rock: 0.3, ao: 0.3, aoR: 1.3 },
  b: { pole: 0.6, gate: 0.56, roof: 0.65, wall: 0.6, rock: 0.6, ao: 0.48, aoR: 1.5 },
  c: { pole: 0.95, gate: 0.9, roof: 1.0, wall: 1.0, rock: 1.0, ao: 0.68, aoR: 1.75 },
};
// Targets drawn from the Style A ivory props (m_hbd3t #E2CA9E, m_nfart #FFF4C4) under the dawn grade.
// Neon review (Dec 15): v1 strengths were indistinct at sheet size (near-black textures barely move under small multipliers),
// so the dark-wood / bar lift goes up to ~3.7x and walls/boulders shift toward pastel cream-stone.
const POLE_TARGET = Color3.FromHexString('#9A8A78'); // warm taupe for flat dark iron
const LIFT_WARM = new Color3(4.0, 3.6, 3.1); // multiplier target for near-black textured / vertex-coloured wood and bars
const ROOF_LIFT = new Color3(1.6, 1.45, 1.3);
const WALL_LIFT = new Color3(1.5, 1.7, 1.75); // lifts the maroon maze stone and pulls it toward cream
const ROCK_LIFT = new Color3(1.35, 1.33, 1.2);

export const lookStatus = { variant: '' as string, tinted: [] as string[], blobs: 0, maskedByLamp: 0 };
const done = new WeakSet<object>();

function tint(m: PBRMaterial | StandardMaterial | null | undefined, target: Color3, k: number, mode: 'lerp' | 'mul'): void {
  if (!m) return;
  const c = m instanceof PBRMaterial ? m.albedoColor : (m as StandardMaterial).diffuseColor;
  if (!c) return;
  if (mode === 'lerp') c.copyFrom(Color3.Lerp(c, target, k));
  else c.set(c.r * (1 + (target.r - 1) * k), c.g * (1 + (target.g - 1) * k), c.b * (1 + (target.b - 1) * k));
  lookStatus.tinted.push(m.name);
}

export function applyLookPolish(
  scene: Scene,
  root: TransformNode,
  lamps: { pos: Vector3; r: number }[],
  lampMul: number,
  groundAt: (x: number, z: number) => number
): void {
  const v = lookVariant();
  if (!v || done.has(root)) return;
  done.add(root);
  const T = LOOK_TUNE[v];
  lookStatus.variant = v;
  const inWorld = (m: AbstractMesh) => m.isDescendantOf(root);
  const byMat = (name: string) => scene.materials.find((m) => m.name === name) as PBRMaterial | undefined;

  // 2. Tone the dark poles, the gate bars and the barn roof
  tint(byMat('Iron_Dusk'), POLE_TARGET, T.pole, 'lerp');
  tint(byMat('Wood_Dark'), LIFT_WARM, T.pole, 'mul');
  tint(byMat('Gate_Pasture_mat'), LIFT_WARM, T.gate, 'mul');
  tint(byMat('Gate_Sluice_mat'), LIFT_WARM, T.gate, 'mul');
  tint(byMat('MI_RoundTiles'), ROOF_LIFT, T.roof, 'mul');
  tint(byMat('MI_RoundTiles_cottageFix'), ROOF_LIFT, T.roof, 'mul');

  // 3. Lighten the stone walls and boulders. The wall material is shared with Fence_Meadow_Cast, so the walls get a clone
  // (made here at load, before frame 1; the lamp no-shadow plugin is registered globally so the clone carries it).
  const walls = scene.meshes.filter((m) => /^MazeWalls_/.test(m.name) && m.material && inWorld(m));
  if (walls.length && walls[0].material) {
    const wm = walls[0].material.clone(walls[0].material.name + '_look') as PBRMaterial;
    tint(wm, WALL_LIFT, T.wall, 'mul');
    for (const m of walls) m.material = wm;
  }
  tint(byMat('Rocks'), ROCK_LIFT, T.rock, 'mul');

  // 1. Ground the ivory props: soft blob-AO under pillars, receptors, mirrors, shutters and gate ends.
  const zones = lamps.map((l) => ({ x: l.pos.x, z: l.pos.z, r: l.r * lampMul }));
  const blobs: { x: number; z: number; r: number }[] = [];
  const add = (x: number, z: number, r: number) => {
    const rr = r * T.aoR;
    // fade to nothing before the blob can touch a lamp ring (lamp rule includes contact shadows)
    for (const q of zones) if (Math.hypot(x - q.x, z - q.z) < q.r + rr + 0.25) { lookStatus.maskedByLamp++; return; }
    blobs.push({ x, z, r: rr });
  };
  const re = /^(ArchPillar_|RecPed_|MirrorBase_|ShutterSlab_|Lamp_Post_geo)/;
  for (const m of scene.meshes) {
    if (!re.test(m.name) || !inWorld(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const c = bb.centerWorld, e = bb.extendSizeWorld;
    if (!isFinite(c.x) || e.x > 6 || e.z > 6) continue;
    add(c.x, c.z, Math.max(e.x, e.z) * 1.6 + 0.35);
  }
  for (const m of scene.meshes) {
    if (!/^Gate_(Pasture|Sluice)$/.test(m.name) || !inWorld(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const lo = bb.minimumWorld, hi = bb.maximumWorld;
    const alongX = hi.x - lo.x > hi.z - lo.z;
    const cz = (lo.z + hi.z) / 2, cx = (lo.x + hi.x) / 2;
    if (alongX) { add(lo.x, cz, 0.6); add(hi.x, cz, 0.6); } else { add(cx, lo.z, 0.6); add(cx, hi.z, 0.6); }
  }
  lookStatus.blobs = blobs.length;
  if (!blobs.length) return;

  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nrm: number[] = [];
  const a = T.ao;
  for (const b of blobs) {
    const base = pos.length / 3;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [u, w] of corners) {
      const x = b.x + u * b.r, z = b.z + w * b.r;
      pos.push(x, groundAt(x, z) + 0.035, z);
      uv.push((u + 1) / 2, (w + 1) / 2);
      col.push(0.05, 0.04, 0.07, a);
      nrm.push(0, 1, 0);
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const mesh = new Mesh('LookContactAO', scene);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.colors = col; vd.normals = nrm;
  vd.applyToMesh(mesh, false);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.parent = root;

  const tex = new DynamicTexture('LookContactAOTex', { width: 64, height: 64 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  tex.update(false);
  tex.hasAlpha = true;

  const mat = new StandardMaterial('LookContactAOMat', scene);
  mat.disableLighting = true;
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = new Color3(1, 1, 1); // vertex colour supplies the (dark) tint
  mat.specularColor = new Color3(0, 0, 0);
  mat.zOffset = -2;
  mat.backFaceCulling = false;
  mesh.material = mat;
}
