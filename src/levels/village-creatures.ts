// Village creature placements and the world-rule check (pure data: no Babylon, so scripts/validate-levels.mjs runs it in
// node as part of npm run verify). Rule (Paul): nobody survives long in the shade. Living creatures stand only inside a
// lit lamp ring; darkened (lifeless) creatures lie where they fell short of the light, outside every lit ring.

/** The Hush Lamp: a lamp post that went out (memorial, never lit, not a lamp in data). */
export const HUSH_LAMP: [number, number] = [0, 230];

export interface CreaturePlacement { kind: 'live' | 'dark'; x: number; z: number; yaw: number }

/** Deterministic creature placements (local x, z). Living: inside lit rings only. Dark: outside every lit ring. */
export function villageCreatures(lamps: { x: number; z: number; goal?: boolean }[]): CreaturePlacement[] {
  const out: CreaturePlacement[] = [];
  const lit = lamps.filter((l) => !l.goal);
  lit.forEach((l, li) => {
    const n = 3 + (li % 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + li * 0.7, r = 1.6 + ((i * 37 + li * 11) % 20) / 10; // 1.6-3.5 m
      out.push({ kind: 'live', x: l.x + Math.cos(a) * r, z: l.z + Math.sin(a) * r, yaw: a + Math.PI });
    }
  });
  // the Hush Lamp cluster: 7 curled toward the dark post
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, r = 0.9 + (i % 2) * 0.5;
    out.push({ kind: 'dark', x: HUSH_LAMP[0] + Math.cos(a) * r, z: HUSH_LAMP[1] + Math.sin(a) * r, yaw: a });
  }
  // fell short of the light: just outside rings and along the routes between lights
  const short: [number, number][] = [[-5.5, 76], [6, 98], [-8, 112], [-6, 124], [5.8, 140], [-6.2, 160], [8, 186], [-3.5, 197], [1.8, 220], [-1.5, 250], [2, 256], [-4, 286]];
  short.forEach(([x, z], i) => out.push({ kind: 'dark', x, z, yaw: i * 1.3 }));
  return out;
}

const RING = 4.5;
/** The world-rule check used by tests: every living creature is inside a lit ring, every darkened one outside all of them. */
export function creatureRuleViolations(c: CreaturePlacement[], lamps: { x: number; z: number; goal?: boolean }[]): string[] {
  const lit = lamps.filter((l) => !l.goal);
  const bad: string[] = [];
  for (const p of c) {
    const inLit = lit.some((l) => Math.hypot(p.x - l.x, p.z - l.z) <= RING * 0.85);
    const nearLit = lit.some((l) => Math.hypot(p.x - l.x, p.z - l.z) <= RING + 0.5);
    if (p.kind === 'live' && !inLit) bad.push('live creature in shade at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1));
    if (p.kind === 'dark' && nearLit) bad.push('darkened creature inside a lit ring at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1));
  }
  return bad;
}
