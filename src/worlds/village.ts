import { Vector3 } from '@babylonjs/core/Maths/math.vector';
// Level 2 "The Hushed Village" (M1 greybox): primitive buildings and trees, lit lamps, the dark Hush Lamp memorial,
// and silent creature placeholders. Gating, nav and trials come from levels/village/level.json like Level 1.
// World rule (Paul): nobody survives long in the shade. Living creatures only ever stand inside a lit lamp ring;
// darkened (lifeless) creatures lie where they fell short of the light.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { VILLAGE, VILLAGE_LEVEL as L, VILLAGE_SPEC } from '../levels/village.js';
import { buildGateBarriers, buildNav } from '../levels/nav.js';
import type { EngineKit, LevelDef, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../v7/puzzles.js';
import { buildL1Fence } from './L1/l1-fence.js';
import { L1_THEME } from './L1/first-light.world.js';
import { buildVillageArt, type ArtBox } from './village-art.js';
import { buildVillageNature, type NatureBox } from './village-nature.js';
import { createVillageTextures } from './village-textures.js';
import { TriplanarPlugin } from '../engine/triplanar.js';
import { buildOakTreeInstances, buildPinkBushInstances, type FloraPlacement } from './flora.js';
import { cloudGeo } from './props.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { buildVillageOverhaul, createVillageSkinMats, brightenVillageClouds, dressMarketAwnings, dressMovingClouds, dressVillageGates, footbridgeDeckY, GATE_FLANK_RUNS, prewarmVillage, reskinVillagePropKit, villageShadowFloor, type OHBox } from './village-overhaul.js';

export { HUSH_LAMP, villageCreatures, creatureRuleViolations, type CreaturePlacement } from '../levels/village-creatures.js';
import { HUSH_LAMP, villageCreatures } from '../levels/village-creatures.js';

function creatureMesh(scene: Scene, name: string, mat: StandardMaterial, dark: boolean): Mesh {
  const body = MeshBuilder.CreateSphere(name, { diameter: 0.5, segments: 6 }, scene);
  body.scaling.set(1, dark ? 0.55 : 0.8, 1.25);
  const head = MeshBuilder.CreateSphere(name + '_head', { diameter: 0.3, segments: 6 }, scene);
  head.parent = body;
  head.position.set(0, dark ? -0.05 : 0.22, 0.32);
  body.material = mat; head.material = mat;
  if (dark) body.rotation.z = Math.PI / 2.4; // curled on its side where it fell
  body.isPickable = false; head.isPickable = false;
  return body;
}

// M4 perf: bake static decorative meshes (no casters, colliders, picking or animation) into one frozen mesh per material
function mergeStatic(ms: Mesh[], name: string, mat: StandardMaterial): void {
  if (ms.length < 2) return;
  const merged = Mesh.MergeMeshes(ms, false, true);
  if (!merged) return;
  for (const m of ms) if (!m.isDisposed()) m.dispose(true);
  merged.name = name; merged.material = mat; merged.isPickable = false; merged.freezeWorldMatrix();
}

export const VILLAGE_LEVEL_DEF: LevelDef = {
  id: L.id,
  name: L.name,
  sub: L.sub,
  goalName: L.goalName,
  intro: L.intro,
  outro: L.outro,
  origin: L.origin as Vec2Tuple,
  day: L.day,
  night: L.night,
  startF: L.startF,
  floorY: L.floorY,
  killY: L.killY,
  drainMul: VILLAGE.drainMul,
  rules: { ...VILLAGE.rules },
  // M3: village-only sky. Deeper zenith, warm low horizon, lighter haze so the buildings stand off the sky (Sentinel item 3).
  // The sun and hemi multipliers are Level 1's exactly, so light levels on the ground (and the solver, which never reads
  // the theme) are unchanged. Level 1 keeps its own L1_THEME untouched.
  theme: { ...L1_THEME, skyTop: 0x1c5cd6, skyHor: 0x76bef8, skyMix: 0.9, skyPano: 0.35, skyAct: { binary: [0x0e52dc, 0x60b4fa], figure8: [0x085a78, 0x359ab0], eclipse: [0x4b3d68, 0xd8813f], amt: 0.94, pano: 0.22 }, fog: 0xa6d2f6, fogMix: 0.42, fogNear: 80, fogFar: 330,
    // Phase A (Paul, v.18: "shadows are invisible"): stronger key sun and a dimmer sky fill so cast shadows read dark on the
    // ground (visual only; gameplay light uses rays, not light intensity).
    hemi: (L1_THEME.hemi ?? 1) * 0.58, sun: (L1_THEME.sun ?? 1) * 1.4 },
  swInit: () => L.switches.map(() => 0),
  terrain: {
    origin: L.terrain.origin, size: L.terrain.size, res: L.terrain.res, nX: L.terrain.nX, nZ: L.terrain.nZ,
    heights: Float32Array.from(VILLAGE.heights), surface: L.terrain.surface || 'grass', maxSlopeDeg: L.terrain.maxSlopeDeg,
    stepHeight: L.terrain.stepHeight, triangulation: L.terrain.triangulation, mesh: L.terrain.mesh, surfaces: L.terrain.surfaces,
  },
  bounds: { walkable: L.bounds.walkable as [number, number][], lips: L.bounds.lips },
  startLamp: L.startLamp,
  colBoxes: L.colBoxes,
  walls: L.walls,
  zones: [],
  movers: L.movers,
  art: L.art,
  suns: VILLAGE.suns,
  marks: L.marks,
  rooms: L.rooms,
  events: L.events,
  triggers: L.triggers,
  build(K: EngineKit, w: WorldInstance) {
    const [OX, OZ] = VILLAGE_LEVEL_DEF.origin!;
    const ter = w.terrain;
    const gAt = (lx: number, lz: number): number => (ter ? ter.groundAt(OX + lx, OZ + lz) : 0);
    const scene = K.scene;
    // greybox look: soft diffuse + a pastel emissive floor so the primitives read under Level 1's exposure and fog
    const mk = (n: string, c: string, e = 0.35) => { const m = new StandardMaterial(n, scene); const k = Color3.FromHexString(c); m.diffuseColor = k.scale(0.75); m.specularColor = Color3.Black(); m.emissiveColor = k.scale(e); return m; };
    const mWall = mk('VillageGrey_Wall', '#ecdcc2'), mThatch = mk('VillageGrey_Thatch', '#b98d63'), _mTree = mk('VillageGrey_Tree', '#7fa36b'), mTrunk = mk('VillageGrey_Trunk', '#4a3728', 0.14);
    // M3 pass 3: Great Tree terrace caps read as mossy bark knots, not orange thatch (material only; same caster geometry)
    const mTerraceCap = mk('VillageGrey_TerraceCap', '#354830', 0.16);
    const mTerrace = mk('VillageGrey_Terrace', '#6a5440', 0.12); // Phase C: climb terraces read as bark-wrapped root knuckles (material only)
    const mDark = mk('CreatureDark', '#8E8A94', 0.12), mLive = mk('CreatureLive', '#f6c9a8', 0.55), mPost = mk('HushLampPost', '#6f6a72', 0.1);

    // greybox terrain mesh from the level's height grid (the Level 1 splat terrain art is not used here)
    {
      const t = L.terrain, hs = VILLAGE.heights, pos: number[] = [], idx: number[] = [], col: number[] = [];
      for (let j = 0; j < t.nZ; j++) for (let i = 0; i < t.nX; i++) {
        const lx = t.origin[0] + i * t.res, lz = t.origin[1] + j * t.res;
        pos.push(OX + lx, hs[j * t.nX + i], OZ + lz);
        const g = lz < 66 ? [0.45, 0.62, 0.34] : [0.58, 0.6, 0.42];
        col.push(g[0], g[1], g[2], 1);
      }
      for (let j = 0; j < t.nZ - 1; j++) for (let i = 0; i < t.nX - 1; i++) { const a = j * t.nX + i; idx.push(a, a + 1, a + t.nX, a + 1, a + t.nX + 1, a + t.nX); }
      const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
      // Phase D: soft hill shading. The meadow's far hill faces away from the low morning sun, so its true normals got no
      // sunlight at all and the whole slope read as a black band. Easing the slope part of the lighting normals (x/z x0.18, D.2)
      // keeps the hills' form but lets every slope catch some sun. Flat ground keeps an up normal, so cast shadows on it are unchanged.
      for (let k = 0; k < nrm.length; k += 3) { const nx = nrm[k] * 0.18, ny = nrm[k + 1], nz = nrm[k + 2] * 0.18, l = Math.hypot(nx, ny, nz) || 1; nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l; }
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col;
      const gm = new Mesh('VillageGround', scene); vd.applyToMesh(gm); gm.receiveShadows = true; gm.isPickable = false;
      const mg = new StandardMaterial('VillageGround_mat', scene); mg.specularColor = Color3.Black(); mg.diffuseColor = new Color3(0.7, 0.7, 0.7); mg.emissiveColor = new Color3(0.025, 0.03, 0.02); /* low self-glow so shadows read */ mg.backFaceCulling = false;
 gm.material = mg;
    }
    const vbox = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, m: StandardMaterial, yaw = 0, o?: { surface?: string; occlude?: boolean }) => {
      K.colBox(x, y, z, w, h, d, yaw, { occlude: !!o?.occlude, surface: o?.surface });
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.position.set(x, y + h / 2, z); b.rotation.y = yaw; b.material = m; b.receiveShadows = true; b.isPickable = false;
      K.addShadowCaster?.(b, false);
      return b;
    };
    for (const ld of L.lamps) K.lamp(OX + ld.x, gAt(ld.x, ld.z) + (ld.up ?? 0), OZ + ld.z, ld.kind, ld.name);
    // sunpools: non-lamp rest points that save Foto's place (no light, no ring, not in w.lamps; main.ts + solver checkpoints)
    w.restPoints = (L.restPoints ?? []).map((rp) => {
      const y = gAt(rp.x, rp.z) + (rp.up ?? 0);
      const disc = MeshBuilder.CreateDisc('Sunpool_' + rp.name, { radius: rp.r, tessellation: 40 }, scene);
      disc.rotation.x = Math.PI / 2; disc.position.set(OX + rp.x, y + 0.04, OZ + rp.z); disc.isPickable = false;
      const dm = new StandardMaterial('Sunpool_mat_' + rp.name, scene);
      dm.disableLighting = true; dm.emissiveColor = new Color3(1.0, 0.86, 0.52); dm.alpha = 0.32; disc.material = dm;
      // M2 visual: terrain-conforming warm glow over the sunpool's 4.5 m safe-light ring (each vertex follows the slope,
      // lifted 0.07 m), fading to nothing at the rim. Emissive mesh only: no shader light, no collider, no shadow.
      {
        const NR = 10, NA = 48, RG = 4.5, pos: number[] = [], col: number[] = [], idx: number[] = [];
        pos.push(OX + rp.x, gAt(rp.x, rp.z) + 0.04, OZ + rp.z); col.push(1.0, 0.8, 0.45, 0.34);
        for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
          const rr = (RG * i) / NR, a = (j / NA) * Math.PI * 2, lx = rp.x + rr * Math.cos(a), lz = rp.z + rr * Math.sin(a);
          pos.push(OX + lx, gAt(lx, lz) + 0.04, OZ + lz);
          const f = 1 - i / NR; col.push(1.0, 0.78, 0.42, 0.3 * f * f);
        }
        for (let j = 0; j < NA; j++) idx.push(0, 1 + j, 1 + ((j + 1) % NA));
        for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
          const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
          idx.push(a0, b0, a1, a1, b0, b1);
        }
        const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
        const gm = new Mesh('SunpoolGlow_' + rp.name, scene); vd.applyToMesh(gm);
        const gmat = new StandardMaterial('SunpoolGlow_mat_' + rp.name, scene);
        gmat.disableLighting = true; gmat.emissiveColor = new Color3(1, 1, 1); gm.useVertexColors = true; gmat.alphaMode = 1; // additive: a glow, and vertex alpha tints it
        gmat.backFaceCulling = false; gmat.disableDepthWrite = true;
        gm.material = gmat; gm.hasVertexAlpha = true; gm.isPickable = false; gm.receiveShadows = false;
      }
      // checkpoint cue visual (r18): a pale reflection of Foto that blooms across the water when he first steps in (main.ts sets saved)
      // M4 fix1 (D1): every visible sunpool piece follows the slope per vertex (world-space groundY + eps); no flat disc or ring remains
      const drapedDisc = (name: string, radius: number, lift: number, NR = 6, NA = 40): Mesh => {
        const dp: number[] = [], di: number[] = [];
        dp.push(OX + rp.x, gAt(rp.x, rp.z) + lift, OZ + rp.z);
        for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
          const rr = (radius * i) / NR, an = (j / NA) * Math.PI * 2, lx = rp.x + rr * Math.cos(an), lz = rp.z + rr * Math.sin(an);
          dp.push(OX + lx, gAt(lx, lz) + lift, OZ + lz);
        }
        for (let j = 0; j < NA; j++) di.push(0, 1 + j, 1 + ((j + 1) % NA));
        for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
          const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
          di.push(a0, b0, a1, a1, b0, b1);
        }
        const dv = new VertexData(); dv.positions = dp; dv.indices = di; const nn: number[] = []; VertexData.ComputeNormals(dp, di, nn); dv.normals = nn;
        const dm2 = new Mesh(name, scene); dv.applyToMesh(dm2); dm2.isPickable = false; return dm2;
      };
      // ring path that hugs the ground at radius rad (used for the saved-ripple, rebuilt as it grows)
      const ringPath = (rad: number, lift: number): Vector3[] => { const pts: Vector3[] = []; for (let j = 0; j <= 48; j++) { const an = (j / 48) * Math.PI * 2, lx = rp.x + rad * Math.cos(an), lz = rp.z + rad * Math.sin(an); pts.push(new Vector3(OX + lx, gAt(lx, lz) + lift, OZ + lz)); } return pts; };
      const refl = drapedDisc('SunpoolRefl_' + rp.name, rp.r * 0.3, 0.05);
      const rm = new StandardMaterial('SunpoolRefl_mat_' + rp.name, scene);
      rm.disableLighting = true; rm.emissiveColor = new Color3(1.0, 0.95, 0.78); rm.alpha = 0; rm.backFaceCulling = false; refl.material = rm;
      // one pale ripple ring runs outward when Foto's place is saved, then a thin ring stays at the pool's rim. No light is added.
      const ripple = MeshBuilder.CreateTube('SunpoolRipple_' + rp.name, { path: ringPath(1, 0.05), radius: 0.035, tessellation: 6, updatable: true }, scene);
      ripple.isPickable = false; ripple.setEnabled(false);
      const setRipple = (rad: number) => { MeshBuilder.CreateTube('SunpoolRipple_' + rp.name, { path: ringPath(rad, 0.05), radius: 0.035, instance: ripple }); };
      // drape the flat cue rings onto the slope so they never sink into the uphill ground (visual only)
      const drape = (m: Mesh, lift: number) => {
        const pos = m.getVerticesData('position'); if (!pos) return;
        for (let i = 0; i < pos.length; i += 3) {
          const lx = rp.x + pos[i] * m.scaling.x, lz = rp.z + pos[i + 2] * m.scaling.z;
          pos[i + 1] += gAt(lx, lz) + lift - (y + 0.05);
        }
        m.updateVerticesData('position', pos); m.refreshBoundingInfo();
      };
      const pm = new StandardMaterial('SunpoolRipple_mat_' + rp.name, scene);
      pm.disableLighting = true; pm.emissiveColor = new Color3(1.0, 0.96, 0.84); pm.alpha = 0; ripple.material = pm;
      const rim = MeshBuilder.CreateTorus('SunpoolRim_' + rp.name, { diameter: rp.r * 2, thickness: 0.06, tessellation: 56 }, scene);
      rim.position.set(OX + rp.x, y + 0.05, OZ + rp.z); rim.isPickable = false;
      const km = new StandardMaterial('SunpoolRim_mat_' + rp.name, scene);
      km.disableLighting = true; km.emissiveColor = new Color3(1.0, 0.96, 0.84); km.alpha = 0; rim.material = km;
      drape(rim, 0.06);
      rim.setEnabled(false); // M4 fix2 (D1): the rigid bright rim ring read as a saucer edge; removed (material kept for the tick)
      // the disc is rotated x=PI/2, so its local +y is world +z and its local +z is world -y: drape along local z
      { const pos = disc.getVerticesData('position'); if (pos) {
          for (let i = 0; i < pos.length; i += 3) { const lx = rp.x + pos[i], lz = rp.z + pos[i + 1]; pos[i + 2] -= gAt(lx, lz) + 0.05 - (y + 0.04); }
          disc.updateVerticesData('position', pos); disc.refreshBoundingInfo(); } }
      // M3: the flat fan disc cut through the slope and read as a pale crescent from low cameras. Keep it (its position is
      // the checkpoint anchor) but hide it, and draw a fine polar-grid pool that follows the ground: a warm gold heart
      // fading to amber at the rim. Emissive only, no light, no collider, no shadow.
      disc.isVisible = false;
      {
        // M4 fix2 (D1): a feathered light-spring, not a hard oval. Every vertex sits at groundY(world x, z) + 0.03; alpha fades
        // smoothly from a warm translucent gold heart to 0 at the edge, so there is no edge line to read as a tilted disc.
        // Normal depth test, zOffset 0, rendering group 0, no depth write: anything standing on/near it (Foto) draws cleanly.
        const NR = 16, NA = 64, pos: number[] = [], col: number[] = [], idx: number[] = [], PR = 1.7;
        pos.push(OX + rp.x, gAt(rp.x, rp.z) + 0.035, OZ + rp.z); col.push(1.0, 0.88, 0.46, 0.78);
        for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
          const t = i / NR, wob = 1 + 0.07 * Math.sin(j * 0.39 * 3 + 1.3) + 0.04 * Math.sin(j * 0.39 * 7), rr = PR * t * wob;
          const an = (j / NA) * Math.PI * 2, lx = rp.x + rr * Math.cos(an), lz = rp.z + rr * Math.sin(an);
          pos.push(OX + lx, gAt(lx, lz) + 0.03, OZ + lz);
          const fa = Math.pow(1 - t, 1.6);
          col.push(1.0, 0.88 - 0.16 * t, 0.46 - 0.22 * t, 0.76 * fa);
        }
        for (let j = 0; j < NA; j++) idx.push(0, 1 + j, 1 + ((j + 1) % NA));
        for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
          const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
          idx.push(a0, b0, a1, a1, b0, b1);
        }
        const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
        const pool = new Mesh('SunpoolWater_' + rp.name, scene); vd.applyToMesh(pool);
        const pmat = new StandardMaterial('SunpoolWater_mat_' + rp.name, scene);
        pmat.disableLighting = true; pmat.emissiveColor = new Color3(1, 1, 1); pmat.backFaceCulling = false; pmat.zOffset = 0; pmat.disableDepthWrite = true;
        pool.useVertexColors = true; pool.hasVertexAlpha = true; pool.material = pmat; pool.isPickable = false; pool.receiveShadows = false; pool.renderingGroupId = 0;
        // mossy river stones seated into the slope around the spring (y = groundY - 0.08 + a little of their height), merged, no
        // collider, no shadow casting, not pickable. They replace the old continuous stone lip, which hovered on the downhill side.
        const stones: Mesh[] = [];
        for (let k = 0; k < 11; k++) {
          const an = k * 0.571 + 0.25 * Math.sin(k * 2.3), rr = PR + 0.12 + 0.18 * Math.sin(k * 1.7), sr = 0.16 + 0.07 * Math.sin(k * 3.1 + 0.5);
          const lx = rp.x + rr * Math.cos(an), lz = rp.z + rr * Math.sin(an);
          const st = MeshBuilder.CreateSphere('SunpoolStone_' + k, { diameter: sr * 2.1, segments: 10 }, scene);
          st.scaling.set(1.3, 0.46, 1.05); st.rotation.y = an;
          st.position.set(OX + lx, gAt(lx, lz) - 0.06 + sr * 0.42, OZ + lz);
          stones.push(st);
        }
        const sm = Mesh.MergeMeshes(stones, true, true);
        if (sm) {
          sm.name = 'SunpoolStones_' + rp.name; sm.isPickable = false; sm.receiveShadows = true;
          const smat = new StandardMaterial('SunpoolStones_mat_' + rp.name, scene);
          smat.diffuseColor = new Color3(0.27, 0.32, 0.22); smat.emissiveColor = new Color3(0.05, 0.07, 0.04); smat.specularColor = Color3.Black(); sm.material = smat;
          sm.freezeWorldMatrix();
        }
      }
      return { name: rp.name, pos: disc.position.clone(), r: rp.r, respawn: rp.respawn ?? ([0, 0] as Vec2Tuple), rest: true, refl, reflMat: rm, ripple, setRipple, rippleMat: pm, rimMat: km, saved: false };
    });
    // P6 sky-temple glimpse (r18): a distant, faint pale-white temple silhouette high in the sky beyond the crown (canon: white
    // temple, never violet). Visual only: no light, no collider, no shadow; fog off so distance does not wash it out.
    if ((L as any).skyTemple) {
      const st = (L as any).skyTemple;
      const grp = new TransformNode('SkyTemple', scene);
      const tm = new StandardMaterial('SkyTemple_mat', scene);
      tm.disableLighting = true; tm.fogEnabled = false; tm.emissiveColor = new Color3(st.color[0], st.color[1], st.color[2]); tm.alpha = st.alpha;
      const sz = st.size * 1.18;
      const body = MeshBuilder.CreateCylinder('SkyTemple_body', { diameterTop: sz * 0.55, diameterBottom: sz, height: sz * 0.34, tessellation: 4 }, scene);
      body.rotation.y = Math.PI / 4; body.parent = grp; body.material = tm;
      const spire = MeshBuilder.CreateCylinder('SkyTemple_spire', { diameterTop: 0, diameterBottom: sz * 0.44, height: sz * 0.72, tessellation: 4 }, scene);
      spire.rotation.y = Math.PI / 4; spire.position.y = sz * 0.52; spire.parent = grp; spire.material = tm;
      const isle = MeshBuilder.CreateCylinder('SkyTemple_isle', { diameterTop: sz * 1.18, diameterBottom: sz * 0.25, height: sz * 0.32, tessellation: 7 }, scene);
      isle.position.y = -sz * 0.32; isle.parent = grp; isle.material = tm;
      for (const m of [body, spire, isle]) { m.isPickable = false; m.receiveShadows = false; }
      grp.position.set(OX + st.x, st.y + 18, OZ + st.z);
      grp.rotation.y = Math.atan2(-st.x, -st.z);
    }
    w.goal = { x: OX + L.goal.x, y: gAt(L.goal.x, L.goal.z) + (L.goal.up ?? 0), z: OZ + L.goal.z, r: L.goal.r };
    // Gap/water volumes (the brook) are built once by attachV7 with their gap/water flags; re-adding them here as plain
    // solid boxes put a 1.85 m invisible wall across the brook that no jump could clear (Paul, v.18: stuck at the first fence).
    for (const b of L.colBoxes) { if (b.gap || b.water) continue; K.colBox(OX + b.x, gAt(b.x, b.z) + (b.y || 0), OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: b.occlude, surface: b.surface }); }
    // greybox buildings: walls + a thatch cap (solid; they cast shade like any building)
    // glass (the P2 greenhouse): passes sun, so it is a non-occluding, non-shadow-casting pale pane box with a glass ridge
    const mGlass = new StandardMaterial('VillageGlass_mat', scene);
    mGlass.diffuseColor = new Color3(0.78, 0.95, 0.88); mGlass.emissiveColor = new Color3(0.18, 0.26, 0.22); mGlass.specularColor = new Color3(0.9, 0.95, 0.9); mGlass.alpha = 0.32; mGlass.backFaceCulling = false;
    for (const b of L.groundBoxes) {
      const y = gAt(b.x, b.z);
      if (b.surface === 'glass') {
        K.colBox(OX + b.x, y, OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: false, surface: 'glass' });
        const gb = MeshBuilder.CreateBox('VillageGlass_' + b.id, { width: b.w, height: b.h, depth: b.d }, scene);
        gb.position.set(OX + b.x, y + b.h / 2, OZ + b.z); gb.material = mGlass; gb.isPickable = false;
        const ridge = MeshBuilder.CreateCylinder('VillageGlassRidge_' + b.id, { diameter: b.w * 0.9, height: b.d, tessellation: 3 }, scene);
        ridge.rotation.x = Math.PI / 2; ridge.position.set(OX + b.x, y + b.h + b.w * 0.2, OZ + b.z); ridge.material = mGlass; ridge.isPickable = false;
        continue;
      }
      vbox('VillageBox_' + b.id, OX + b.x, y, OZ + b.z, b.w, b.h, b.d, /Trunk/.test(b.id) ? mTrunk : /^rootTerrace/.test(b.id) ? mTerrace : mWall, b.yaw, { surface: b.surface, occlude: b.occlude !== false });
      if (!/Trunk|bellTower|rowHouses|orchardWall|^rootTerrace|^(mill|cottageA|cottageB|stallW|stallE)$/.test(b.id)) { // cycle 1: these five get gabled roofs (village-overhaul.ts) // Phase C: no pyramid caps on the Great Tree terraces (plank decks + mossy knots read instead) // Weaver's Row blocks get no cone roof (a 60 m cone would cover the lane)
        const roof = MeshBuilder.CreateCylinder('VillageRoof_' + b.id, { diameterTop: 0, diameterBottom: Math.max(b.w, b.d) * 1.25, height: 2.2, tessellation: 4 }, scene);
        roof.position.set(OX + b.x, y + b.h + 1.1, OZ + b.z); roof.rotation.y = Math.PI / 4; roof.material = /^rootTerrace/.test(b.id) ? mTerraceCap : mThatch;
        K.addShadowCaster?.(roof, false);
      }
    }
    // great tree canopy (glimpse of the climb) + scattered orchard trees (cone + trunk)
    // Phase C: the Great Tree crown is ~48 overlapping lumpy foliage puffs inside the old 40 m envelope (one merged mesh),
    // not a single flat olive ellipsoid, so the skyline reads as layered leaf masses catching the sun.
    {
      // centred over the real trunk (the old oval floated 50 m south of it); the Canopy Crown -> sky-temple sightline stays clear
      const gtb = (L.groundBoxes ?? []).find((b: any) => b.id === 'greatTreeTrunk') as any, gcx = gtb ? gtb.x : 0, gcz = gtb ? gtb.z : 343;
      const cy = gAt(gcx, gcz) + (gtb ? gtb.h : 9) + 13, puffs: Mesh[] = []; let cs = 7;
      const crownB = (L.groundBoxes ?? []).find((b: any) => b.id === 'rootTerrace8') as any, st = (L as any).skyTemple;
      const eye = crownB ? new Vector3(crownB.x, gAt(crownB.x, crownB.z) + crownB.h + 1.2, crownB.z) : null;
      const sDir = eye && st ? new Vector3(st.x - eye.x, st.y - eye.y, st.z - eye.z).normalize() : null;
      const blocks = (x: number, y: number, z: number, r: number) => {
        if (crownB && Math.hypot(x - crownB.x, z - crownB.z) < 4.2 + r) return true;
        if (eye && sDir) { const vx = x - eye.x, vy = y - eye.y, vz = z - eye.z, al = vx * sDir.x + vy * sDir.y + vz * sDir.z; if (al > 0) { const px = vx - sDir.x * al, py = vy - sDir.y * al, pz = vz - sDir.z * al; if (Math.hypot(px, py, pz) < r + 2 + al * 0.35) return true; } }
        return false;
      };
      const cr = () => { cs = (cs * 1664525 + 1013904223) >>> 0; return cs / 4294967296; };
      for (let i = 0; i < 104; i++) {
        // cycle 1: 64 crown puffs + 40 outer skirt puffs (r 14-20 m, hanging lower) so the layered canopy reads on approach;
        // the skirt stays outside the climb camera's orbit and every puff still clears the crown + sky-temple sightline
        const sk = i >= 64, a = i * 2.399 + cr() * 0.4, u = sk ? 0.75 + 0.25 * cr() : 0.2 + 0.8 * Math.sqrt(cr()), rx = (sk ? 20 : 16) * u, h = sk ? -5 - cr() * 2 : (cr() - 0.3) * 9 * (1.1 - u * 0.5), rr = sk ? 2.4 + cr() * 1.2 : 3.0 + cr() * 3.4;
        if (sk && rx < 15) continue;
        const px0 = gcx + Math.cos(a) * rx, pz0 = gcz + Math.sin(a) * rx;
        if (blocks(px0, cy + h, pz0, rr)) continue;
        const p = MeshBuilder.CreateIcoSphere('GTPuff' + i, { radius: rr, subdivisions: 3, flat: false, updatable: true }, scene);
        const pv = p.getVerticesData('position')!, ph = cr() * 9;
        for (let j = 0; j < pv.length; j += 3) { const f = 1 + 0.12 * Math.sin(pv[j] / rr * 3 + ph) * Math.sin(pv[j + 1] / rr * 2.6 + ph) * Math.sin(pv[j + 2] / rr * 3.2 + ph); pv[j] *= f; pv[j + 1] *= f; pv[j + 2] *= f; }
        const pn: number[] = []; for (let j = 0; j < pv.length; j += 3) { const l = Math.hypot(pv[j], pv[j + 1], pv[j + 2]) || 1; pn.push(pv[j] / l, pv[j + 1] / l, pv[j + 2] / l); } // soft radial normals (icosphere corners are unshared) p.setVerticesData('position', pv); p.setVerticesData('normal', pn);
        { const pc: number[] = [], up = Math.min(1, Math.max(0, (h + 6) / 12)); // puff height in the crown -> warmer, lighter
          for (let j = 0; j < pv.length; j += 3) { const ny = pn[j + 1], tt = Math.min(1, Math.max(0, 0.5 + 0.45 * ny + 0.35 * (up - 0.5))), jit = 0.94 + 0.12 * cr();
            pc.push((0.13 + 0.42 * tt * tt) * jit, (0.3 + 0.36 * tt) * jit, (0.15 + 0.03 * tt) * jit, 1); }
          p.setVerticesData('color', pc); }
        p.position.set(OX + px0, cy + h, OZ + pz0); p.scaling.y = 0.7; p.rotation.y = cr() * 6.28;
        puffs.push(p);
      }
      const canopy = Mesh.MergeMeshes(puffs, true, true);
      if (canopy) { canopy.name = 'GreatTree_Canopy'; { const cm = new StandardMaterial('GreatTree_CanopyMat', scene); cm.diffuseColor = new Color3(0.95, 0.95, 0.85); cm.specularColor = Color3.Black(); cm.emissiveColor = new Color3(0.05, 0.11, 0.06); canopy.material = cm; canopy.useVertexColors = true; } canopy.isPickable = false; canopy.receiveShadows = false; /* no self-shadow acne on the big leaf masses; it still casts */ canopy.freezeWorldMatrix(); }
    }
    // Phase C: scattered village trees are Level 1's sculpted oaks (2 instanced draw calls) around the unchanged trunk colliders
    const trees: [number, number][] = [[18, 60], [22, 84], [-24, 140], [24, 160], [-22, 180], [-14, 268], [16, 270]];
    const oakList: FloraPlacement[] = [];
    for (const [x, z] of trees) {
      const y = gAt(x, z);
      vbox('VillageTrunk_' + x + '_' + z, OX + x, y, OZ + z, 0.8, 3, 0.8, mTrunk);
      oakList.push({ x: OX + x, y: y - 0.25, z: OZ + z, yaw: (x * 7 + z) % 6.28, s: 1.0 });
    }
    // the Hush Lamp: a dark post that went out (no light, no ring, not a checkpoint)
    // P1 dressing (visual only: no colliders, no shadow casters; the gameplay bands are the millSail movers in level.json)
    // mill sails turning on the mill's south face
    const mY = gAt(-20, 92);
    const hub = new TransformNode('MillSailHub', scene);
    hub.position.set(OX - 20, mY + 7.2, OZ + 92 - 3.3);
    const mSail = mk('MillSail', '#e9dcc0', 0.25);
    for (let k = 0; k < 4; k++) {
      const arm = new TransformNode('MillSailArm_' + k, scene);
      arm.parent = hub; arm.rotation.z = (k * Math.PI) / 2;
      const blade = MeshBuilder.CreateBox('MillSail_' + k, { width: 1.1, height: 6.2, depth: 0.12 }, scene);
      blade.parent = arm; blade.position.y = 3.4; blade.material = mSail; blade.isPickable = false;
    }
    scene.onBeforeRenderObservable.add(() => { hub.rotation.z -= 0.9 * (scene.getEngine().getDeltaTime() / 1000); });
    // the laundry-line sun pocket (z 76-82): posts, lines and pale sheets on both sides of the path
    const mSheet = mk('LaundrySheet', '#f6f1e7', 0.4);
    const laundryPost: Mesh[] = [], laundrySheet: Mesh[] = [];
    for (const sx of [-3.4, 3.4]) {
      for (const pz of [76, 82]) {
        const lp = MeshBuilder.CreateCylinder('LaundryPost', { diameter: 0.12, height: 2.7, tessellation: 6 }, scene);
        lp.position.set(OX + sx, gAt(sx, pz) + 1.35, OZ + pz); lp.material = mPost; lp.isPickable = false; laundryPost.push(lp);
      }
      const line = MeshBuilder.CreateBox('LaundryLine', { width: 0.03, height: 0.03, depth: 6 }, scene);
      line.position.set(OX + sx, gAt(sx, 79) + 2.6, OZ + 79); line.material = mPost; line.isPickable = false; laundryPost.push(line);
      for (const sz of [77.2, 79, 80.8]) {
        const sh = MeshBuilder.CreateBox('LaundrySheet', { width: 0.04, height: 1.1, depth: 1.3 }, scene);
        sh.position.set(OX + sx, gAt(sx, sz) + 2.0, OZ + sz); sh.material = mSheet; sh.isPickable = false; laundrySheet.push(sh);
      }
    }
    // M4 perf: static, never cast or collide -> one mesh per material
    mergeStatic(laundryPost, 'LaundryRig_all', mPost);
    mergeStatic(laundrySheet, 'LaundrySheet_all', mSheet);
    {
      const hx = OX + HUSH_LAMP[0], hz = OZ + HUSH_LAMP[1], hy = gAt(HUSH_LAMP[0], HUSH_LAMP[1]);
      const mAsh = new StandardMaterial('HushLamp_Ash', scene);
      mAsh.diffuseColor = new Color3(0.24, 0.24, 0.25); mAsh.emissiveColor = Color3.Black(); mAsh.specularColor = Color3.Black();
      const mSoot = new StandardMaterial('HushLamp_Soot', scene);
      mSoot.diffuseColor = new Color3(0.08, 0.08, 0.09); mSoot.emissiveColor = Color3.Black(); mSoot.specularColor = Color3.Black();
      const mPlinth = new StandardMaterial('HushLamp_Plinth', scene);
      mPlinth.diffuseColor = new Color3(0.50, 0.49, 0.47); mPlinth.emissiveColor = new Color3(0.06, 0.06, 0.06); mPlinth.specularColor = Color3.Black();
      // Stepped octagonal weathered stone memorial plinth around post base
      const pl1 = MeshBuilder.CreateCylinder('HushLamp_Plinth1', { diameter: 1.35, height: 0.16, tessellation: 8 }, scene);
      pl1.position.set(hx, hy + 0.08, hz); pl1.material = mPlinth; pl1.isPickable = false; pl1.receiveShadows = true;
      const pl2 = MeshBuilder.CreateCylinder('HushLamp_Plinth2', { diameter: 0.92, height: 0.18, tessellation: 8 }, scene);
      pl2.position.set(hx, hy + 0.24, hz); pl2.material = mPlinth; pl2.isPickable = false; pl2.receiveShadows = true;
      // Cold wrought-iron post + collars
      const post = MeshBuilder.CreateCylinder('HushLamp_Post', { diameterBottom: 0.30, diameterTop: 0.20, height: 3.45, tessellation: 8 }, scene);
      post.position.set(hx, hy + 1.85, hz); post.material = mPost; post.isPickable = false;
      const pan = MeshBuilder.CreateCylinder('HushLamp_Pan', { diameterBottom: 0.34, diameterTop: 0.68, height: 0.16, tessellation: 6 }, scene);
      pan.position.set(hx, hy + 3.55, hz); pan.material = mPost; pan.isPickable = false;
      // Cold ash mound & blackened extinguished wick stub inside open lantern frame (strictly dark, zero glow)
      const ash = MeshBuilder.CreateCylinder('HushLamp_AshMound', { diameterBottom: 0.42, diameterTop: 0.24, height: 0.10, tessellation: 8 }, scene);
      ash.position.set(hx, hy + 3.66, hz); ash.material = mAsh; ash.isPickable = false;
      const wick = MeshBuilder.CreateCylinder('HushLamp_Wick', { diameter: 0.06, height: 0.22, tessellation: 6 }, scene);
      wick.position.set(hx, hy + 3.78, hz); wick.rotation.z = 0.22; wick.material = mSoot; wick.isPickable = false;
      // 4 wrought-iron corner cage bars + dark soot-stained pyramid hood & finial
      for (const [bx, bz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
        const bar = MeshBuilder.CreateBox('HushLamp_Bar', { width: 0.055, height: 0.62, depth: 0.055 }, scene);
        bar.position.set(hx + bx, hy + 3.92, hz + bz); bar.material = mPost; bar.isPickable = false;
      }
      const hood = MeshBuilder.CreateCylinder('HushLamp_Hood', { diameterBottom: 0.82, diameterTop: 0.10, height: 0.42, tessellation: 4 }, scene);
      hood.rotation.y = Math.PI / 4; hood.position.set(hx, hy + 4.42, hz); hood.material = mSoot; hood.isPickable = false;
      const fin = MeshBuilder.CreateCylinder('HushLamp_Finial', { diameterBottom: 0.12, diameterTop: 0.02, height: 0.26, tessellation: 6 }, scene);
      fin.position.set(hx, hy + 4.72, hz); fin.material = mPost; fin.isPickable = false;
    }
    // creatures (silent, flavour only: not colliders, not in the solver)
    const crit: Record<'live' | 'dark', Mesh[]> = { live: [], dark: [] };
    villageCreatures(L.lamps).forEach((c, i) => {
      const m = creatureMesh(scene, (c.kind === 'live' ? 'Creature_Live_' : 'Creature_Dark_') + i, c.kind === 'live' ? mLive : mDark, c.kind === 'dark');
      m.position.set(OX + c.x, gAt(c.x, c.z) + (c.kind === 'live' ? 0.22 : 0.14), OZ + c.z);
      m.rotation.y = c.yaw;
      crit[c.kind === 'live' ? 'live' : 'dark'].push(m, ...(m.getChildMeshes(true) as Mesh[]));
    });
    // M4 perf: the creatures never move, cast or collide, so bake each kind into one static mesh (~85 fewer draw calls in view)
    mergeStatic(crit.live, 'Creature_Live_all', mLive);
    mergeStatic(crit.dark, 'Creature_Dark_all', mDark);
    // M3 pass 1 hero architecture: visual-only dressing on the greybox buildings (no colliders, no shadow casters, merged)
    buildVillageArt(scene, OX, OZ, gAt, (L.groundBoxes ?? []) as ArtBox[]);
    // M3 pass 2 organic environment: Great Tree, trees, undergrowth, lanes, Hush plaza (visual only; no colliders/casters/lights)
    {
      const seals: [number, number][] = [];
      const bushList: FloraPlacement[] = [];
      for (const t of L.trials as any[]) for (const s of [...(t.sunSeals ?? []), ...(t.receptors ?? []), ...(t.mirrors ?? [])]) seals.push([s.lx, s.lz]);
      const rp0 = (L.restPoints ?? [])[0];
      buildVillageNature(scene, { OX, OZ, gAt, boxes: (L.groundBoxes ?? []) as NatureBox[], lamps: L.lamps, hush: HUSH_LAMP, seals,
        sunpool: rp0 ? { x: rp0.x, z: rp0.z, r: rp0.r } : { x: 16, z: 332.5, r: 1.8 }, skyTemple: (L as any).skyTemple, oaks: oakList, bushes: bushList });
      const q = K.quality === 'high' ? 'high' : 'low';
      const m0 = scene.meshes.length;
      buildOakTreeInstances(scene, oakList, { quality: q, addShadowCaster: K.addShadowCaster });
      buildPinkBushInstances(scene, bushList, { quality: q, addShadowCaster: K.addShadowCaster });
      // Phase C: the village has no IBL environment, so Level 1's PBR foliage would render as dark faceted shells; give the
      // instanced oaks/bushes a vertex-colour lit material tuned to the village key (same geometry, instances and casters)
      if (!scene.environmentTexture) {
        const swap = new Map<any, StandardMaterial>();
        for (const m of scene.meshes.slice(m0)) {
          const pm = m.material as any; if (!pm || !(pm instanceof PBRMaterial)) continue;
          let sm = swap.get(pm);
          if (!sm) {
            sm = new StandardMaterial(pm.name + '_village', scene); const a = (pm.albedoColor as Color3) ?? Color3.White();
            sm.diffuseColor = a.scale(0.95); sm.emissiveColor = a.scale(0.3); sm.specularColor = Color3.Black(); sm.backFaceCulling = pm.backFaceCulling;
            if (pm.albedoTexture) sm.diffuseTexture = pm.albedoTexture; swap.set(pm, sm);
          }
          m.material = sm;
        }
      }
    }
    // Phase D.2 (P0, Paul's phone test): the old z <= 66 filter kept (30,66) and (-30,66) side by side, so the fence ran (and its
    // collider stood) straight across the cobble lane just behind the opened Pasture Gate. The meadow fence is now an explicit
    // open chain in the same winding: it starts and ends at the lane mouth (x = +-12 .. +-30 on z = 66) and never crosses it.
    // The spawn end uses a 1 cm dip so fenceChains sees no zMin edge and keeps the back fence as one open run.
    // Priority #2: Connect the north meadow fence directly to BOTH Pasture Gate stone pillars (z=62, x=+-2.35)
    // and extend out to the valley slopes (x=+-30) with zero fence crossing the |x|<2.35 cobblestone opening.
    buildL1Fence(K, w, [[-2.35, 62], [-12, 62], [-12, 56], [-10, 56], [-10, 34], [-12, 34], [-12, 0], [0, -0.01], [12, 0], [12, 34], [10, 34], [10, 56], [12, 56], [12, 62], [2.35, 62]], { OX, OZ }, gAt);
    buildL1Fence(K, w, [[-30, 62], [-12, 62]], { OX, OZ }, gAt);
    buildL1Fence(K, w, [[12, 62], [30, 62]], { OX, OZ }, gAt);
    // Priority #1: Solid walkable wooden footbridge deck colliders (z=34.2..39.8, smooth step <= 0.14m) + solid stone side parapets
    for (let i = 0; i < 6; i++) {
      const za = 34.2 + (5.6 * i) / 6, zb = 34.2 + (5.6 * (i + 1)) / 6, zc = (za + zb) * 0.5;
      const topY = footbridgeDeckY(zc, gAt);
      K.colBox(OX, topY - 0.6, OZ + zc, 3.65, 0.6, (zb - za) + 0.08, 0, { occlude: false, surface: 'wood' });
    }
    for (const sx of [-2.05, 2.05]) {
      const baseY = gAt(sx, 37) - 0.5;
      const topY = footbridgeDeckY(37, gAt) + 1.05;
      K.colBox(OX + sx, baseY, OZ + 37, 0.54, topY - baseY, 5.7, 0, { occlude: false, surface: 'stone' });
    }
    // Priority #2: Solid colliders for all ground gate flanking walls (so Foto cannot clip through gate flank walls)
    for (const gf of GATE_FLANK_RUNS) {
      for (const [xa, xb] of gf.segs) {
        const xc = (xa + xb) * 0.5, len = xb - xa;
        const gy = Math.min(gAt(xa, gf.z), gAt(xb, gf.z), gAt(xc, gf.z)) - 0.6;
        const top = Math.max(gAt(xa, gf.z), gAt(xb, gf.z), gAt(xc, gf.z)) + 2.2;
        K.colBox(OX + xc, gy, OZ + gf.z, len, top - gy, 0.64, 0, { occlude: false, surface: 'stone' });
      }
    }
    // Phase A: fences, hedges, bushes, trees, planks and rocks cast visible ground shadows (visual only: gameplay shade
    // comes from the occluder list, which is unchanged). Lamp rings stay shadow-free via the lamp no-shadow material plugin.
    if (K.addShadowCaster) for (const m of scene.meshes) {
      if (/^(L1FencePost|L1FenceRail)/.test(m.name) || /^VillageNature_(bark|barkDeep|barkMoss|leaf|cypress|orchardLeaf|plank|rock|moss)/.test(m.name)) K.addShadowCaster(m, false);
    }
    texturizeVillage(K, scene);

    w.inter = w.inter || [];
    w._gateCues = [];
    const TRIALS = structuredClone(L.trials).map(({ logic: _logic, ...t }) => t) as PuzzleTrialSpec[];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, TRIALS);
    // Overhaul cycle 1: gabled roofs, Weaver's Row bays, carved stone arches + stone-and-timber shrines (visual only)
    buildVillageOverhaul(scene, K, OX, OZ, gAt, (L.groundBoxes ?? []) as OHBox[]);
    (w as any)._skin = createVillageSkinMats(scene);
    texturizeVillage(K, scene);
    { const T = vtexCache.get(scene)!; (w as any)._sailTex = [T.cloth, T.planks]; }
    if (typeof document !== 'undefined') document.body?.classList.add('lvl-village');
    prewarmVillage(scene);
    prewarmSkins(scene, (w as any)._skin);
    const navCtx = { OX, OZ, gAt, ter };
    w._gateBarriers = buildGateBarriers(K, L.gates, L.gateBarrier, navCtx);
    w.nav = buildNav(L.navigation, L.gates, navCtx);
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    void VILLAGE_SPEC;
  },
  reset(w: WorldInstance, K: EngineKit) {
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    if (w._gateCues) w._gateCues.length = 0;
    if (w.puzzles) w.puzzles.reset();
    // Cycle 2: run one-shot visual dressing (clouds, sails, ivy curtains, Great Bough, initial shadow fill & skin swap)
    // inside enterWorld BEFORE gameplay starts, eliminating t=0..1.33s post-Play spawn hitches.
    const ww = w as any;
    if (!ww._rtPrewarmed) {
      ww._rtPrewarmed = true;
      if (!w._villageClouds && w.v7 && w.v7.movers) { w._villageClouds = true; sculptVillageClouds(K, w); brightenVillageClouds(K.scene, K, w); }
      try { villageLookC(K, w, 0, true); } catch (e) { console.warn('village prewarm lookC', e); }
      try { villageShadowFill(K, w, 0); } catch (e) { console.warn('village prewarm fill', e); }
      prewarmVillage(K.scene);
    }
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.puzzles ? w.puzzles.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number) {
    if (!w._villageClouds && w.v7 && w.v7.movers) { w._villageClouds = true; sculptVillageClouds(K, w); brightenVillageClouds(K.scene, K, w); }
    try { villageLookC(K, w, t); } catch (e) { (w as any)._lookT = 1e9; console.warn('village lookC', e); }
    try { villageShadowFill(K, w, t); } catch (e) { (w as any)._fillT = 1e9; (w as any)._boughDressed = true; console.warn('village fill', e); } // never let dressing stall the loop
    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.restPoints) {
      // sunpool cue: before it is saved, a faint shimmer that breathes; once saved, Foto's pale reflection blooms and stays
      for (const rp of w.restPoints as any[]) {
        if (!rp.reflMat) continue;
        if (rp.saved) {
          rp.bloom = Math.min(1, (rp.bloom ?? 0) + dt / 1.2); rp.reflMat.alpha = 0.34 * rp.bloom; // draped disc: fade only, no flat rescale
          if (rp.ripple) {
            rp.rippleT = (rp.rippleT ?? 0) + dt;
            const u = Math.min(1, rp.rippleT / 1.6); const rad = 0.15 + (rp.r - 0.15) * u;
            rp.ripple.setEnabled(u < 1); if (u < 1) rp.setRipple(rad); rp.rippleMat.alpha = 0.75 * (1 - u);
            rp.rimMat.alpha = 0.55 * rp.bloom;
          }
        } else rp.reflMat.alpha = 0.06 + 0.04 * Math.sin((t || 0) * 1.7);
      }
    }
    if (w.puzzles) {
      const antiShade = w.v7 && w.v7.antiSun ? w.v7.antiSun.shade : 0;
      w.puzzles.tick(dt, K.animT || t || 0, K.sunExposure, antiShade, t < (w.day || 160));
    }
  },
};

// ---------------------------------------------------------------- Phase B: textured ground + architecture
// Every greybox/art StandardMaterial gets a shared world-space triplanar texture (albedo + derivative bump) and a much
// lower self-glow, so walls, lanes, roofs and ground read as plaster, cobble, tile, timber and grass and keep the dark
// Phase A shadows. Shared textures (8 canvas + 4 Level 1 dream maps) and unchanged meshes: no draw-call growth.
type VTex = ReturnType<typeof createVillageTextures>;
const vtexCache = new WeakMap<Scene, VTex>();
function texturizeVillage(K: EngineKit, scene: Scene): void {
  let T = vtexCache.get(scene);
  if (!T) { T = createVillageTextures(scene); vtexCache.set(scene, T); }
  const grass = K.dreamTex('grass'), bark = K.dreamTex('bark'), moss = K.dreamTex('moss_soil'), rock = K.dreamTex('stone');
  // [name test, texture, metres per tile, bump, mix, neutral tint (null keeps the material colour), emissive scale]
  const rules: [RegExp, any, number, number, number, [number, number, number] | null, number, number?][] = [
    [/^VillageGround_mat$/, grass, 6.0, 0.25, 0.5, null, 0.6],
    [/^VillageNature_cobble$/, T.cobble, 2.4, 1.4, 1, [0.95, 0.92, 0.86], 0.4],
    [/^(VillageNature_flags|.*[Ff]lag.*_mat|.*[Pp]laza.*_mat)$/, T.flags, 3.0, 1.2, 1, [0.92, 0.92, 0.88], 0.4],
    [/^VillageGrey_Wall$/, T.plaster, 6.0, 0.5, 1, [1, 0.98, 0.94], 0.4, 0.22],
    [/^VillageGrey_Thatch$/, T.tiles, 2.6, 1.2, 1, [0.95, 0.9, 0.86], 0.2],
    [/^VillageGrey_Terrace$/, bark, 2.2, 1.0, 1, [0.82, 0.74, 0.66], 0.7, 0.12],
    [/^VillageGrey_Trunk$/, bark, 2.0, 1.0, 1, [0.8, 0.75, 0.7], 0.5],
    [/^VillageGrey_TerraceCap$/, moss, 2.5, 0.9, 1, null, 0.5],
    [/^VillageArt_(stone|slate)$/, T.masonry, 2.2, 1.2, 1, [0.95, 0.93, 0.9], 0.25],
    [/^VillageArt_(plaster2|plaster3)$/, T.plaster, 5.2, 0.5, 1, [1, 0.97, 0.93], 0.25],
    [/^VillageArt_trim$/, T.masonry, 1.6, 0.8, 0.6, null, 0.3],
    [/^VillageArt_(timber|door|rope)$/, T.planks, 1.4, 1.0, 1, [0.85, 0.8, 0.75], 0.3],
    [/^VillageArt_(shutter|shutterB)$/, T.planks, 1.2, 1.0, 0.55, null, 0.3],
    [/^VillageArt_(clothA|clothB)$/, T.cloth, 2.0, 0.4, 1, [1, 1, 1], 0.35],
    [/^VillageArt_(iron|bronze|glassDark)$/, T.iron, 1.0, 0.6, 0.7, null, 0.4],
    [/^VillageNature_(bark|barkDeep|barkMoss)$/, bark, 1.6, 1.0, 0.85, null, 0.8, 0.22],
    [/^VillageNature_trunkBark$/, bark, 2.4, 1.25, 0.55, null, 0.9, 0.26],
    // cycle 1 dressing + the village skin for the puzzle kit
    [/^VillageOH_stone$/, T.masonry, 2.0, 1.3, 1, [0.86, 0.82, 0.76], 0.3, 0.16],
    [/^VillageOH_carved$/, T.masonry, 1.3, 1.2, 1, [0.98, 0.94, 0.86], 0.32, 0.16],
    [/^VillageOH_moss$/, moss, 1.2, 0.9, 1, null, 0.6],
    [/^VillageOH_(timber|sign|signB)$/, T.planks, 1.3, 1.0, 0.9, null, 0.35, 0.14],
    [/^VillageOH_tile$/, T.tiles, 2.2, 1.2, 1, [0.97, 0.9, 0.86], 0.25],
    [/^VillageOH_plaster[A-E]$/, T.plaster, 5.0, 0.5, 0.85, null, 0.35, 0.2],
    [/^VillageOH_iron$/, T.iron, 1.0, 0.6, 0.7, null, 0.4],
    [/^VillageOH_(shutter|shutterB|door)$/, T.planks, 1.2, 1.0, 0.55, null, 0.3],
    [/^VillageSkin_(carved|stone)$/, T.masonry, 1.2, 1.2, 1, null, 0.45, 0.16],
    [/^VillageSkin_bronze$/, T.iron, 0.8, 0.7, 0.45, null, 0.5],
    [/^VillageSkin_timber$/, T.planks, 1.0, 1.0, 1, null, 0.45, 0.14],
    [/^VillageSkin_slate$/, T.tiles, 1.2, 1.1, 1, null, 0.45],
    [/^VillageNature_plank$/, T.planks, 1.2, 1.0, 1, [0.85, 0.8, 0.75], 0.4],
    [/^VillageNature_rock$/, rock, 1.5, 1.2, 1, null, 0.4],
    [/^HushLampPost$/, T.iron, 1.0, 0.6, 0.8, null, 0.6],
    [/^SunpoolStones_mat_/, rock, 0.8, 1.0, 0.8, null, 1],
    [/^(LaundrySheet|MillSail)/, T.linen, 3.0, 0.3, 1, [1, 0.98, 0.94], 0.9],
    [/^VillageNature_kerb$/, T.masonry, 1.4, 1.0, 1, [0.9, 0.9, 0.86], 0.4],
    [/^VillageNature_rope$/, T.planks, 0.8, 0.6, 0.5, null, 0.6],
    [/^(VillageNature_(hedge|leafA|leafB|leafC|cypress|orchardLeaf)|VillageGrey_Tree)$/, grass, 1.6, 0.8, 0.55, null, 0.6],
  ];
  for (const m of scene.materials) {
    if (!(m instanceof StandardMaterial) || (m as any)._lumenTri) continue;
    const r = rules.find((x) => x[0].test(m.name));
    if (!r) continue;
    const [re, tex, metres, bump, mix, tint, eScale, fill0] = r;
    // Phase C: soft sky/bounce fill on vertical walls only (shaded faces stop reading pitch-black; ground shadows untouched)
    const fill = fill0 ?? (/Wall|plaster|stone|slate|timber|door|shutter|trim/.test(re.source) ? 0.16 : 0);
    (m as any)._lumenTri = new TriplanarPlugin(m, tex, { scale: 1 / metres, bump, mix, fill });
    if (tint) m.diffuseColor = new Color3(tint[0], tint[1], tint[2]);
    m.emissiveColor = m.emissiveColor.scale(eScale);
  }
}

// Phase C: swap the flat grey cloud blobs for Level 1's sculpted multi-puff cumulus (same thin instances, so the drift
// motion and the gameplay shade puffs are untouched; the soft luminous material lifts their undersides).
function sculptVillageClouds(K: EngineKit, w: WorldInstance): void {
  const ims = new Set<Mesh>((w.v7?.movers || []).filter((m: any) => m.cloudInst && m.cloudInst.im).map((m: any) => m.cloudInst.im));
  for (const im of ims) {
    if ((im.metadata && im.metadata.artNode) || (im as any).userData?.artNode) continue;
    const old = im.material as PBRMaterial | null;
    cloudGeo(K, { sy: 0.35, puffs: 6, quality: K.quality }).applyToMesh(im, false);
    im.useVertexColors = true;
    const cm = new PBRMaterial('VillageCloudMat', K.scene);
    cm.albedoColor = new Color3(1, 0.99, 0.97); cm.roughness = 1; cm.metallic = 0; cm.metallicF0Factor = 0.05;
    cm.emissiveColor = old?.emissiveColor ? old.emissiveColor.clone().add(new Color3(0.12, 0.12, 0.13)) : new Color3(0.55, 0.57, 0.62);
    cm.emissiveIntensity = Math.max(0.35, old?.emissiveIntensity ?? 0.35);
    im.material = cm;
  }
}

// Phase C.2: bounced shadow-side fill so backlit bark, stone walls and foliage never read as pitch-black. Only the materials
// of vertical/organic pieces are lifted; ground, cobble, flagstone, lanes, water, sky, lamps and Foto are excluded, so the
// crisp dark Phase A ground shadows are untouched. Runs every ~1 s so late-loading GLB oaks/bushes are caught too.
const GROUNDISH = /ground|terrain|cobble|flag|lane|path|road|grass|meadow|turf|sunpool|water|sky|cloud|foto|lamp|glow|ring|halo|ripple|refl|hush|shadow|decal|lantern|window|seal/i;
function villageShadowFill(K: EngineKit, w: WorldInstance, t: number): void {
  const s = K.scene, ww = w as any;
  /* hemi.groundColor is managed per-frame by villageShadowFloor(K, antiShade) */
  // gentle golden shimmer on the sunpool water (no light, so the 8-light cap holds)
  const sh = 0.5 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1.1);
  for (const m of s.materials) if (/^Sunpool(Refl|Water|Glow)_mat_/.test(m.name)) { const sm = m as StandardMaterial; const base: Color3 = (sm as any)._spBase ??= sm.emissiveColor.clone(); const k = 0.9 + 0.22 * sh; sm.emissiveColor.set(Math.min(1.25, base.r * k * 1.04), Math.min(1.2, base.g * k * 0.95), Math.min(1, base.b * k * 0.72)); } // warm golden-amber water glow
  if (ww._fillT !== undefined && t - ww._fillT < 1) return; ww._fillT = t;
  const done: Set<any> = ww._fillDone ??= new Set();
  const lift = (c: Color3 | undefined, f: Color3) => { if (!c) return; c.r = Math.max(c.r, f.r); c.g = Math.max(c.g, f.g); c.b = Math.max(c.b, f.b); };
  const BARK = new Color3(0.24, 0.15, 0.08), STONE = new Color3(0.17, 0.18, 0.21), LEAF = new Color3(0.05, 0.14, 0.08);
  for (const m of s.meshes) {
    const mat = m.material as any; if (!mat || done.has(mat)) continue;
    const id = m.name + ' ' + mat.name; if (GROUNDISH.test(id)) continue;
    const cls = /bark|trunk|terrace|root|bough|timber|beam|plank|wood|fence|post/i.test(id) ? BARK
      : /leaf|leaves|tree|canopy|cypress|orchard|hedge|bush|flower|moss|vine|ivy/i.test(id) ? LEAF
      : /wall|stone|rock|slate|plaster|house|cottage|tower|chimney|arch|pillar|well|retain|kerb|mill|church|bell/i.test(id) ? STONE : null;
    done.add(mat); if (!cls) continue;
    if (mat instanceof PBRMaterial) { mat.metallicF0Factor = 0; mat.specularIntensity = 0; lift(mat.emissiveColor, cls.scale(cls === LEAF ? 1.3 : 1)); if (cls === LEAF) mat.albedoColor = mat.albedoColor.multiply(new Color3(0.95, 1.05, 0.85)); }
    else if (mat instanceof StandardMaterial) { mat.specularColor = Color3.Black(); lift(mat.emissiveColor, cls); }
  }
  // floating shade gates (gameplay movers) read as hanging ivy curtains instead of bare mossy panels (visual only)
  if (!ww._gatesDressed) { ww._gatesDressed = true;
    for (const gn of ['mover_canopyGate']) {
      const g = s.getMeshByName(gn) as Mesh | null; if (!g || !g.getTotalVertices()) continue;
      g.computeWorldMatrix(true); const bi = g.getBoundingInfo().boundingBox, ex = bi.extendSize, sc = g.scaling;
      const hx = ex.x * Math.abs(sc.x), hy = ex.y * Math.abs(sc.y), hz = ex.z * Math.abs(sc.z), wide = hx >= hz;
      const parts: Mesh[] = []; let sd = gn.length * 97; const rr = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      const len = wide ? hx : hz, n = Math.max(4, Math.round(len * 1.6));
      for (let i = 0; i < n; i++) for (let row = 0; row < 2; row++) {
        const pr = hy * (0.75 + 0.3 * rr()), u = -len + (2 * len) * (i + 0.5) / n + (rr() - 0.5) * 0.4, yy = (row ? 0.45 : -0.35) * hy + (rr() - 0.5) * 0.3;
        const q = MeshBuilder.CreateIcoSphere(gn + 'Puff' + i + '_' + row, { radius: pr, subdivisions: 2, flat: false, updatable: true }, s);
        const pv = q.getVerticesData('position')!, pc: number[] = [];
        for (let j = 0; j < pv.length; j += 3) { const tt = Math.min(1, Math.max(0, 0.5 + 0.5 * pv[j + 1] / pr)); pc.push(0.12 + 0.3 * tt * tt, 0.28 + 0.3 * tt, 0.13 + 0.03 * tt, 1); }
        q.setVerticesData('color', pc); q.position.set(wide ? u : 0, yy, wide ? 0 : u); if (wide) q.scaling.z = 0.55; else q.scaling.x = 0.55; parts.push(q);
      }
      const mg = Mesh.MergeMeshes(parts, true, true); if (!mg) continue;
      mg.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1));
      const gm = new StandardMaterial(gn + '_IvyMat', s); gm.diffuseColor = new Color3(0.95, 0.95, 0.85); gm.specularColor = Color3.Black(); gm.emissiveColor = new Color3(0.05, 0.11, 0.06);
      mg.name = gn + '_Ivy'; mg.material = gm; mg.useVertexColors = true; mg.isPickable = false; mg.receiveShadows = false; mg.parent = g; mg.position.copyFrom(bi.center);
    }
  }
  // the greatBough shade slab (a gameplay mover) reads as a leafy swaying bough: foliage puffs ride on it (visual only, no casters)
  if (!ww._boughDressed) {
    const slab = s.meshes.find((m) => /greatBough/i.test(m.name) && m.getTotalVertices() > 0) as Mesh | undefined;
    if (slab) {
      ww._boughDressed = true;
      const parts: Mesh[] = []; let sd = 11; const rr = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, d = 1.2 + 2.4 * rr(), pr = 1.5 + rr() * 1.1;
        const p = MeshBuilder.CreateIcoSphere('GBPuff' + i, { radius: pr, subdivisions: 2, flat: false, updatable: true }, s);
        const pv = p.getVerticesData('position')!, pn: number[] = [], pc: number[] = [], ph = rr() * 9;
        for (let j = 0; j < pv.length; j += 3) { const f = 1 + 0.13 * Math.sin(pv[j] / pr * 3 + ph) * Math.sin(pv[j + 1] / pr * 2.6 + ph) * Math.sin(pv[j + 2] / pr * 3.2 + ph); pv[j] *= f; pv[j + 1] *= f; pv[j + 2] *= f;
          const l = Math.hypot(pv[j], pv[j + 1], pv[j + 2]) || 1, ny = pv[j + 1] / l, tt = 0.5 + 0.45 * ny; pn.push(pv[j] / l, ny, pv[j + 2] / l); pc.push(0.13 + 0.4 * tt * tt, 0.3 + 0.35 * tt, 0.15, 1); }
        p.setVerticesData('position', pv); p.setVerticesData('normal', pn); p.setVerticesData('color', pc);
        p.position.set(Math.cos(a) * d, 0.35 + rr() * 0.4, Math.sin(a) * d); p.scaling.y = 0.55; parts.push(p);
      }
      const br = MeshBuilder.CreateCylinder('GBBranch', { diameterTop: 0.35, diameterBottom: 0.7, height: 8.5, tessellation: 8 }, s); br.rotation.z = Math.PI / 2; br.position.y = 0.1; { const bc: number[] = []; for (let j = 0; j < br.getTotalVertices(); j++) bc.push(0.3, 0.21, 0.13, 1); br.setVerticesData('color', bc); } parts.push(br);
      const merged = Mesh.MergeMeshes(parts, true, true);
      if (merged) {
        const inv = slab.scaling; merged.scaling.set(1 / (inv.x || 1), 1 / (inv.y || 1), 1 / (inv.z || 1));
        const bm = new StandardMaterial('GreatBough_LeafMat', s); bm.diffuseColor = new Color3(0.95, 0.95, 0.85); bm.specularColor = Color3.Black(); bm.emissiveColor = new Color3(0.05, 0.11, 0.06);
        merged.name = 'GreatBough_Leaves'; merged.material = bm; merged.useVertexColors = true; merged.isPickable = false; merged.receiveShadows = false; merged.parent = slab;
        if (slab.material && (slab.material as any).albedoColor) (slab.material as any).albedoColor = new Color3(0.2, 0.3, 0.16);
        else if (slab.material && (slab.material as any).diffuseColor) (slab.material as any).diffuseColor = new Color3(0.2, 0.3, 0.16);
      }
    }
  }
}

// ---------------------------------------------------------------- Overhaul cycle 1: per-frame look-C upkeep
// Shadow floor every frame (main.ts resets the hemi each frame before the world tick); the moving sails are dressed as soon as
// the movers exist and the Level 1 puzzle kit gets its village skin once the GLBs have arrived and merged (checked ~2x/s).
const WIN_DAY = new Color3(0.05, 0.06, 0.08);
const WIN_DUSK = new Color3(1.15, 0.72, 0.26);
function villageLookC(K: EngineKit, w: WorldInstance, t: number, force = false): void {
  const ww = w as any;
  const antiShade = w.v7 && w.v7.antiSun ? Math.max(0, Math.min(1, w.v7.antiSun.shade || 0)) : 0;
  villageShadowFloor(K, antiShade);
  // Warm amber cottage & Weaver's Row window glow during dusk/shade/Anti-Sun (zero per-frame allocations)
  const dayLen = w.day || 160;
  const fDay = ((t || 0) % (dayLen * 2)) / dayLen;
  const duskAmt = Math.max(antiShade, fDay > 0.72 ? Math.min(1, (fDay - 0.72) / 0.2) : fDay < 0.08 ? Math.min(1, (0.08 - fDay) / 0.08) : 0);
  for (const nm of ['VillageOH_glass', 'VillageArt_glassDark']) {
    const gm = K.scene.getMaterialByName(nm) as StandardMaterial | null;
    if (gm) Color3.LerpToRef(WIN_DAY, WIN_DUSK, duskAmt, gm.emissiveColor);
  }
  const now = typeof performance !== 'undefined' ? performance.now() / 1000 : t;
  if (!force && ww._lookT !== undefined && now - ww._lookT < 0.5) return; ww._lookT = now;
  if (!ww._cloudsDressed) {
    if (dressMovingClouds(K.scene, K) > 0) ww._cloudsDressed = true;
  }
  if (!ww._awningsDressed && ww._sailTex) {
    if (dressMarketAwnings(K.scene, ww._sailTex[0]) > 0) ww._awningsDressed = true;
  }
  if (!ww._gateDoorsDressed && ww._sailTex) {
    if (dressVillageGates(K.scene, ww._sailTex[1]) > 0) ww._gateDoorsDressed = true;
  }
  if (ww._skin) reskinVillagePropKit(K.scene, ww._skin);
}
// compile the skin shaders up front on a hidden stand-in, so the swap never compiles on a gameplay frame
function prewarmSkins(scene: Scene, skin: Record<string, StandardMaterial>): void {
  for (const m of Object.values(skin)) {
    const d = MeshBuilder.CreateBox('VillageSkinWarm_' + m.name, { size: 0.01 }, scene); d.isPickable = false; d.position.y = -500;
    m.forceCompilationAsync(d).catch(() => {}).finally(() => d.dispose());
  }
}
