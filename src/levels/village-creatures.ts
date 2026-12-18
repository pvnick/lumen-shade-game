// Village creature placements and the world-rule check (pure data: no Babylon, so scripts/validate-levels.mjs runs it in
// node as part of npm run verify). Rule (Paul): nobody survives long in the shade. Living creatures stand only inside a
// lit lamp ring; darkened (lifeless) creatures lie where they fell short of the light, outside every lit ring.

/** The Hush Lamp: a lamp post that went out (memorial, never lit, not a lamp in data). */
export const HUSH_LAMP: [number, number] = [0, 230];

/** Sunpool of the Great Tree safe-light sanctuary center (local x, z). */
export const SUNPOOL_SANCTUARY_CENTER = [16.0, 332.5] as const;

/** Max distance from Sunpool center for sanctuary slots (strictly inside 4.5 m safe light pool). */
export const SUNPOOL_SANCTUARY_MAX_R = 3.4;

export interface CreaturePlacement {
  kind: 'live' | 'dark';
  x: number;
  z: number;
  yaw: number;
  lampName?: string;
}

export interface SanctuarySlot {
  x: number;
  z: number;
  yaw: number;
  coatIdx: number;
}

export interface VillageSanctuaryDistrict {
  id: 'conservatory' | 'market' | 'belltower' | 'orchard';
  /** Switch indices that must all be 1 for this district's light-works to be mended */
  needsSw: readonly number[];
  /** Source lamp names whose living critters perk up and hop joyfully once mended */
  sourceLamps: readonly string[];
  /** 2 sanctuary slots around the Sunpool (16.0, 332.5), each with dist <= 3.4 m */
  slots: readonly [SanctuarySlot, SanctuarySlot];
}

export interface VillageSanctuaryState {
  completedMask: number;
  rescuedCount: number;
  districtsDone: readonly boolean[];
}

function sunpoolSlot(angle: number, radius: number, coatIdx: number): SanctuarySlot {
  const x = +(SUNPOOL_SANCTUARY_CENTER[0] + Math.cos(angle) * radius).toFixed(2);
  const z = +(SUNPOOL_SANCTUARY_CENTER[1] + Math.sin(angle) * radius).toFixed(2);
  // Face inward across the Sunpool spring leaning gently toward the Great Tree climb
  const yaw = +Math.atan2(14.5 - x, 333.5 - z).toFixed(3);
  return { x, z, yaw, coatIdx };
}

/** 4 village districts whose mended light-works free stranded living critters to gather at the Sunpool rim. */
export const VILLAGE_SANCTUARY_DISTRICTS: readonly VillageSanctuaryDistrict[] = [
  {
    id: 'conservatory',
    needsSw: [4],
    sourceLamps: ['Mill Lamp'],
    slots: [sunpoolSlot(-0.42, 2.95, 0), sunpoolSlot(-0.78, 3.05, 1)],
  },
  {
    id: 'market',
    needsSw: [3],
    sourceLamps: ['Market Lamp'],
    slots: [sunpoolSlot(0.45, 2.90, 2), sunpoolSlot(0.82, 3.05, 3)],
  },
  {
    id: 'belltower',
    needsSw: [1, 10],
    sourceLamps: ['Square Lamp', 'Row Lamp'],
    slots: [sunpoolSlot(1.62, 2.95, 1), sunpoolSlot(2.00, 3.10, 0)],
  },
  {
    id: 'orchard',
    needsSw: [5, 6],
    sourceLamps: ['Root Lamp'],
    slots: [sunpoolSlot(-1.92, 2.92, 3), sunpoolSlot(-2.32, 3.08, 2)],
  },
];

/** Pure evaluation of which districts are mended and how many living critters have gathered at the Sunpool. */
export function evalVillageSanctuary(sw: readonly number[]): VillageSanctuaryState {
  let completedMask = 0;
  let rescuedCount = 0;
  const districtsDone = VILLAGE_SANCTUARY_DISTRICTS.map((d, i) => {
    const done = d.needsSw.every((idx) => sw[idx] === 1);
    if (done) {
      completedMask |= 1 << i;
      rescuedCount += d.slots.length;
    }
    return done;
  });
  return { completedMask, rescuedCount, districtsDone };
}

/** Map a lit lamp's name to its district index (0..3), or -1 if it does not belong to a district. */
export function districtIndexForLamp(lampName: string | undefined): number {
  if (!lampName) return -1;
  return VILLAGE_SANCTUARY_DISTRICTS.findIndex((d) => d.sourceLamps.includes(lampName));
}

/** Validation check: every Sunpool sanctuary slot must sit on the rim (2.2..3.4 m) inside the 4.5 m safe light pool. */
export function sanctuarySlotViolations(
  districts: readonly VillageSanctuaryDistrict[] = VILLAGE_SANCTUARY_DISTRICTS,
): string[] {
  const [cx, cz] = SUNPOOL_SANCTUARY_CENTER;
  const bad: string[] = [];
  for (const d of districts) {
    for (let i = 0; i < d.slots.length; i++) {
      const s = d.slots[i];
      const dist = Math.hypot(s.x - cx, s.z - cz);
      if (dist > SUNPOOL_SANCTUARY_MAX_R) {
        bad.push(`${d.id}[${i}] outside safe Sunpool radius (${dist.toFixed(2)} m > ${SUNPOOL_SANCTUARY_MAX_R} m)`);
      }
      if (dist < 2.2) {
        bad.push(`${d.id}[${i}] inside Sunpool center water (${dist.toFixed(2)} m < 2.2 m)`);
      }
    }
  }
  return bad;
}

/** Deterministic creature placements (local x, z). Living: inside lit rings only. Dark: outside every lit ring. */
export function villageCreatures(lamps: { x: number; z: number; goal?: boolean; name?: string }[]): CreaturePlacement[] {
  const out: CreaturePlacement[] = [];
  const lit = lamps.filter((l) => !l.goal);
  lit.forEach((l, li) => {
    const n = 3 + (li % 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + li * 0.7, r = 1.6 + ((i * 37 + li * 11) % 20) / 10; // 1.6-3.5 m
      out.push({ kind: 'live', x: l.x + Math.cos(a) * r, z: l.z + Math.sin(a) * r, yaw: a + Math.PI, lampName: l.name });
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
