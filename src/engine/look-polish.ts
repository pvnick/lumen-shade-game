// Preview-only look polish (Paul's picks, Dec 15 2026), toggled by ?look=a|b|c and cycled in place with K
// (live -> a -> b -> c). No param and no key press = v8.0.22 exactly. Release builds compile all of it away (__LUMEN_PREVIEW__).
// Work happens only at Level 1 load and once per key press: material colour trims (uniform values only, no define changes,
// so no material dirtying) and per-variant merged blob-AO meshes toggled with setEnabled. Nothing runs per frame.
// Canon: no shadows inside a lamp's sanctuary radius - any blob that would reach into a lamp ring is dropped.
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
// Neon review (Dec 15): v1 strengths were indistinct at sheet size, so near-black wood / bars lift up to ~3.7x and
// walls / boulders shift toward pastel cream-stone. (A cloned wall material made near-camera wall blocks vanish, so the
// shared maze-wall material is tinted; the stone-footed Fence_Meadow_Cast lightens with it, its shadow bias untouched.)
const POLE_TARGET = /* @__PURE__ */ Color3.FromHexString('#9A8A78');
const LIFT_WARM = /* @__PURE__ */ new Color3(4.0, 3.6, 3.1);
const ROOF_LIFT = /* @__PURE__ */ new Color3(1.6, 1.45, 1.3);
const WALL_LIFT = /* @__PURE__ */ new Color3(1.5, 1.7, 1.75);
const ROCK_LIFT = /* @__PURE__ */ new Color3(1.35, 1.33, 1.2);

type Key = 'pole' | 'gate' | 'roof' | 'wall' | 'rock';
interface Slot { c: Color3; orig: Color3; target: Color3; key: Key; mode: 'lerp' | 'mul'; name: string }
interface Ctx { scene: Scene; root: TransformNode; zones: { x: number; z: number; r: number }[]; groundAt: (x: number, z: number) => number; slots: Slot[]; blobs: Partial<Record<LookVariant, Mesh>>; cur: LookVariant | null }

export const lookStatus = { variant: '' as string, tinted: [] as string[], blobs: 0, maskedByLamp: 0, switches: 0 };
let ctx: Ctx | null = null;
let aoMat: StandardMaterial | null = null;
let label: HTMLDivElement | null = null;

/** Level 1 load (preview builds only): remember the target materials' original colours; applies ?look if given. */
export function prepareLookPolish(
  scene: Scene,
  root: TransformNode,
  lamps: { pos: Vector3; r: number }[],
  lampMul: number,
  groundAt: (x: number, z: number) => number
): void {
  if (!__LUMEN_PREVIEW__) return;
  if (ctx && ctx.root === root) return;
  const slots: Slot[] = [];
  const add = (m: unknown, target: Color3, key: Key, mode: 'lerp' | 'mul') => {
    if (!m) return;
    const c = m instanceof PBRMaterial ? m.albedoColor : (m as StandardMaterial).diffuseColor;
    if (!c || slots.some((s) => s.c === c)) return;
    slots.push({ c, orig: c.clone(), target, key, mode, name: (m as { name: string }).name });
  };
  const byMat = (name: string) => scene.materials.find((m) => m.name === name);
  add(byMat('Iron_Dusk'), POLE_TARGET, 'pole', 'lerp');
  add(byMat('Wood_Dark'), LIFT_WARM, 'pole', 'mul');
  add(byMat('Gate_Pasture_mat'), LIFT_WARM, 'gate', 'mul');
  add(byMat('Gate_Sluice_mat'), LIFT_WARM, 'gate', 'mul');
  add(byMat('MI_RoundTiles'), ROOF_LIFT, 'roof', 'mul');
  add(byMat('MI_RoundTiles_cottageFix'), ROOF_LIFT, 'roof', 'mul');
  const wall = scene.meshes.find((m) => /^MazeWalls_/.test(m.name) && m.material && m.isDescendantOf(root));
  if (wall) add(wall.material, WALL_LIFT, 'wall', 'mul');
  add(byMat('Rocks'), ROCK_LIFT, 'rock', 'mul');
  ctx = { scene, root, zones: lamps.map((l) => ({ x: l.pos.x, z: l.pos.z, r: l.r * lampMul })), groundAt, slots, blobs: {}, cur: null };
  const v = lookVariant();
  if (v) setLook(v);
}

/** Apply a variant (null = shipped look). Once per call; colour values only + blob mesh visibility. */
export function setLook(v: LookVariant | null): void {
  if (!__LUMEN_PREVIEW__ || !ctx) return;
  const T = v ? LOOK_TUNE[v] : null;
  for (const s of ctx.slots) {
    const k = T ? T[s.key] : 0;
    if (s.mode === 'lerp') s.c.copyFrom(Color3.Lerp(s.orig, s.target, k));
    else s.c.set(s.orig.r * (1 + (s.target.r - 1) * k), s.orig.g * (1 + (s.target.g - 1) * k), s.orig.b * (1 + (s.target.b - 1) * k));
  }
  if (v && !ctx.blobs[v]) ctx.blobs[v] = buildBlobs(ctx, v);
  for (const [k, m] of Object.entries(ctx.blobs)) m && m.setEnabled(k === v);
  ctx.cur = v;
  lookStatus.variant = v || '';
  lookStatus.tinted = v ? ctx.slots.map((s) => s.name) : [];
  showLabel();
}

/** K: live -> a -> b -> c -> live. */
export function cycleLook(): LookVariant | null {
  if (!__LUMEN_PREVIEW__ || !ctx) return null;
  const order: (LookVariant | null)[] = [null, 'a', 'b', 'c'];
  const nx = order[(order.indexOf(ctx.cur) + 1) % order.length];
  lookStatus.switches++;
  setLook(nx);
  return nx;
}

function showLabel(): void {
  if (typeof document === 'undefined' || !ctx) return;
  if (!label) {
    label = document.createElement('div');
    label.id = 'lookLabel';
    label.style.cssText =
      'position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:60;pointer-events:none;font:600 12px/1.2 system-ui,sans-serif;' +
      'color:#fff4dc;background:rgba(20,16,30,.55);padding:3px 9px;border-radius:9px;letter-spacing:.02em';
    document.body.appendChild(label);
  }
  label.textContent = 'Look: ' + (ctx.cur || 'live') + ' (K to cycle)';
}

function buildBlobs(c: Ctx, v: LookVariant): Mesh | undefined {
  const T = LOOK_TUNE[v];
  const { scene, root } = c;
  const inWorld = (m: AbstractMesh) => m.isDescendantOf(root);
  const blobs: { x: number; z: number; r: number }[] = [];
  let masked = 0;
  const add = (x: number, z: number, r: number) => {
    const rr = r * T.aoR;
    for (const q of c.zones) if (Math.hypot(x - q.x, z - q.z) < q.r + rr + 0.25) { masked++; return; }
    blobs.push({ x, z, r: rr });
  };
  const re = /^(ArchPillar_|RecPed_|MirrorBase_|ShutterSlab_|Lamp_Post_geo)/;
  for (const m of scene.meshes) {
    if (!re.test(m.name) || !inWorld(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const ce = bb.centerWorld, e = bb.extendSizeWorld;
    if (!isFinite(ce.x) || e.x > 6 || e.z > 6) continue;
    add(ce.x, ce.z, Math.max(e.x, e.z) * 1.6 + 0.35);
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
  lookStatus.maskedByLamp = masked;
  if (!blobs.length) return undefined;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nrm: number[] = [];
  for (const b of blobs) {
    const base = pos.length / 3;
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = b.x + u * b.r, z = b.z + w * b.r;
      pos.push(x, c.groundAt(x, z) + 0.035, z);
      uv.push((u + 1) / 2, (w + 1) / 2);
      col.push(0.05, 0.04, 0.07, T.ao);
      nrm.push(0, 1, 0);
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const mesh = new Mesh('LookContactAO_' + v, scene);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.colors = col; vd.normals = nrm;
  vd.applyToMesh(mesh, false);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.parent = root;
  mesh.material = aoMaterial(scene);
  return mesh;
}

function aoMaterial(scene: Scene): StandardMaterial {
  if (aoMat) return aoMat;
  const tex = new DynamicTexture('LookContactAOTex', { width: 64, height: 64 }, scene, true);
  const g2 = tex.getContext() as CanvasRenderingContext2D;
  const g = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = g;
  g2.fillRect(0, 0, 64, 64);
  tex.update(false);
  tex.hasAlpha = true;
  const mat = new StandardMaterial('LookContactAOMat', scene);
  mat.disableLighting = true;
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = /* @__PURE__ */ new Color3(1, 1, 1);
  mat.specularColor = /* @__PURE__ */ new Color3(0, 0, 0);
  mat.zOffset = -2;
  mat.backFaceCulling = false;
  aoMat = mat;
  return mat;
}
