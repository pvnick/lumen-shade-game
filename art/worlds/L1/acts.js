// Level 1 "First Light" — Three-Act Evil Sun Atmospheric Timeline.
//
// Subtle, understated progression (no philosophy names, no loud fanfare):
//   Act 1 (Dawn Meadow, progress 0.0): gentle golden-pastel dawn under the good sun; ordinary cool shade.
//   Act 2 (Quiet Arrival, progress 0.5): red-violet Counter-Sun rises quietly on the horizon; sky/fog grade
//         slowly toward dusty rose-violet; spreading shadows frame the shade-maze and moving clouds.
//   Act 3 (Two Suns Pulling, progress 1.0): opposing suns hold the horizon in the final puzzle;
//         lighting the last lamp (pushback 0..1) eases the dark back softly while the Counter-Sun lingers.
//
// Greyscale contract (Mobile & Low, every Act):
//   Sunlit ground ~180 · Ordinary shade 50-60 · Umbral W walls very dark (~3-8) · Evil-tint ground distinct red-violet.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

export const L1_ACT_TRIGGERS = Object.freeze({
  // World-Z (or local-Z relative to OZ) boundaries until LD's L1.json supplies explicit trigger polygons
  act2StartZ: 112,    // r2_hedges -> r3_meadow transition
  act2FullZ: 146,     // settled into Act 2 across meadow clouds
  act3StartZ: 232,    // r4_ledge -> r5_bloom transition
  act3FullZ: 256,     // settled into Act 3 in Bloom sanctuary
  lastLampLocalZ: 244, // Bloom Lamp (last lamp before First Bloom)
  lastLampPushbackZ: 272, // deeper into final puzzle / Bloom sanctuary pushback
});

// Keyframed states per act (all intensities calibrated to work WITH main.js updateSky + v7fx.liftShade)
export const L1_ACTS_SPEC = Object.freeze({
  act1: {
    name: 'Act 1',
    skyTop: 0x4c88c4,
    skyHor: 0xffe4c2,
    skyMix: 0.54,
    fogColor: 0xc6dfd2,
    fogNear: 78,
    fogFar: 275,
    hemiColor: 0x8eaad6,
    hemiGround: 0x42384c,
    hemiMul: 1.02,      // keeps ordinary shade right in 52-60 greyscale tier
    sunColor: 0xffe8c2,
    sunMul: 1.04,       // keeps sunlit meadow/path right around 178-186
    skylineTint: 0x9cb8a6,
    skylineMix: 0.0,
    counterSunMode: 'hidden',
    counterSunAzDeg: -135,
    counterSunElDeg: 6,
    gradeTint: 0xffffff,
    gradeStrength: 0.0,
    evilTintStrength: 0.0,
  },
  act2: {
    name: 'Act 2',
    skyTop: 0x4f4e7c,
    skyHor: 0xebb2bc,
    skyMix: 0.62,
    fogColor: 0xcab4c4,
    fogNear: 70,
    fogFar: 255,
    hemiColor: 0x8d88b8,
    hemiGround: 0x43304c,
    hemiMul: 1.04,      // preserves shade ~55 even as hue shifts rose-violet
    sunColor: 0xffd7ba,
    sunMul: 1.05,       // preserves sunlit ~180
    skylineTint: 0xa4809c,
    skylineMix: 0.36,
    counterSunMode: 'full', // rises quietly low on the horizon
    counterSunAzDeg: -145,
    counterSunElDeg: 14,
    gradeTint: 0xe6b8cc,
    gradeStrength: 0.12,
    evilTintStrength: 0.65,
  },
  act3: {
    name: 'Act 3',
    skyTop: 0x3b3564,
    skyHor: 0xdf94a8,
    skyMix: 0.68,
    fogColor: 0xbc9cb4,
    fogNear: 64,
    fogFar: 242,
    hemiColor: 0x887db4,
    hemiGround: 0x422a4a,
    hemiMul: 1.06,      // keeps ordinary shade >= 50 so it never collapses into W wall black
    sunColor: 0xffcfa8,
    sunMul: 1.08,       // keeps sunlit ground ~176-184 in ACES despite dusk tint
    skylineTint: 0x8e6288,
    skylineMix: 0.56,
    counterSunMode: 'full',
    counterSunAzDeg: -152,
    counterSunElDeg: 22,
    gradeTint: 0xdca0be,
    gradeStrength: 0.22,
    evilTintStrength: 1.0,
  },
  // Lighting the last lamp pushes the dark back softly while the Counter-Sun stays on the horizon
  act3Relieved: {
    name: 'Act 3 (Rekindled)',
    skyTop: 0x4b4e82,
    skyHor: 0xf4beae,
    skyMix: 0.60,
    fogColor: 0xcab4be,
    fogNear: 72,
    fogFar: 262,
    hemiColor: 0x9494c2,
    hemiGround: 0x483850,
    hemiMul: 1.05,
    sunColor: 0xffe0b8,
    sunMul: 1.06,
    skylineTint: 0xa4849a,
    skylineMix: 0.30,
    counterSunMode: 'full',
    counterSunAzDeg: -156,
    counterSunElDeg: 13, // stays watching on the horizon
    gradeTint: 0xf0ccca,
    gradeStrength: 0.08,
    evilTintStrength: 0.45,
  },
});

function lerpHex(THREE, a, b, t, out) {
  const c = out || new THREE.Color();
  const c2 = new THREE.Color(b);
  return c.set(a).lerp(c2, clamp(t, 0, 1));
}

// Compute smooth 0..1 act progress & last-lamp pushback from player position / checkpoint state
export function computeL1Progress(playerPos, opts = {}) {
  // Optional deterministic test override: window.__l1ActOverride = { progress: 0|0.5|1, pushback: 0..1 }
  if (typeof window !== 'undefined' && window.__l1ActOverride != null) {
    const ov = window.__l1ActOverride;
    const progress = clamp(typeof ov === 'number' ? ov : (ov.progress ?? 0), 0, 1);
    const pushback = clamp(typeof ov === 'object' ? (ov.pushback ?? 0) : 0, 0, 1);
    const act = progress < 0.25 ? 1 : progress < 0.75 ? 2 : 3;
    return { progress, act, pushback };
  }

  const trig = { ...L1_ACT_TRIGGERS, ...(opts.triggers || {}) };
  const oz = opts.oz ?? 0;
  const lz = (playerPos ? playerPos.z : oz) - oz;

  const p12 = smoothstep(trig.act2StartZ, trig.act2FullZ, lz) * 0.5;
  const p23 = smoothstep(trig.act3StartZ, trig.act3FullZ, lz) * 0.5;
  const progress = clamp(p12 + p23, 0, 1);

  // Pushback engages gently once the player lights/reaches the last lamp (Bloom Lamp) or approaches First Bloom
  let pushback = 0;
  if (opts.lastLampLit) {
    pushback = 1.0;
  } else if (lz >= trig.lastLampPushbackZ) {
    pushback = smoothstep(trig.lastLampPushbackZ, trig.lastLampPushbackZ + 28, lz) * 0.65;
  }

  const act = progress < 0.25 ? 1 : progress < 0.75 ? 2 : 3;
  return { progress, act, pushback };
}

// Evaluate blended act lighting/atmosphere state at progress in [0, 1] and pushback in [0, 1]
export function evalL1Acts(THREE, progress = 0, pushback = 0) {
  const p = clamp(progress, 0, 1);
  const pb = clamp(pushback, 0, 1);
  let a, b, u;
  if (p <= 0.5) {
    a = L1_ACTS_SPEC.act1;
    b = L1_ACTS_SPEC.act2;
    u = p * 2;
  } else {
    a = L1_ACTS_SPEC.act2;
    b = L1_ACTS_SPEC.act3;
    u = (p - 0.5) * 2;
  }

  const blend = (k) => lerp(a[k], b[k], u);
  const skyTop = lerpHex(THREE, a.skyTop, b.skyTop, u);
  const skyHor = lerpHex(THREE, a.skyHor, b.skyHor, u);
  const fogColor = lerpHex(THREE, a.fogColor, b.fogColor, u);
  const hemiColor = lerpHex(THREE, a.hemiColor, b.hemiColor, u);
  const hemiGround = lerpHex(THREE, a.hemiGround, b.hemiGround, u);
  const sunColor = lerpHex(THREE, a.sunColor, b.sunColor, u);
  const skylineTint = lerpHex(THREE, a.skylineTint, b.skylineTint, u);
  const gradeTint = lerpHex(THREE, a.gradeTint, b.gradeTint, u);

  let state = {
    progress: p,
    pushback: pb,
    act: p < 0.25 ? 1 : p < 0.75 ? 2 : 3,
    skyTop,
    skyHor,
    skyMix: blend('skyMix'),
    fogColor,
    fogNear: blend('fogNear'),
    fogFar: blend('fogFar'),
    hemiColor,
    hemiGround,
    hemiMul: blend('hemiMul'),
    sunColor,
    sunMul: blend('sunMul'),
    skylineTint,
    skylineMix: blend('skylineMix'),
    counterSunMode: p < 0.22 ? 'hidden' : p < 0.42 ? 'smudge' : 'full',
    counterSunAzDeg: blend('counterSunAzDeg'),
    counterSunElDeg: blend('counterSunElDeg'),
    gradeTint,
    gradeStrength: blend('gradeStrength'),
    evilTintStrength: blend('evilTintStrength'),
  };

  // Blend in gentle post-lamp pushback during Act 3
  if (pb > 0.001 && p > 0.65) {
    const r = L1_ACTS_SPEC.act3Relieved;
    const k = pb * smoothstep(0.65, 0.9, p);
    state.skyTop.lerp(new THREE.Color(r.skyTop), k);
    state.skyHor.lerp(new THREE.Color(r.skyHor), k);
    state.fogColor.lerp(new THREE.Color(r.fogColor), k);
    state.hemiColor.lerp(new THREE.Color(r.hemiColor), k);
    state.hemiGround.lerp(new THREE.Color(r.hemiGround), k);
    state.sunColor.lerp(new THREE.Color(r.sunColor), k);
    state.skylineTint.lerp(new THREE.Color(r.skylineTint), k);
    state.gradeTint.lerp(new THREE.Color(r.gradeTint), k);
    state.skyMix = lerp(state.skyMix, r.skyMix, k);
    state.fogNear = lerp(state.fogNear, r.fogNear, k);
    state.fogFar = lerp(state.fogFar, r.fogFar, k);
    state.hemiMul = lerp(state.hemiMul, r.hemiMul, k);
    state.sunMul = lerp(state.sunMul, r.sunMul, k);
    state.skylineMix = lerp(state.skylineMix, r.skylineMix, k);
    state.counterSunElDeg = lerp(state.counterSunElDeg, r.counterSunElDeg, k);
    state.gradeStrength = lerp(state.gradeStrength, r.gradeStrength, k);
    state.evilTintStrength = lerp(state.evilTintStrength, r.evilTintStrength, k);
  }

  return state;
}

// Compute unit Vector3 direction for the Counter-Sun from azimuth/elevation degrees
export function counterSunDir(THREE, azDeg, elDeg, out) {
  const az = azDeg * Math.PI / 180;
  const el = elDeg * Math.PI / 180;
  const ce = Math.cos(el);
  const v = out || new THREE.Vector3();
  return v.set(Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce).normalize();
}

// Apply evaluated act state cleanly onto the live game scene/lights/skyline/counterSun
export function applyL1Acts(THREE, ctx, actState) {
  if (!actState) return;
  const blend = clamp(actState.progress * 1.15, 0, 1);

  // 1) Theme/Sky/Fog update (subtle grade so dawn transitions smoothly into rose-violet)
  if (ctx.theme) {
    ctx.theme.skyTop.copy(actState.skyTop);
    ctx.theme.skyHor.copy(actState.skyHor);
    ctx.theme.skyMix = actState.skyMix;
    ctx.theme.fog.copy(actState.fogColor);
    ctx.theme.fogNear = actState.fogNear;
    ctx.theme.fogFar = actState.fogFar;
  }
  if (ctx.skyU) {
    ctx.skyU.uTop.value.lerp(actState.skyTop, 0.35 + 0.35 * blend);
    ctx.skyU.uHor.value.lerp(actState.skyHor, 0.35 + 0.35 * blend);
  }
  if (ctx.fog) {
    ctx.fog.color.lerp(actState.fogColor, 0.45);
    ctx.fog.near = actState.fogNear;
    ctx.fog.far = actState.fogFar;
  }

  // 2) Lights (preserve exact Mobile/Low greyscale ladder: sun ~180, shade 50-60)
  if (ctx.hemi) {
    ctx.hemi.color.lerp(actState.hemiColor, 0.45 * blend);
    ctx.hemi.groundColor.lerp(actState.hemiGround, 0.45 * blend);
    ctx.hemi.intensity *= actState.hemiMul;
  }
  if (ctx.sun) {
    ctx.sun.color.lerp(actState.sunColor, 0.42 * blend);
    ctx.sun.intensity *= actState.sunMul;
  }

  // 3) Skyline ring tint + fog sync
  if (ctx.skyline) {
    if (ctx.fog) ctx.skyline.setFogColor(ctx.fog.color);
    ctx.skyline.setTint(actState.skylineTint, actState.skylineMix);
  }

  // 4) Reuse v7fx Counter-Sun (never invents a new sun system)
  if (ctx.counterSun && ctx.camera && ctx.sunDir) {
    const csDir = counterSunDir(THREE, actState.counterSunAzDeg, actState.counterSunElDeg, ctx._csDir);
    ctx.counterSun.clearRoom();
    ctx.counterSun.update(ctx.camera, ctx.sunDir, {
      mode: actState.counterSunMode,
      dir: csDir,
      eclipse: 0,
    });
  }
}
