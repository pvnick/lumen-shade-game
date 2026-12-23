// Babylon.js AssetLib: offline Meshopt GLB pack loader, node cache, cloning,
// same-material VertexData merging (_parts), and ThinInstance batching with distance LOD.
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

// Register glTF 2.0 loader + all standard extensions (EXT_meshopt_compression, KHR_mesh_quantization, etc.)
import '@babylonjs/loaders/glTF/2.0/index';
import { MeshoptDecoder } from '../../game/assets/vendor/meshopt_decoder.module.js';

import { hexToColor3 } from '../core/math.js';
import { mergeGeos } from './geometry.js';

// Hook vendored MeshoptDecoder directly into Babylon.js so GLBs decode 100% offline with zero CDN fetch!
let meshoptWired = false;
export function ensureOfflineMeshopt(): void {
  if (meshoptWired) return;
  meshoptWired = true;
  (globalThis as any).MeshoptDecoder = MeshoptDecoder;
  (MeshoptCompression as any)._Default = {
    async decodeGltfBufferAsync(
      source: Uint8Array,
      count: number,
      stride: number,
      mode: string,
      filter: string
    ): Promise<Uint8Array> {
      return await MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter);
    },
    dispose() {},
  };
}

export interface AssetPart {
  geo: VertexData;
  mat: Material;
  local: Matrix;
}

export interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number | Color3;
}

export class AssetLib {
  readonly scene: Scene;
  readonly base: string;
  readonly nodes = new Map<string, TransformNode>();
  private readonly _partCache = new Map<string, AssetPart[]>();
  private readonly _packLoads = new Map<string, Promise<void>>();
  private readonly _prefetchedBlobs = new Map<string, Promise<Blob | null>>();
  private readonly seen = new WeakSet<Material>();
  private readonly tweak?: (m: Material, nodeName: string) => void;
  private readonly addShadowCaster?: (m: AbstractMesh, includeDescendants?: boolean) => void;
  private readonly storageRoot: TransformNode;

  constructor(
    scene: Scene,
    opts: {
      base?: string;
      tweak?: (m: Material, nodeName: string) => void;
      addShadowCaster?: (m: AbstractMesh, includeDescendants?: boolean) => void;
    } = {}
  ) {
    ensureOfflineMeshopt();
    this.scene = scene;
    this.base = opts.base ?? 'assets/packs/';
    this.tweak = opts.tweak;
    this.addShadowCaster = opts.addShadowCaster;
    this.storageRoot = new TransformNode('_AssetLibTemplates', scene);
    this.storageRoot.setEnabled(false);
  }

  has(name: string): boolean {
    return this.nodes.has(name);
  }

  private _fixMaterial(m: Material, nodeName: string): void {
    if (this.seen.has(m)) return;
    this.seen.add(m);
    // glTF 2.0 meshes are right-handed CCW; ensure extracted/rebuilt meshes & cloned materials render front-side out
    m.sideOrientation = Material.CounterClockWiseSideOrientation;
    const pbr = m as PBRMaterial;
    if (pbr.albedoTexture) {
      pbr.albedoTexture.anisotropicFilteringLevel = 4;
    }
    if (
      pbr.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATEST ||
      pbr.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND
    ) {
      pbr.backFaceCulling = false;
      pbr.twoSidedLighting = true;
    }
    // Give dreamy clouds soft backlit atmospheric scatter instead of heavy grey clay undersides
    if (/cloud/i.test(nodeName) && pbr instanceof PBRMaterial) {
      pbr.roughness = 0.98;
      pbr.metallic = 0.0;
      pbr.emissiveColor = new Color3(0.28, 0.28, 0.26);
      pbr.emissiveIntensity = 1.0;
    }
    if (this.tweak) this.tweak(m, nodeName);
  }

  prefetch(packs: string[]): void {
    for (const p of packs) {
      const url = this.base + p + '.glb';
      if (this._packLoads.has(url) || this._prefetchedBlobs.has(url)) continue;
      this._prefetchedBlobs.set(
        url,
        fetch(url)
          .then((r) => (r.ok ? r.blob() : null))
          .catch(() => null)
      );
    }
  }

  async load(packs: string[]): Promise<this> {
    await Promise.all(
      packs.map((p) => {
        const url = this.base + p + '.glb';
        const existing = this._packLoads.get(url);
        if (existing) return existing;
        const loadPromise = (async () => {
          try {
            let blob: Blob | null = null;
            const prefetched = this._prefetchedBlobs.get(url);
            if (prefetched) {
              this._prefetchedBlobs.delete(url);
              blob = await prefetched;
            }
            let container;
            if (blob) {
              const blobUrl = URL.createObjectURL(blob);
              try {
                container = await LoadAssetContainerAsync(blobUrl, this.scene, { pluginExtension: '.glb' });
              } finally {
                URL.revokeObjectURL(blobUrl);
              }
            } else {
              container = await LoadAssetContainerAsync(url, this.scene);
            }
            // glTF loader creates a __root__ node whose direct children are the top-level scene nodes
            const topNodes: TransformNode[] = [];
            for (const tn of container.transformNodes) {
              if (!tn.parent || tn.parent.name === '__root__') topNodes.push(tn);
            }
            for (const mesh of container.meshes) {
              if (mesh.name === '__root__') continue;
              if (!mesh.parent || mesh.parent.name === '__root__') topNodes.push(mesh);
            }
            // Add materials/textures/geometries into the scene so cloned/instanced meshes can render them,
            // while keeping template nodes disabled under storageRoot.
            for (const mat of container.materials) {
              if (!this.scene.materials.includes(mat)) this.scene.addMaterial(mat);
            }
            for (const tex of container.textures) {
              if (!this.scene.textures.includes(tex)) this.scene.addTexture(tex);
            }
            for (const geo of container.geometries) {
              if (!this.scene.geometries.includes(geo)) this.scene.addGeometry(geo);
            }

            const seenTop = new Set<TransformNode>();
            for (const n of topNodes) {
              if (seenTop.has(n) || !n.name || n.name === '__root__') continue;
              seenTop.add(n);
              n.parent = this.storageRoot;
              // Ensure the template and all descendants exist in scene lists but remain disabled
              const registerNode = (node: TransformNode) => {
                if (node instanceof Mesh) {
                  if (!this.scene.meshes.includes(node)) this.scene.addMesh(node, false);
                  node.receiveShadows = true;
                  node.isPickable = false;
                  if (node.material) this._fixMaterial(node.material, n.name);
                } else {
                  if (!this.scene.transformNodes.includes(node)) this.scene.addTransformNode(node);
                }
                node.setEnabled(false);
                for (const ch of node.getChildren(undefined, true)) {
                  if (ch instanceof TransformNode) registerNode(ch);
                }
              };
              registerNode(n);
              this.nodes.set(n.name, n);
            }
          } catch (err: any) {
            console.warn('AssetLib: failed to load pack', url, err && err.message);
          }
        })();
        this._packLoads.set(url, loadPromise);
        return loadPromise;
      })
    );
    return this;
  }

  /** Merge another AssetLib's loaded nodes into this one. */
  mergeFrom(other: AssetLib): void {
    for (const [k, v] of other.nodes) this.nodes.set(k, v);
  }

  /** Clone a named node hierarchy into an enabled TransformNode wrapper. */
  clone(name: string): TransformNode | null {
    const src = this.nodes.get(name);
    if (!src) return null;
    const wrap = new TransformNode('Clone_' + name, this.scene);
    const cloned = src.instantiateHierarchy(
      wrap,
      { doNotInstantiate: true },
      (source, clone) => {
        clone.name = source.name;
        if (clone instanceof Mesh) {
          clone.receiveShadows = true;
          clone.isPickable = false;
        }
      }
    );
    if (cloned) {
      cloned.setEnabled(true);
      for (const ch of cloned.getDescendants(false)) {
        if ('setEnabled' in ch && typeof (ch as any).setEnabled === 'function') {
          (ch as any).setEnabled(true);
        }
      }
    }
    return wrap;
  }

  /** Extract node-space merged VertexData grouped by exact material reference. */
  _parts(name: string): AssetPart[] {
    const cached = this._partCache.get(name);
    if (cached) return cached;
    const src = this.nodes.get(name);
    if (!src) return [];

    // Compute world matrices relative to src (temporarily detach parent so src sits at origin)
    const oldParent = src.parent;
    src.parent = null;
    const invRoot = src.computeWorldMatrix(true).clone().invert();

    const byMat = new Map<Material, { mesh: Mesh; local: Matrix }[]>();
    const allMeshes: Mesh[] = [];
    if (src instanceof Mesh && src.getTotalVertices() > 0) allMeshes.push(src);
    for (const ch of src.getChildMeshes(false)) {
      if (ch instanceof Mesh && ch.getTotalVertices() > 0) allMeshes.push(ch);
    }

    for (const m of allMeshes) {
      const mat = m.material;
      if (!mat) continue;
      const worldM = m.computeWorldMatrix(true);
      const local = worldM.multiply(invRoot);
      let arr = byMat.get(mat);
      if (!arr) {
        arr = [];
        byMat.set(mat, arr);
      }
      arr.push({ mesh: m, local });
    }

    src.parent = oldParent;

    const parts: AssetPart[] = [];
    for (const [mat, list] of byMat) {
      const vds: VertexData[] = [];
      for (const { mesh, local } of list) {
        const vd = VertexData.ExtractFromMesh(mesh, true, true);
        if (!vd.positions) continue;
        // Convert to Float32Array copies and bake local transform
        const clone = new VertexData();
        clone.positions = new Float32Array(vd.positions);
        if (vd.normals) clone.normals = new Float32Array(vd.normals);
        if (vd.uvs) clone.uvs = new Float32Array(vd.uvs);
        if (vd.colors) clone.colors = new Float32Array(vd.colors);
        if (vd.indices) clone.indices = new Uint32Array(vd.indices);
        clone.transform(local);
        // Flip winding if negative determinant
        if (local.determinant() < 0 && clone.indices) {
          const idx = clone.indices;
          for (let i = 0; i < idx.length; i += 3) {
            const tmp = idx[i + 1];
            idx[i + 1] = idx[i + 2];
            idx[i + 2] = tmp;
          }
          if (clone.normals) {
            const n = clone.normals;
            for (let i = 0; i < n.length; i++) n[i] = -n[i];
          }
        }
        vds.push(clone);
      }
      if (!vds.length) continue;
      const merged = vds.length === 1 ? vds[0] : mergeGeos(vds);
      parts.push({ geo: merged, mat, local: Matrix.Identity() });
    }

    this._partCache.set(name, parts);
    return parts;
  }

  /** Build ThinInstanced meshes for a list of placements, with optional distance-based LOD1 swapping. */
  instanced(
    name: string,
    list: InstanceTransform[],
    opts: { lod1?: string; lodDist?: number; cast?: boolean } = {}
  ): TransformNode {
    const grp = new TransformNode('Inst_' + name, this.scene);
    if (!list.length) return grp;
    const parts = this._parts(name);
    if (!parts.length) return grp;

    const cast = opts.cast !== false;
    const lod1Name = opts.lod1 && this.has(opts.lod1) ? opts.lod1 : null;
    const lodParts = lod1Name ? this._parts(lod1Name) : null;
    const lodDistSq = (opts.lodDist ?? 70) ** 2;

    const buildSet = (pList: AssetPart[], suffix: string) => {
      const meshes: Mesh[] = [];
      for (let pi = 0; pi < pList.length; pi++) {
        const part = pList[pi];
        const m = new Mesh(`${name}_${suffix}_${pi}`, this.scene);
        part.geo.applyToMesh(m, false);
        m.material = part.mat;
        m.sideOrientation = Material.CounterClockWiseSideOrientation;
        m.overrideMaterialSideOrientation = Material.CounterClockWiseSideOrientation;
        m.receiveShadows = true;
        m.isPickable = false;
        m.parent = grp;
        if (cast && this.addShadowCaster) this.addShadowCaster(m, false);
        meshes.push(m);
      }
      return meshes;
    };

    const nearMeshes = buildSet(parts, 'near');
    const farMeshes = lodParts && lodParts.length ? buildSet(lodParts, 'far') : null;

    const anyColor = list.some((t) => t.color != null);
    const n = list.length;
    const fullMats = new Float32Array(n * 16);
    const fullCols = anyColor ? new Float32Array(n * 4) : null;
    const s = new Vector3();
    const q = new Quaternion();
    const p = new Vector3();
    const mat4 = new Matrix();

    for (let i = 0; i < n; i++) {
      const t = list[i];
      const sc = t.s ?? 1;
      s.set(t.sx ?? sc, t.sy ?? sc, t.sz ?? sc);
      Quaternion.RotationYawPitchRollToRef(t.yaw || 0, 0, 0, q);
      p.set(t.x, t.y, t.z);
      Matrix.ComposeToRef(s, q, p, mat4);
      mat4.copyToArray(fullMats, i * 16);
      if (fullCols) {
        const c = t.color != null ? (t.color instanceof Color3 ? t.color : hexToColor3(t.color)) : Color3.White();
        fullCols[i * 4] = c.r;
        fullCols[i * 4 + 1] = c.g;
        fullCols[i * 4 + 2] = c.b;
        fullCols[i * 4 + 3] = 1;
      }
    }

    if (!farMeshes) {
      for (const m of nearMeshes) {
        m.thinInstanceSetBuffer('matrix', fullMats, 16, true);
        if (fullCols) m.thinInstanceSetBuffer('color', fullCols, 4, true);
        m.thinInstanceRefreshBoundingInfo(true);
      }
      return grp;
    }

    // Dual-LOD buffers
    const nearMats = new Float32Array(n * 16);
    const farMats = new Float32Array(n * 16);
    const nearCols = anyColor ? new Float32Array(n * 4) : null;
    const farCols = anyColor ? new Float32Array(n * 4) : null;

    const updateLOD = (camPos: Vector3) => {
      let nc = 0;
      let fc = 0;
      for (let i = 0; i < n; i++) {
        const t = list[i];
        const dx = t.x - camPos.x;
        const dz = t.z - camPos.z;
        if (dx * dx + dz * dz < lodDistSq) {
          nearMats.set(fullMats.subarray(i * 16, i * 16 + 16), nc * 16);
          if (nearCols && fullCols) nearCols.set(fullCols.subarray(i * 4, i * 4 + 4), nc * 4);
          nc++;
        } else {
          farMats.set(fullMats.subarray(i * 16, i * 16 + 16), fc * 16);
          if (farCols && fullCols) farCols.set(fullCols.subarray(i * 4, i * 4 + 4), fc * 4);
          fc++;
        }
      }
      for (const m of nearMeshes) {
        m.setEnabled(nc > 0);
        if (nc > 0) {
          m.thinInstanceSetBuffer('matrix', nearMats.subarray(0, nc * 16), 16, false);
          if (nearCols) m.thinInstanceSetBuffer('color', nearCols.subarray(0, nc * 4), 4, false);
          m.thinInstanceCount = nc;
          m.thinInstanceRefreshBoundingInfo(true);
        }
      }
      for (const m of farMeshes) {
        m.setEnabled(fc > 0);
        if (fc > 0) {
          m.thinInstanceSetBuffer('matrix', farMats.subarray(0, fc * 16), 16, false);
          if (farCols) m.thinInstanceSetBuffer('color', farCols.subarray(0, fc * 4), 4, false);
          m.thinInstanceCount = fc;
          m.thinInstanceRefreshBoundingInfo(true);
        }
      }
    };

    updateLOD(Vector3.Zero());
    (grp as any).metadata = { ...(grp as any).metadata, updateLOD };
    return grp;
  }
}
