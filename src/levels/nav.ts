// Generic solver nav graph + gate-line barriers, built from a level's declarative data (level.json navigation,
// gates, gateBarrier). Everything that decides whether a level can be finished lives in that data: the solver,
// the softlock check and the game's gate barriers all read the same switch lists. No gating in callbacks.
import type { NavigationData, GateData, GateBarrierData } from './schema.js';
import type { EngineKit, NavEdge, NavNode, WorldInstance } from '../types/index.js';

export interface NavBuildCtx {
  OX: number;
  OZ: number;
  gAt: (lx: number, lz: number) => number;
  /** physics terrain (inBounds) */
  ter: { inBounds(x: number, z: number, pad: number): boolean } | null | undefined;
}

/** true when every listed switch is on (the gate rule the data declares) */
export const needsMet = (needs: readonly number[], sw: readonly number[]): boolean => {
  for (let i = 0; i < needs.length; i++) if (!sw[needs[i]]) return false;
  return true;
};

export function buildNav(nav: NavigationData, gates: readonly GateData[], c: NavBuildCtx): WorldInstance['nav'] {
  const { OX, OZ, gAt, ter } = c;
  const nodes: (NavNode & { lx: number; lz: number })[] = [];
  const edges: NavEdge[] = [];
  const id: Record<string, number> = {};
  const addNode = (name: string, lx: number, lz: number, extra: Record<string, any> = {}): number => {
    if (id[name] !== undefined) return id[name];
    id[name] = nodes.length;
    // extra.up raises the node onto a deck above the terrain (additive: Level 1 has no up, so its nodes are unchanged)
    const { up, ...rest } = extra;
    nodes.push({ name, p: [OX + lx, gAt(lx, lz) + (typeof up === 'number' ? up : 0), OZ + lz], lx, lz, ...rest });
    return id[name];
  };
  const edgeAt = new Map<string, number>();
  /** upgrade: a jump or gated edge replaces a lattice walk edge between the same nodes (so a gate can never be bypassed by one) */
  const addEdge = (aIdx: number | undefined, bIdx: number | undefined, kind: NavEdge['kind'] = 'walk', extra: Partial<NavEdge> = {}, upgrade = false) => {
    if (aIdx === undefined || bIdx === undefined || aIdx === bIdx) return;
    const k = aIdx < bIdx ? aIdx + '_' + bIdx : bIdx + '_' + aIdx;
    const at = edgeAt.get(k);
    if (at !== undefined) {
      if (upgrade) edges[at] = { a: edges[at].a, b: edges[at].b, kind, ...extra };
      return;
    }
    edgeAt.set(k, edges.length);
    edges.push({ a: aIdx, b: bIdx, kind, ...extra });
  };

  const seg = nav.blockers.map((b) => [b.from[0], b.from[1], b.to[0], b.to[1], b.radius] as const);
  const segDist2 = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };
  const L = nav.lattice;
  const hitsBlocker = (ax: number, az: number, bx: number, bz: number): boolean => {
    const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / L.sampleStep));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = ax + (bx - ax) * u;
      const z = az + (bz - az) * u;
      for (let bi = 0; bi < seg.length; bi++) {
        const [x1, z1, x2, z2, rad] = seg[bi];
        if (segDist2(x, z, x1, z1, x2, z2) < rad) return true;
      }
    }
    return false;
  };

  const startIdx = addNode('start', nav.start[0], nav.start[1]);
  const goalIdx = addNode('goal', nav.goal[0], nav.goal[1], nav.goalUp ? { up: nav.goalUp } : {});
  for (const a of nav.anchors) addNode(a.name, a.at[0], a.at[1], { ...(a.act ? { act: { ...a.act } } : {}), ...(a.up ? { up: a.up } : {}) });

  for (let lz = L.z[0]; lz <= L.z[1]; lz += L.step) {
    for (let lx = L.x[0]; lx <= L.x[1]; lx += L.step) {
      if (ter && !ter.inBounds(OX + lx, OZ + lz, L.inBoundsPad)) continue;
      if (hitsBlocker(lx, lz, lx, lz)) continue;
      if (nodes.some((nd) => Math.hypot(nd.lx - lx, nd.lz - lz) < L.anchorClear)) continue;
      addNode('g_' + lx + '_' + lz, lx, lz);
    }
  }
  for (let i = 0; i < nodes.length; i++) {
    const A = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const B = nodes[j];
      const d = Math.hypot(B.lx - A.lx, B.lz - A.lz);
      if (d > L.link) continue;
      if (hitsBlocker(A.lx, A.lz, B.lx, B.lz)) continue;
      addEdge(i, j, 'walk');
    }
  }
  for (const [a, b] of nav.jumps) addEdge(id[a], id[b], 'jump', {}, true);
  // gated edges: the solver's rule is gates[].solverNeeds (see docs/LEVEL_FORMAT.md "Known mismatch: gate switches")
  for (const g of gates) {
    const needs = (g.solverNeeds ?? g.gameNeeds).slice();
    addEdge(id[g.nav[0]], id[g.nav[1]], g.kind ?? 'walk', { gate: (_w2, sw) => needsMet(needs, sw), gateAll: true, gateName: g.id }, true);
  }
  for (const [a, b] of nav.links) addEdge(id[a], id[b], 'walk');
  return { nodes, edges, start: startIdx, goal: goalIdx, id: id as any };
}

export interface GateBarrier {
  box: any;
  y0: number;
  y1: number;
  open: (sw: number[]) => boolean;
}

/**
 * Invisible, camera-transparent colliders along each gate line, edge to edge; the slice over the gate opening
 * drops away once gates[].gameNeeds are all on (the same switches as the gate mover's trigger.allSw).
 */
export function buildGateBarriers(K: EngineKit, gates: readonly GateData[], gb: GateBarrierData, c: NavBuildCtx): GateBarrier[] {
  const { OX, OZ, gAt } = c;
  const barrier = (x1: number, x2: number, lz: number, idTag: string, up = 0) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k <= 8; k++) {
      const g = gAt(x1 + ((x2 - x1) * k) / 8, lz);
      lo = Math.min(lo, g);
      hi = Math.max(hi, g);
    }
    const y0 = lo + up - 0.5;
    return K.colBox(OX + (x1 + x2) * 0.5, y0, OZ + lz, x2 - x1, hi + up + gb.height - y0, gb.depth, 0, { occlude: false, noCam: true, id: idTag });
  };
  return gates.map((g, i) => {
    const b = g.barrier;
    // optional local segment (sandbox levels): centre lx, half width, raised by up; default is Level 1's full-width line
    const cx = b.lx ?? 0, hw = b.halfWidth ?? gb.halfWidth, up = b.up ?? 0;
    barrier(cx - hw, cx - b.halfOpen, b.lz, 'gateLine' + (i + 1) + '_w', up);
    barrier(cx + b.halfOpen, cx + hw, b.lz, 'gateLine' + (i + 1) + '_e', up);
    const gap = barrier(cx - b.halfOpen, cx + b.halfOpen, b.lz, 'gateLine' + (i + 1) + '_gap', up);
    const needs = g.gameNeeds.slice();
    return { box: gap, y0: gap.y0, y1: gap.y1, open: (sw: number[]) => needsMet(needs, sw) };
  });
}
