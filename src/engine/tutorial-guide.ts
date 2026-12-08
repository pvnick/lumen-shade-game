// Phone pass item 3, style b ("teach by showing"): a glowing ground ring + soft light pillar marks the spot a
// hint teaches, and a translucent ghost orb demonstrates the move (walk to it, hop over it, or pulse at it).
// Visual only: never casts shadows, never occludes the sun, never touches drain / collision / solver state.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3, Color3 } from '@babylonjs/core/Maths/math';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';

export interface GuideSpec {
  at: [number, number];
  demo?: { kind: 'walk' | 'jump' | 'use' | 'beacon'; from?: [number, number] } | null;
  tone?: string;
}

export function createTutorialGuide(scene: Scene) {
  const root = new TransformNode('tutGuide', scene);
  const glow = (name: string, col: Color3, alpha: number): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = col;
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.alpha = alpha;
    m.backFaceCulling = false;
    m.alphaMode = Constants.ALPHA_ADD;
    m.disableDepthWrite = true;
    m.fogEnabled = false;
    return m;
  };
  const gold = new Color3(1.0, 0.82, 0.42);
  const ringMat = glow('tutGuideRingMat', gold, 0.75);
  const pillarMat = glow('tutGuidePillarMat', gold, 0.16);
  const ghostMat = glow('tutGuideGhostMat', new Color3(1.0, 0.95, 0.75), 0.55);
  const ring = MeshBuilder.CreateTorus('tutGuideRing', { diameter: 2.2, thickness: 0.09, tessellation: 40 }, scene);
  const ring2 = MeshBuilder.CreateTorus('tutGuideRing2', { diameter: 2.2, thickness: 0.05, tessellation: 40 }, scene);
  const pillar = MeshBuilder.CreateCylinder('tutGuidePillar', { height: 6, diameterTop: 0.25, diameterBottom: 1.1, tessellation: 18, cap: 0 }, scene);
  const ghost = MeshBuilder.CreateSphere('tutGuideGhost', { diameter: 0.55, segments: 12 }, scene);
  const trail: Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const t = MeshBuilder.CreateSphere('tutGuideTrail' + i, { diameter: 0.34 - i * 0.05, segments: 8 }, scene);
    const tm = glow('tutGuideTrailMat' + i, new Color3(1.0, 0.9, 0.6), 0.32 - i * 0.05);
    t.material = tm;
    trail.push(t);
  }
  ring.material = ringMat;
  ring2.material = ringMat;
  pillar.material = pillarMat;
  ghost.material = ghostMat;
  const all = [ring, ring2, pillar, ghost, ...trail];
  for (const m of all) {
    m.parent = root;
    m.isPickable = false;
    m.receiveShadows = false;
    m.metadata = { noShadow: true, noOcclude: true, tutorialGuide: true };
  }
  root.setEnabled(false);

  let cur: GuideSpec | null = null;
  let t = 0;
  let fade = 0;
  const hist: Vector3[] = [];

  return {
    root,
    get active() { return !!cur && root.isEnabled(); },
    /**
     * @param spec the active hint's spot and demo (null hides the guide)
     * @param toWorld maps level-local (lx, lz) to world XZ plus terrain height
     */
    update(dt: number, spec: GuideSpec | null, toWorld: (lx: number, lz: number) => Vector3, alpha = 1): void {
      if (!spec) {
        fade = Math.max(0, fade - dt * 2.5);
        if (fade <= 0) { root.setEnabled(false); cur = null; hist.length = 0; }
      } else {
        if (!cur || cur.at[0] !== spec.at[0] || cur.at[1] !== spec.at[1]) { t = 0; hist.length = 0; }
        cur = spec;
        fade = Math.min(1, fade + dt * 2.5);
        root.setEnabled(true);
      }
      if (!cur) return;
      t += dt;
      const a = fade * alpha;
      const target = toWorld(cur.at[0], cur.at[1]);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      ring.position.set(target.x, target.y + 0.08, target.z);
      ring.scaling.setAll(0.9 + 0.12 * pulse);
      const r2 = (t * 0.8) % 1;
      ring2.position.set(target.x, target.y + 0.06, target.z);
      ring2.scaling.setAll(0.6 + r2 * 1.1);
      pillar.position.set(target.x, target.y + 3.0, target.z);
      ringMat.alpha = 0.75 * a;
      pillarMat.alpha = (0.12 + 0.06 * pulse) * a;
      ghostMat.alpha = 0.55 * a;
      (ring2.material as StandardMaterial).alpha = 0.75 * a;
      const kind = cur.demo?.kind || 'beacon';
      const from = cur.demo?.from ? toWorld(cur.demo.from[0], cur.demo.from[1]) : null;
      let gp: Vector3;
      if ((kind === 'walk' || kind === 'jump' || kind === 'use') && from) {
        const loop = kind === 'jump' ? 1.9 : 2.6;
        const u = Math.min(1, (t % loop) / (loop * 0.8));
        const e = u * u * (3 - 2 * u);
        gp = Vector3.Lerp(from, target, e);
        if (kind === 'jump') {
          // two-stage hop: jump, then a mid-air double-jump to clear the brook
          const h1 = Math.sin(Math.min(1, e / 0.55) * Math.PI) * 1.3;
          const h2 = e > 0.45 ? Math.sin(Math.min(1, (e - 0.45) / 0.55) * Math.PI) * 1.5 : 0;
          gp.y += Math.max(h1, h2);
        }
        gp.y += 0.55;
        if (kind === 'use' && u >= 1) ghost.scaling.setAll(1 + 0.35 * pulse);
        else ghost.scaling.setAll(1);
      } else {
        gp = target.clone();
        gp.y += 1.2 + 0.25 * Math.sin(t * 2.2);
        ghost.scaling.setAll(1);
      }
      ghost.position.copyFrom(gp);
      hist.unshift(gp.clone());
      if (hist.length > 18) hist.length = 18;
      for (let i = 0; i < trail.length; i++) {
        const h = hist[Math.min(hist.length - 1, (i + 1) * 3)];
        if (h) trail[i].position.copyFrom(h);
        (trail[i].material as StandardMaterial).alpha = (0.32 - i * 0.05) * a;
      }
    },
    dispose(): void {
      root.dispose(false, true);
    },
  };
}
