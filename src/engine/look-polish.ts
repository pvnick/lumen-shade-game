// Level 1 look polish, look C (Paul's pick, Dec 15 2026: "I like the lighter objects. It makes the shadows contrast more.").
// Applied ONCE at Level 1 load in every build: material colour trims (uniform values only, no define changes, so no
// material dirtying) and one merged contact-shadow (blob AO) mesh under the ivory props. Nothing runs per frame; the
// contact-shadow material is built before frame 1, so it compiles with the load-time shader prep, never mid-play.
// Canon: no shadows inside a lamp's sanctuary radius - a contact shadow that would reach into a lamp ring is shrunk to
// stay outside it, or dropped when it would get too small.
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

/** Look C strengths: k = blend toward the palette target; ao = contact-shadow opacity; aoR = radius multiplier. */
export const LOOK_C = { pole: 0.95, gate: 0.9, roof: 1.0, wall: 1.0, rock: 1.0, ao: 0.92, aoR: 1.8 } as const;
// Targets drawn from the Style A ivory props (m_hbd3t #E2CA9E, m_nfart #FFF4C4) under the dawn grade. The maze-wall
// material is shared with the stone-footed Fence_Meadow_Cast, which lightens with it (its shadow bias is untouched;
// a cloned wall material made near-camera wall blocks vanish).
const POLE_TARGET = Color3.FromHexString('#9A8A78');
const LIFT_WARM = new Color3(4.0, 3.6, 3.1);
const ROOF_LIFT = new Color3(1.6, 1.45, 1.3);
const WALL_LIFT = new Color3(1.5, 1.7, 1.75);
const ROCK_LIFT = new Color3(1.35, 1.33, 1.2);

export const lookStatus = { tinted: [] as string[], blobs: 0, shrunkByLamp: 0, droppedByLamp: 0 };
const done = new WeakSet<object>();

function tint(m: unknown, target: Color3, k: number, mode: 'lerp' | 'mul'): void {
  if (!m) return;
  const c = m instanceof PBRMaterial ? m.albedoColor : (m as StandardMaterial).diffuseColor;
  if (!c) return;
  if (mode === 'lerp') c.copyFrom(Color3.Lerp(c, target, k));
  else c.set(c.r * (1 + (target.r - 1) * k), c.g * (1 + (target.g - 1) * k), c.b * (1 + (target.b - 1) * k));
  lookStatus.tinted.push((m as { name: string }).name);
}

export function applyLookPolish(
  scene: Scene,
  root: TransformNode,
  lamps: { pos: Vector3; r: number }[],
  lampMul: number,
  groundAt: (x: number, z: number) => number
): void {
  if (done.has(root)) return;
  done.add(root);
  const T = LOOK_C;
  const byMat = (name: string) => scene.materials.find((m) => m.name === name);
  const inWorld = (m: AbstractMesh) => m.isDescendantOf(root);

  tint(byMat('Iron_Dusk'), POLE_TARGET, T.pole, 'lerp');
  tint(byMat('Wood_Dark'), LIFT_WARM, T.pole, 'mul');
  tint(byMat('Gate_Pasture_mat'), LIFT_WARM, T.gate, 'mul');
  tint(byMat('Gate_Sluice_mat'), LIFT_WARM, T.gate, 'mul');
  tint(byMat('MI_RoundTiles'), ROOF_LIFT, T.roof, 'mul');
  tint(byMat('MI_RoundTiles_cottageFix'), ROOF_LIFT, T.roof, 'mul');
  const wall = scene.meshes.find((m) => /^MazeWalls_/.test(m.name) && m.material && inWorld(m));
  if (wall) tint(wall.material, WALL_LIFT, T.wall, 'mul');
  tint(byMat('Rocks'), ROCK_LIFT, T.rock, 'mul');

  // Contact shadows under pillars, gates, mirrors, receptors and shutters.
  const zones = lamps.map((l) => ({ x: l.pos.x, z: l.pos.z, r: l.r * lampMul }));
  const blobs: { x: number; z: number; r: number }[] = [];
  const add = (x: number, z: number, r: number, minR: number) => {
    let rr = r * T.aoR;
    for (const q of zones) {
      const room = Math.hypot(x - q.x, z - q.z) - q.r - 0.25;
      if (room < rr) rr = room;
    }
    if (rr < minR) { lookStatus.droppedByLamp++; return; }
    if (rr < r * T.aoR) lookStatus.shrunkByLamp++;
    blobs.push({ x, z, r: rr });
  };
  const re = /^(ArchPillar_|RecPed_|MirrorBase_|ShutterSlab_)/;
  for (const m of scene.meshes) {
    if (!re.test(m.name) || !inWorld(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const c = bb.centerWorld, e = bb.extendSizeWorld;
    if (!isFinite(c.x) || e.x > 6 || e.z > 6) continue;
    const foot = Math.max(e.x, e.z);
    add(c.x, c.z, foot * 1.2 + 0.4, foot + 0.3);
  }
  for (const m of scene.meshes) {
    if (!/^Gate_(Pasture|Sluice)$/.test(m.name) || !inWorld(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const lo = bb.minimumWorld, hi = bb.maximumWorld;
    const alongX = hi.x - lo.x > hi.z - lo.z;
    const cz = (lo.z + hi.z) / 2, cx = (lo.x + hi.x) / 2;
    if (alongX) { add(lo.x, cz, 0.55, 0.45); add(hi.x, cz, 0.55, 0.45); } else { add(cx, lo.z, 0.55, 0.45); add(cx, hi.z, 0.55, 0.45); }
  }
  lookStatus.blobs = blobs.length;
  if (!blobs.length) return;

  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nrm: number[] = [];
  for (const b of blobs) {
    const base = pos.length / 3;
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = b.x + u * b.r, z = b.z + w * b.r;
      pos.push(x, groundAt(x, z) + 0.035, z);
      uv.push((u + 1) / 2, (w + 1) / 2);
      col.push(0.1, 0.06, 0.09, T.ao); // deep plum, not black (Neon review); fix1: reads in the Courtyard wide view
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

  const tex = new DynamicTexture('LookContactAOTex', { width: 128, height: 128 }, scene, true);
  const g2 = tex.getContext() as CanvasRenderingContext2D;
  const g = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  // dense core under the footprint, long soft falloff
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.97)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = g;
  g2.fillRect(0, 0, 128, 128);
  tex.update(false);
  tex.hasAlpha = true;
  const mat = new StandardMaterial('LookContactAOMat', scene);
  mat.disableLighting = true;
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = new Color3(1, 1, 1);
  mat.specularColor = new Color3(0, 0, 0);
  mat.zOffset = -2;
  mat.backFaceCulling = false;
  mesh.material = mat;
  // warm-up: compile now (load time) instead of on the first frame the patches enter the view
  mat.forceCompilation(mesh);
}
