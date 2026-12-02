// Lumen per-biome skyline backdrop: 3 concentric low-poly pastel hill/treeline/village rings.
// Single merged BufferGeometry = 1 draw call, < 3.5k tris, fog:false-safe, no shadows.
// Supports dynamic act-based horizon tinting via setTint(color, mix) and setFogColor(color).

export const SKYLINE_PRESETS = {
  'dawn-meadow': {
    fogColor: 0xc8dfd0,
    rings: [
      {
        // Mid rolling hills with gentle treeline scallops + distant village gable silhouettes
        radius: 295,
        segments: 96,
        baseY: -12,
        minH: 15,
        maxH: 38,
        freqA: 4,
        freqB: 11,
        treeBumps: 3.0,
        villageCount: 3,
        botColor: 0x9cb8a6,
        topColor: 0x86a69c,
        fogBlend: 0.36,
      },
      {
        // Far misty meadow ridge
        radius: 405,
        segments: 84,
        baseY: -16,
        minH: 26,
        maxH: 56,
        freqA: 3,
        freqB: 7,
        treeBumps: 1.5,
        villageCount: 0,
        botColor: 0xaab8c8,
        topColor: 0x94a8c4,
        fogBlend: 0.62,
      },
      {
        // Distant lavender-rose dawn mountain silhouette fading into horizon haze
        // Kept <= 80 m at R=525 m (~8.6 deg) so low-west Counter-Sun (11-20 deg) always sits clearly above horizon
        radius: 525,
        segments: 72,
        baseY: -22,
        minH: 36,
        maxH: 78,
        freqA: 2,
        freqB: 5,
        treeBumps: 0.0,
        villageCount: 0,
        botColor: 0xc2c2d6,
        topColor: 0xb6b2cf,
        fogBlend: 0.80,
      },
    ],
  },
  'elder-canopy': {
    fogColor: 0x9ab89e,
    rings: [
      { radius: 270, segments: 84, baseY: -14, minH: 28, maxH: 64, freqA: 5, freqB: 13, treeBumps: 5.5, villageCount: 0, botColor: 0x628072, topColor: 0x4f6d64, fogBlend: 0.42 },
      { radius: 395, segments: 72, baseY: -18, minH: 48, maxH: 96, freqA: 3, freqB: 8, treeBumps: 2.0, villageCount: 0, botColor: 0x7c969a, topColor: 0x6c8692, fogBlend: 0.68 },
    ],
  },
};

function ridgeHeight(angle, r, seed) {
  const a = angle + seed * 0.73;
  const w1 = 0.5 + 0.5 * Math.sin(a * r.freqA + 0.8);
  const w2 = 0.5 + 0.5 * Math.sin(a * r.freqB + 2.1 + seed);
  const w3 = 0.5 + 0.5 * Math.cos(a * (r.freqB + 4) - 1.3);
  let h = r.minH + (r.maxH - r.minH) * (0.52 * w1 + 0.33 * w2 + 0.15 * w3);
  if (r.treeBumps > 0) {
    // Soft scalloped treeline crown silhouettes on mid hills
    const crown = Math.abs(Math.sin(a * 42 + seed * 3.1)) * 0.65 + Math.abs(Math.cos(a * 67)) * 0.35;
    h += crown * r.treeBumps;
  }
  return h;
}

export function buildSkyline(THREE, opts = {}) {
  const biome = opts.biome || 'dawn-meadow';
  const preset = typeof biome === 'string'
    ? (SKYLINE_PRESETS[biome] || SKYLINE_PRESETS['dawn-meadow'])
    : biome;
  const center = opts.center || [0, 0];
  const seed = opts.seed ?? 17;

  const pos = [];
  const col = [];
  const fogW = []; // per-vertex atmospheric fog weight (0..1)
  const idx = [];

  const cBot = new THREE.Color();
  const cTop = new THREE.Color();

  preset.rings.forEach((ring, ri) => {
    const seg = ring.segments;
    cBot.set(ring.botColor);
    cTop.set(ring.topColor);
    const baseVert = pos.length / 3;

    // 2 vertical tiers: bottom skirt -> ridge crest (inward-facing cylinder strip)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rx = ca * ring.radius;
      const rz = sa * ring.radius;
      const h = ridgeHeight(a, ring, seed + ri * 11);

      // Bottom vertex (blends heavily into horizon mist)
      pos.push(rx, ring.baseY, rz);
      col.push(cBot.r, cBot.g, cBot.b);
      fogW.push(Math.min(1, ring.fogBlend + 0.28));

      // Crest vertex (keeps clean pastel hill silhouette against sky)
      pos.push(rx, h, rz);
      col.push(cTop.r, cTop.g, cTop.b);
      fogW.push(ring.fogBlend);
    }

    for (let i = 0; i < seg; i++) {
      const b0 = baseVert + i * 2;
      const t0 = b0 + 1;
      const b1 = b0 + 2;
      const t1 = b0 + 3;
      // Inward-facing triangles (visible from inside the valley)
      idx.push(b0, t0, t1, b0, t1, b1);
    }

    // Optional tiny distant village gable/spire silhouettes on the mid ridge (cheap 6-tri cottages)
    if (ring.villageCount > 0) {
      const vCol = new THREE.Color(ring.topColor).lerp(new THREE.Color(0xeedcc8), 0.35);
      const roofCol = new THREE.Color(ring.topColor).lerp(new THREE.Color(0xc88a82), 0.42);
      const placedAngles = [-0.62, 0.45, 2.38]; // scenic bearings: west ridge, east ridge, far north-west
      for (let v = 0; v < Math.min(ring.villageCount, placedAngles.length); v++) {
        const ang0 = placedAngles[v];
        for (let k = -1; k <= 1; k++) {
          const a = ang0 + k * 0.032;
          const h = ridgeHeight(a, ring, seed + ri * 11) - 1.2;
          const rIn = ring.radius - 4;
          const cx = Math.cos(a) * rIn;
          const cz = Math.sin(a) * rIn;
          // Tangent along ring
          const tx = -Math.sin(a), tz = Math.cos(a);
          const hw = (k === 0 ? 4.2 : 3.0);
          const bh = (k === 0 ? 7.5 : 5.0);
          const rh = (k === 0 ? 5.2 : 3.4);
          const bv = pos.length / 3;
          // Wall quad (facing center)
          pos.push(
            cx - tx * hw, h, cz - tz * hw,
            cx + tx * hw, h, cz + tz * hw,
            cx + tx * hw, h + bh, cz + tz * hw,
            cx - tx * hw, h + bh, cz - tz * hw,
            // Roof gable peak
            cx, h + bh + rh, cz
          );
          for (let j = 0; j < 4; j++) { col.push(vCol.r, vCol.g, vCol.b); fogW.push(ring.fogBlend + 0.08); }
          col.push(roofCol.r, roofCol.g, roofCol.b); fogW.push(ring.fogBlend + 0.05);
          idx.push(bv, bv + 2, bv + 1, bv, bv + 3, bv + 2, bv + 3, bv + 4, bv + 2);
        }
      }
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aFogW', new THREE.Float32BufferAttribute(fogW, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();

  const uniforms = {
    uFogCol: { value: new THREE.Color(opts.fogColor ?? preset.fogColor) },
    uTintCol: { value: new THREE.Color(0xffffff) },
    uTintMix: { value: 0.0 },
  };

  // Unlit, fog:false-safe custom shader: crisp atmospheric perspective, zero shadow cost, 1 draw call
  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute float aFogW;
      varying vec3 vCol;
      varying float vFogW;
      void main() {
        vCol = color;
        vFogW = aFogW;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uFogCol;
      uniform vec3 uTintCol;
      uniform float uTintMix;
      varying vec3 vCol;
      varying float vFogW;
      void main() {
        vec3 base = mix(vCol, uTintCol, uTintMix * (0.45 + 0.55 * vFogW));
        vec3 c = mix(base, uFogCol, clamp(vFogW, 0.0, 0.92));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `Skyline_${typeof biome === 'string' ? biome : 'custom'}`;
  mesh.position.set(center[0], 0, center[1]);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    setFogColor(c) { uniforms.uFogCol.value.copy(c); },
    setTint(hexOrColor, mix = 0) {
      if (hexOrColor && hexOrColor.isColor) uniforms.uTintCol.value.copy(hexOrColor);
      else uniforms.uTintCol.value.set(hexOrColor);
      uniforms.uTintMix.value = Math.max(0, Math.min(1, mix));
    },
    stats: {
      calls: 1,
      tris: idx.length / 3,
      rings: preset.rings.length,
    },
  };
}
