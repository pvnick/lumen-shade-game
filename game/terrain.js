// Lumen v7 grounded terrain engine: heightfield queries (exact v00->v11 triangle-match groundAt / normalAt),
// chunked mobile-friendly terrain mesh, walkable slope/auto-step/cliff-wall/polygon-bounds collision,
// and fast heightfield sun raymarching for terrain self-occlusion.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function signedPolyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]);
  }
  return a * 0.5;
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function closestOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-10 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  const cx = ax + dx * t, cz = az + dz * t;
  const ex = px - cx, ez = pz - cz;
  return { cx, cz, distSq: ex * ex + ez * ez, dx, dz, len: Math.sqrt(l2) };
}

function normalizePolygon(raw, oxOff, ozOff) {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  if (!Array.isArray(raw[0])) return null;
  const pts = raw.map(p => [p[0] + oxOff, p[1] + ozOff]);
  // Ensure CCW winding in XZ (positive signed area) so left-hand normal (-dz, dx) always points INWARD
  if (signedPolyArea(pts) < 0) pts.reverse();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const edges = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if (a[0] < x0) x0 = a[0];
    if (a[0] > x1) x1 = a[0];
    if (a[1] < z0) z0 = a[1];
    if (a[1] > z1) z1 = a[1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    // With positive area (x_j*z_i - x_i*z_j > 0 -> CCW in (x,z)), interior is to the LEFT of edge a->b: (-dz/len, dx/len)
    edges.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], inX: -dz / len, inZ: dx / len, len });
  }
  return { pts, edges, bbox: [x0, x1, z0, z1] };
}

export function createTerrain(spec, worldOrigin = [0, 0], fallbackBounds = null) {
  if (!spec) return null;
  const [WOX, WOZ] = worldOrigin || [0, 0];
  const rawOrigin = spec.origin || [0, 0];
  const size = spec.size || [64, 64];
  const width = Math.max(1, Number(size[0]) || 64);
  const depth = Math.max(1, Number(size[1]) || 64);
  const res = Math.max(0.1, Number(spec.res) || 2);

  // Determine whether spec.origin is local to def.origin or already world-space
  let shiftX = 0, shiftZ = 0;
  if (spec.local === true) {
    shiftX = WOX; shiftZ = WOZ;
  } else if (spec.local === false || spec.worldSpace === true) {
    shiftX = 0; shiftZ = 0;
  } else if ((WOX !== 0 || WOZ !== 0) && Math.abs(rawOrigin[0] - WOX) > 2000 && Math.abs(rawOrigin[0]) < 2000) {
    shiftX = WOX; shiftZ = WOZ;
  }
  const ox = rawOrigin[0] + shiftX;
  const oz = rawOrigin[1] + shiftZ;

  // Resolve grid vertex counts (nx, nz) and populate Float32Array heights (row-major: iz * nx + ix)
  let cellsX = Math.max(1, Math.round(width / res));
  let cellsZ = Math.max(1, Math.round(depth / res));
  let nx = cellsX + 1;
  let nz = cellsZ + 1;
  let heights;

  const rawH = spec.heights;
  if (typeof rawH === 'function') {
    heights = new Float32Array(nx * nz);
    const dx = width / cellsX;
    const dz = depth / cellsZ;
    for (let iz = 0; iz < nz; iz++) {
      const wz = oz + iz * dz;
      const lz = wz - WOZ;
      for (let ix = 0; ix < nx; ix++) {
        const wx = ox + ix * dx;
        const lx = wx - WOX;
        heights[iz * nx + ix] = Number(rawH(lx, lz, wx, wz)) || 0;
      }
    }
  } else if (Array.isArray(rawH) && Array.isArray(rawH[0])) {
    nz = rawH.length;
    nx = rawH[0].length;
    cellsX = Math.max(1, nx - 1);
    cellsZ = Math.max(1, nz - 1);
    heights = new Float32Array(nx * nz);
    for (let iz = 0; iz < nz; iz++) {
      const row = rawH[iz];
      for (let ix = 0; ix < nx; ix++) {
        heights[iz * nx + ix] = Number(row[ix]) || 0;
      }
    }
  } else if (rawH && typeof rawH.length === 'number') {
    if (rawH.length === cellsX * cellsZ && cellsX > 1 && cellsZ > 1) {
      nx = cellsX;
      nz = cellsZ;
      cellsX = nx - 1;
      cellsZ = nz - 1;
    }
    heights = new Float32Array(nx * nz);
    const nCopy = Math.min(rawH.length, heights.length);
    for (let i = 0; i < nCopy; i++) heights[i] = Number(rawH[i]) || 0;
  } else {
    heights = new Float32Array(nx * nz);
  }

  const resX = width / cellsX;
  const resZ = depth / cellsZ;
  const invResX = 1 / resX;
  const invResZ = 1 / resZ;

  let minH = Infinity, maxH = -Infinity;
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i];
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  if (!isFinite(minH)) { minH = 0; maxH = 0; }

  // Walkable bounds (polygon and/or rect)
  const bShiftX = spec.boundsWorldSpace ? 0 : shiftX;
  const bShiftZ = spec.boundsWorldSpace ? 0 : shiftZ;
  let walkPoly = null;
  let walkRect = [ox, ox + width, oz, oz + depth];
  let cliffLip = 0;
  const rawBounds = spec.bounds ?? fallbackBounds;
  if (rawBounds) {
    if (Array.isArray(rawBounds) && rawBounds.length >= 3 && Array.isArray(rawBounds[0])) {
      walkPoly = normalizePolygon(rawBounds, bShiftX, bShiftZ);
    } else if (Array.isArray(rawBounds) && rawBounds.length === 4 && typeof rawBounds[0] === 'number') {
      walkRect = [
        rawBounds[0] + bShiftX,
        rawBounds[1] + bShiftX,
        rawBounds[2] + bShiftZ,
        rawBounds[3] + bShiftZ,
      ];
    } else if (typeof rawBounds === 'object') {
      const polyArr = rawBounds.walkable || rawBounds.polygon || rawBounds.points;
      if (Array.isArray(polyArr)) {
        walkPoly = normalizePolygon(polyArr, bShiftX, bShiftZ);
      }
      if (typeof rawBounds.lips === 'number' && rawBounds.lips > 0) {
        cliffLip = rawBounds.lips;
      }
      if (Array.isArray(rawBounds.rect) && rawBounds.rect.length === 4) {
        walkRect = [
          rawBounds.rect[0] + bShiftX,
          rawBounds.rect[1] + bShiftX,
          rawBounds.rect[2] + bShiftZ,
          rawBounds.rect[3] + bShiftZ,
        ];
      }
    }
  }
  if (walkPoly) {
    walkRect = [
      Math.max(walkRect[0], walkPoly.bbox[0]),
      Math.min(walkRect[1], walkPoly.bbox[1]),
      Math.max(walkRect[2], walkPoly.bbox[2]),
      Math.min(walkRect[3], walkPoly.bbox[3]),
    ];
  }

  const maxSlopeDeg = spec.maxSlopeDeg ?? spec.maxSlope ?? 20;
  const minNy = Math.cos(maxSlopeDeg * Math.PI / 180);
  const maxSlopeTan = Math.tan(maxSlopeDeg * Math.PI / 180);
  const stepHeight = spec.stepHeight ?? 0.45;
  const defaultSurface = typeof spec.surface === 'string' ? spec.surface : 'grass';
  const surfaceFn = typeof spec.surface === 'function' ? spec.surface : null;
  const surfaceRegions = Array.isArray(spec.surfaces) ? spec.surfaces : null;
  const triV00V11 = spec.triangulation !== 'bilinear';

  // Height sample at world (x, z) — exact v00->v11 triangle match by default (matches rendered mesh to 0.000 m)
  function groundAt(x, z) {
    const gx = clamp((x - ox) * invResX, 0, cellsX);
    const gz = clamp((z - oz) * invResZ, 0, cellsZ);
    const ix = Math.min(cellsX - 1, Math.floor(gx));
    const iz = Math.min(cellsZ - 1, Math.floor(gz));
    const fx = gx - ix;
    const fz = gz - iz;
    const row0 = iz * nx;
    const row1 = (iz + 1) * nx;
    const h00 = heights[row0 + ix];
    const h10 = heights[row0 + ix + 1];
    const h01 = heights[row1 + ix];
    const h11 = heights[row1 + ix + 1];
    if (triV00V11) {
      return fz >= fx
        ? h00 + (h11 - h01) * fx + (h01 - h00) * fz
        : h00 + (h10 - h00) * fx + (h11 - h10) * fz;
    }
    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  // Analytic surface normal at world (x, z)
  function normalAt(x, z, out) {
    const gx = clamp((x - ox) * invResX, 0, cellsX);
    const gz = clamp((z - oz) * invResZ, 0, cellsZ);
    const ix = Math.min(cellsX - 1, Math.floor(gx));
    const iz = Math.min(cellsZ - 1, Math.floor(gz));
    const fx = gx - ix;
    const fz = gz - iz;
    const row0 = iz * nx;
    const row1 = (iz + 1) * nx;
    const h00 = heights[row0 + ix];
    const h10 = heights[row0 + ix + 1];
    const h01 = heights[row1 + ix];
    const h11 = heights[row1 + ix + 1];
    let dhdx, dhdz;
    if (triV00V11) {
      if (fz >= fx) {
        dhdx = (h11 - h01) * invResX;
        dhdz = (h01 - h00) * invResZ;
      } else {
        dhdx = (h10 - h00) * invResX;
        dhdz = (h11 - h10) * invResZ;
      }
    } else {
      dhdx = ((h10 - h00) * (1 - fz) + (h11 - h01) * fz) * invResX;
      dhdz = ((h01 - h00) * (1 - fx) + (h11 - h10) * fx) * invResZ;
    }
    const invLen = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
    const nxv = -dhdx * invLen;
    const nyv = invLen;
    const nzv = -dhdz * invLen;
    if (out) {
      out.x = nxv; out.y = nyv; out.z = nzv;
      return out;
    }
    return { x: nxv, y: nyv, z: nzv };
  }

  const _tmpN = { x: 0, y: 1, z: 0 };
  function slopeAt(x, z) {
    normalAt(x, z, _tmpN);
    return Math.acos(clamp(_tmpN.y, -1, 1)) * 180 / Math.PI;
  }

  function inGrid(x, z) {
    return x >= ox && x <= ox + width && z >= oz && z <= oz + depth;
  }

  function inBounds(x, z, margin = 0) {
    if (x < walkRect[0] + margin || x > walkRect[1] - margin || z < walkRect[2] + margin || z > walkRect[3] - margin) {
      return false;
    }
    if (!walkPoly) return true;
    if (!pointInPoly(x, z, walkPoly.pts)) return false;
    if (margin > 0) {
      const m2 = margin * margin;
      for (let i = 0; i < walkPoly.edges.length; i++) {
        const e = walkPoly.edges[i];
        if (closestOnSegment(x, z, e.ax, e.az, e.bx, e.bz).distSq < m2) return false;
      }
    }
    return true;
  }

  function clampToBounds(x, z, r = 0) {
    let px = x, pz = z, clamped = false;
    if (walkPoly) {
      const inside = pointInPoly(px, pz, walkPoly.pts);
      if (!inside) {
        let best = null, bestD2 = Infinity;
        for (let i = 0; i < walkPoly.edges.length; i++) {
          const e = walkPoly.edges[i];
          const c = closestOnSegment(px, pz, e.ax, e.az, e.bx, e.bz);
          if (c.distSq < bestD2) { bestD2 = c.distSq; best = { c, e }; }
        }
        if (best) {
          px = best.c.cx + best.e.inX * (r + 0.02);
          pz = best.c.cz + best.e.inZ * (r + 0.02);
          clamped = true;
        }
      }
      if (r > 0) {
        // Push away from any boundary edge closer than r (2 passes handles concave/sharp corners)
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < walkPoly.edges.length; i++) {
            const e = walkPoly.edges[i];
            const c = closestOnSegment(px, pz, e.ax, e.az, e.bx, e.bz);
            if (c.distSq < r * r) {
              const d = Math.sqrt(c.distSq);
              const ex = px - c.cx, ez = pz - c.cz;
              const dot = ex * e.inX + ez * e.inZ;
              if (d > 1e-6 && dot > 0) {
                px = c.cx + (ex / d) * r;
                pz = c.cz + (ez / d) * r;
              } else {
                px = c.cx + e.inX * r;
                pz = c.cz + e.inZ * r;
              }
              clamped = true;
            }
          }
        }
      }
      if (!pointInPoly(px, pz, walkPoly.pts)) {
        // Fallback: nudge slightly toward polygon centroid if corner push still exited a very acute vertex
        let cx = 0, cz = 0;
        for (const pt of walkPoly.pts) { cx += pt[0]; cz += pt[1]; }
        cx /= walkPoly.pts.length; cz /= walkPoly.pts.length;
        const dx = cx - px, dz = cz - pz, l = Math.hypot(dx, dz) || 1;
        px += (dx / l) * (r + 0.05);
        pz += (dz / l) * (r + 0.05);
        clamped = true;
      }
    } else {
      const nxv = clamp(px, walkRect[0] + r, walkRect[1] - r);
      const nzv = clamp(pz, walkRect[2] + r, walkRect[3] - r);
      if (nxv !== px || nzv !== pz) { px = nxv; pz = nzv; clamped = true; }
    }
    return { x: px, z: pz, clamped };
  }

  function surfaceAt(x, z) {
    if (surfaceFn) {
      normalAt(x, z, _tmpN);
      const s = surfaceFn(x, z, groundAt(x, z), _tmpN.y);
      if (s) return s;
    }
    if (surfaceRegions) {
      const lx = x - shiftX, lz = z - shiftZ;
      for (let i = 0; i < surfaceRegions.length; i++) {
        const rg = surfaceRegions[i];
        if (rg.rect && lx >= rg.rect[0] && lx <= rg.rect[2] && lz >= rg.rect[1] && lz <= rg.rect[3]) return rg.surface;
        if (rg.circle && Math.hypot(lx - rg.circle[0], lz - rg.circle[1]) <= rg.circle[2]) return rg.surface;
      }
    }
    normalAt(x, z, _tmpN);
    if (_tmpN.y < 0.88) return 'stone';
    return defaultSurface;
  }

  // Coarse 4x4 cell max-height grid for fast raycastSun skipping
  const blk = 4;
  const bnx = Math.ceil(cellsX / blk), bnz = Math.ceil(cellsZ / blk);
  const blkMax = new Float32Array(bnx * bnz);
  blkMax.fill(-Infinity);
  for (let iz = 0; iz < nz; iz++) {
    const bz = Math.min(bnz - 1, Math.floor(iz / blk));
    for (let ix = 0; ix < nx; ix++) {
      const bx = Math.min(bnx - 1, Math.floor(ix / blk));
      const h = heights[iz * nx + ix];
      const bi = bz * bnx + bx;
      if (h > blkMax[bi]) blkMax[bi] = h;
      // Also cover neighbor block on exact boundary vertices
      if (ix > 0 && ix % blk === 0 && bx > 0 && h > blkMax[bz * bnx + (bx - 1)]) blkMax[bz * bnx + (bx - 1)] = h;
      if (iz > 0 && iz % blk === 0 && bz > 0 && h > blkMax[(bz - 1) * bnx + bx]) blkMax[(bz - 1) * bnx + bx] = h;
    }
  }
  const blkW = resX * blk, blkD = resZ * blk;

  // Heightfield raymarch for sun / counter-sun self-occlusion.
  // Returns true if the ray from (ox, oy, oz) along unit (dx, dy, dz) hits higher terrain.
  const occludeEnabled = spec.occlude !== false;
  const maxRayDist = spec.maxRayDist ?? 130;
  function raycastSun(rx, ry, rz, dx, dy, dz, maxD = maxRayDist) {
    if (!occludeEnabled) return false;
    if (dy <= 0.005) return true;
    if (ry >= maxH + 0.05) return false;
    const tCap = Math.min(maxD, (maxH - ry + 0.2) / dy);
    if (tCap <= 0.35) return false;
    const baseStep = Math.max(0.6, Math.min(resX, resZ) * 0.5);
    const coarseStep = Math.min(blkW, blkD) * 0.65;
    let t = Math.max(0.4, baseStep * 0.75);
    const xEnd = ox + width, zEnd = oz + depth;
    while (t < tCap) {
      const px = rx + dx * t;
      const pz = rz + dz * t;
      if (px < ox || px > xEnd || pz < oz || pz > zEnd) return false;
      const py = ry + dy * t;
      if (py > maxH + 0.05) return false;
      const bx = Math.min(bnx - 1, Math.floor((px - ox) / blkW));
      const bz = Math.min(bnz - 1, Math.floor((pz - oz) / blkD));
      if (py > blkMax[bz * bnx + bx] + 0.08) {
        t += coarseStep;
        continue;
      }
      const h = groundAt(px, pz);
      if (h > py + 0.08) return true;
      t += t < 18 ? baseStep : t < 45 ? baseStep * 1.6 : baseStep * 2.5;
    }
    return false;
  }

  // Terrain collision resolution for player movement substep.
  // Handles steep faces (> maxSlopeDeg) acting as walls, auto-step up (<= stepHeight),
  // ledges (> stepHeight) acting as walls, downhill slope sliding, and walkable polygon bounds.
  // boxSupportFn(x, z, maxY) returns highest non-terrain collider ground height (or -Infinity).
  const _nA = { x: 0, y: 1, z: 0 };
  const _nB = { x: 0, y: 1, z: 0 };
  function isTerrainBlocked(tx, tz, baseY, boxSupportFn) {
    const th = groundAt(tx, tz);
    if (boxSupportFn) {
      const bg = boxSupportFn(tx, tz, baseY + stepHeight + 0.05);
      if (bg > th - 0.14 && bg <= baseY + stepHeight + 0.05) return false;
    }
    if (th > baseY + stepHeight + 1e-4) return true;
    normalAt(tx, tz, _nB);
    if (_nB.y < minNy && th > baseY + 0.008) {
      // Distinguish a low auto-step (<= stepHeight that levels off) from a sustained steep cliff (> stepHeight)
      const hl = Math.hypot(_nB.x, _nB.z);
      if (hl > 1e-5) {
        const ux = -_nB.x / hl, uz = -_nB.z / hl;
        const hAhead = groundAt(tx + ux * 0.85, tz + uz * 0.85);
        if (hAhead > baseY + stepHeight + 0.1) return true;
      } else {
        return true;
      }
    }
    return false;
  }

  function resolvePlayer(P, prevX, prevY, prevZ, dt, boxSupportFn) {
    const p = P.pos;
    let dx = p.x - prevX, dz = p.z - prevZ;
    const dist = Math.hypot(dx, dz);

    // 1. Check destination and front-perimeter probe against terrain walls / steep slopes
    const thDest = groundAt(p.x, p.z);
    const bgDest = boxSupportFn ? boxSupportFn(p.x, p.z, prevY + stepHeight + 0.05) : -Infinity;
    const onBox = bgDest > thDest - 0.14 && bgDest <= prevY + stepHeight + 0.05;

    if (!onBox && dist > 1e-6) {
      const probeX = p.x + (dx / dist) * (P.r * 0.65);
      const probeZ = p.z + (dz / dist) * (P.r * 0.65);
      const blockedCenter = isTerrainBlocked(p.x, p.z, prevY, boxSupportFn);
      const blockedProbe = !blockedCenter && (groundAt(probeX, probeZ) > prevY + stepHeight + 0.12) && isTerrainBlocked(probeX, probeZ, prevY, boxSupportFn);

      if (blockedCenter || blockedProbe) {
        const sx = blockedCenter ? p.x : probeX;
        const sz = blockedCenter ? p.z : probeZ;
        normalAt(sx, sz, _nA);
        let hl = Math.hypot(_nA.x, _nA.z);
        let nx = hl > 1e-5 ? _nA.x / hl : -dx / dist;
        let nz = hl > 1e-5 ? _nA.z / hl : -dz / dist;
        // Make sure normal pushes back against motion
        if (dx * nx + dz * nz > 0) { nx = -dx / dist; nz = -dz / dist; }
        // Project motion onto tangent perpendicular to uphill wall normal
        const into = dx * (-nx) + dz * (-nz);
        const slideX = prevX + dx + nx * into;
        const slideZ = prevZ + dz + nz * into;
        if (!isTerrainBlocked(slideX, slideZ, prevY, boxSupportFn)) {
          p.x = slideX;
          p.z = slideZ;
        } else {
          // Binary search safe fraction along original movement
          let lo = 0, hi = 1;
          for (let it = 0; it < 5; it++) {
            const mid = (lo + hi) * 0.5;
            if (isTerrainBlocked(prevX + dx * mid, prevZ + dz * mid, prevY, boxSupportFn)) hi = mid;
            else lo = mid;
          }
          p.x = prevX + dx * lo;
          p.z = prevZ + dz * lo;
        }
        // Cancel uphill velocity component so player slides cleanly
        const vInto = P.vel.x * (-nx) + P.vel.z * (-nz);
        if (vInto > 0) {
          P.vel.x += nx * vInto;
          P.vel.z += nz * vInto;
        }
      }
    }

    // 2. If player lands or stands on a sustained steep face (> maxSlopeDeg), slide gently downhill
    const thNow = groundAt(p.x, p.z);
    const bgNow = boxSupportFn ? boxSupportFn(p.x, p.z, p.y + stepHeight + 0.05) : -Infinity;
    const supportedByBox = bgNow > thNow - 0.14 && bgNow <= p.y + stepHeight + 0.05;
    if (!supportedByBox && p.y <= thNow + 0.12 && P.vel.y <= 0.1) {
      normalAt(p.x, p.z, _nA);
      if (_nA.y < minNy) {
        const hl = Math.hypot(_nA.x, _nA.z);
        if (hl > 1e-5) {
          const ux = -_nA.x / hl, uz = -_nA.z / hl;
          const hAhead = groundAt(p.x + ux * 0.85, p.z + uz * 0.85);
          if (hAhead > p.y + stepHeight + 0.1) {
            const slideSpd = clamp((minNy - _nA.y) * 18, 1.5, 6.5);
            p.x += (_nA.x / hl) * slideSpd * dt;
            p.z += (_nA.z / hl) * slideSpd * dt;
          }
        }
      }
    }

    // 3. Enforce walkable polygon / cliff bounds so player can never fall out of the world
    const cl = clampToBounds(p.x, p.z, P.r);
    if (cl.clamped) {
      p.x = cl.x;
      p.z = cl.z;
    }
  }

  // Deterministic cheap hash for subtle painterly vertex-color variation
  function hash2(x, z) {
    const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // Chunked THREE.Group mesh builder (low draw calls, mobile-friendly stride LOD, shadows + vertex shading)
  function buildMesh(K, opts = {}) {
    const { THREE } = K;
    const isHigh = (opts.quality ?? K.quality) === 'high';
    const stride = opts.stride ?? (spec.lodStride != null && !isHigh
      ? spec.lodStride
      : (!isHigh && (cellsX * cellsZ > 4500 || Math.min(resX, resZ) < 1.5) ? 2 : 1));
    const chunkCells = opts.chunkCells ?? spec.chunkCells ?? (isHigh ? 32 : 48);
    const tileSize = spec.tileSize ?? 8;

    const baseHex = spec.color ?? (defaultSurface === 'stone' ? 0xb4afa2 : defaultSurface === 'moss' ? 0x6c8868 : 0x7ea664);
    const cliffHex = spec.cliffColor ?? 0x767068;
    const lowHex = spec.lowColor ?? 0x5c7d52;
    const highHex = spec.highColor ?? 0xa8bc7c;
    const pathHex = spec.pathColor ?? 0xc4b084;

    const cBase = new THREE.Color(baseHex);
    const cCliff = new THREE.Color(cliffHex);
    const cLow = new THREE.Color(lowHex);
    const cHigh = new THREE.Color(highHex);
    const cPath = new THREE.Color(pathHex);
    const cTmp = new THREE.Color();

    const texKey = spec.tex || (defaultSurface === 'stone' ? 'stone' : defaultSurface === 'moss' ? 'moss_soil' : 'ground_detail');
    const map = K.dreamTex ? K.dreamTex(texKey, 1) : (K.tex && K.tex.ground);
    const normalMap = K.dreamNormal ? K.dreamNormal(texKey, 1, 2.2) : null;
    const matOpts = {
      color: 0xffffff,
      vertexColors: true,
      roughness: spec.roughness ?? 0.94,
      metalness: 0,
      map,
    };
    if (normalMap) matOpts.normalMap = normalMap;
    const material = new THREE.MeshStandardMaterial(matOpts);
    if (K.v7EvilTint && spec.evilTint !== false) K.v7EvilTint.patch(material);

    const group = new THREE.Group();
    group.name = spec.name || 'Terrain';

    const paths = Array.isArray(spec.paths) ? spec.paths : null;
    function pathWeight(wx, wz) {
      if (!paths || !paths.length) return 0;
      const lx = wx - shiftX, lz = wz - shiftZ;
      let best = 0;
      for (let i = 0; i < paths.length; i++) {
        const pa = paths[i];
        const pts = pa.points || pa;
        const wHalf = (pa.width ?? 3.0) * 0.5;
        if (!Array.isArray(pts) || pts.length < 2) continue;
        for (let j = 0; j < pts.length - 1; j++) {
          const c = closestOnSegment(lx, lz, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]);
          const d = Math.sqrt(c.distSq);
          if (d < wHalf + 1.2) {
            const k = 1 - clamp((d - wHalf * 0.6) / (wHalf * 0.4 + 1.2), 0, 1);
            if (k > best) best = k;
          }
        }
      }
      return best;
    }

    const hSpan = Math.max(1, maxH - minH);
    const castSh = spec.castShadow !== false;
    const chunks = [];
    const stepC = Math.max(1, stride);
    const chunkSpan = Math.max(stepC, Math.floor(chunkCells / stepC) * stepC);

    for (let cz0 = 0; cz0 < cellsZ; cz0 += chunkSpan) {
      const cz1 = Math.min(cellsZ, cz0 + chunkSpan);
      const zs = [];
      for (let iz = cz0; iz < cz1; iz += stepC) zs.push(iz);
      if (zs[zs.length - 1] !== cz1) zs.push(cz1);

      for (let cx0 = 0; cx0 < cellsX; cx0 += chunkSpan) {
        const cx1 = Math.min(cellsX, cx0 + chunkSpan);
        const xs = [];
        for (let ix = cx0; ix < cx1; ix += stepC) xs.push(ix);
        if (xs[xs.length - 1] !== cx1) xs.push(cx1);

        const vnx = xs.length, vnz = zs.length;
        const nVerts = vnx * vnz;
        const positions = new Float32Array(nVerts * 3);
        const normals = new Float32Array(nVerts * 3);
        const uvs = new Float32Array(nVerts * 2);
        const colors = new Float32Array(nVerts * 3);

        for (let j = 0; j < vnz; j++) {
          const iz = zs[j];
          const wz = oz + iz * resZ;
          for (let i = 0; i < vnx; i++) {
            const ix = xs[i];
            const wx = ox + ix * resX;
            const h = heights[iz * nx + ix];
            const vi = j * vnx + i;
            positions[vi * 3] = wx;
            positions[vi * 3 + 1] = h;
            positions[vi * 3 + 2] = wz;
            normalAt(wx, wz, _tmpN);
            normals[vi * 3] = _tmpN.x;
            normals[vi * 3 + 1] = _tmpN.y;
            normals[vi * 3 + 2] = _tmpN.z;
            uvs[vi * 2] = (wx - ox) / tileSize;
            uvs[vi * 2 + 1] = (wz - oz) / tileSize;

            // Vertex color: elevation gradient + cliff rock blend + path tint + subtle organic noise
            const hf = clamp((h - minH) / hSpan, 0, 1);
            cTmp.copy(cLow).lerp(cBase, clamp(hf * 1.4, 0, 1)).lerp(cHigh, clamp((hf - 0.5) * 1.4, 0, 1));
            const slopeBlend = clamp((0.92 - _tmpN.y) / 0.22, 0, 1);
            if (slopeBlend > 0) cTmp.lerp(cCliff, slopeBlend);
            const pw = pathWeight(wx, wz);
            if (pw > 0) cTmp.lerp(cPath, pw * 0.78);
            if (typeof spec.colorAt === 'function') {
              spec.colorAt(wx - shiftX, wz - shiftZ, h, _tmpN.y, cTmp);
            }
            const jitter = 0.94 + 0.12 * hash2(ix, iz);
            colors[vi * 3] = clamp(cTmp.r * jitter, 0, 1);
            colors[vi * 3 + 1] = clamp(cTmp.g * jitter, 0, 1);
            colors[vi * 3 + 2] = clamp(cTmp.b * jitter, 0, 1);
          }
        }

        const nQuads = (vnx - 1) * (vnz - 1);
        const indices = nVerts > 65535 ? new Uint32Array(nQuads * 6) : new Uint16Array(nQuads * 6);
        let ptr = 0;
        for (let j = 0; j < vnz - 1; j++) {
          for (let i = 0; i < vnx - 1; i++) {
            const a = j * vnx + i;
            const b = a + 1;
            const c = a + vnx;
            const d = c + 1;
            // Winding for +Y upward normal along v00 -> v11 diagonal: (a, c, d) and (a, d, b)
            indices[ptr++] = a; indices[ptr++] = c; indices[ptr++] = d;
            indices[ptr++] = a; indices[ptr++] = d; indices[ptr++] = b;
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setIndex(new THREE.BufferAttribute(indices, 1));
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = castSh;
        mesh.receiveShadow = true;
        mesh.userData.isTerrain = true;
        group.add(mesh);
        chunks.push(mesh);
      }
    }

    // Optional outer skirt dropping down so the terrain edge never appears floating
    if (spec.skirt !== false) {
      const skirtDepth = spec.skirtDepth ?? 14;
      const skirtY = minH - skirtDepth;
      const sPos = [], sNor = [], sUv = [], sCol = [], sIdx = [];
      const addEdge = (x0, y0, z0, x1, y1, z1, nxv, nzv) => {
        const base = sPos.length / 3;
        sPos.push(x0, y0, z0, x1, y1, z1, x0, skirtY, z0, x1, skirtY, z1);
        for (let k = 0; k < 4; k++) {
          sNor.push(nxv, 0, nzv);
          sCol.push(cCliff.r * 0.72, cCliff.g * 0.72, cCliff.b * 0.72);
        }
        sUv.push(0, 1, 1, 1, 0, 0, 1, 0);
        sIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      };
      const skStep = Math.max(1, stepC * 2);
      for (let ix = 0; ix < cellsX; ix += skStep) {
        const ix2 = Math.min(cellsX, ix + skStep);
        addEdge(ox + ix * resX, heights[ix], oz, ox + ix2 * resX, heights[ix2], oz, 0, -1);
        const r = cellsZ * nx;
        addEdge(ox + ix2 * resX, heights[r + ix2], oz + depth, ox + ix * resX, heights[r + ix], oz + depth, 0, 1);
      }
      for (let iz = 0; iz < cellsZ; iz += skStep) {
        const iz2 = Math.min(cellsZ, iz + skStep);
        addEdge(ox, heights[iz2 * nx], oz + iz2 * resZ, ox, heights[iz * nx], oz + iz * resZ, -1, 0);
        addEdge(ox + width, heights[iz * nx + cellsX], oz + iz * resZ, ox + width, heights[iz2 * nx + cellsX], oz + iz2 * resZ, 1, 0);
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
      sGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sNor, 3));
      sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
      sGeo.setAttribute('color', new THREE.Float32BufferAttribute(sCol, 3));
      sGeo.setIndex(sIdx);
      sGeo.computeBoundingSphere();
      const sMesh = new THREE.Mesh(sGeo, material);
      sMesh.castShadow = false;
      sMesh.receiveShadow = true;
      sMesh.userData.isTerrain = true;
      group.add(sMesh);
    }

    // Optional bevelled cliff-lip curb strip along walkable polygon rim (1 draw call, non-occluding visual cue)
    if (cliffLip > 0 && walkPoly && walkPoly.edges.length >= 3) {
      const lPos = [], lNor = [], lUv = [], lCol = [], lIdx = [];
      const lipW = cliffLip;
      const lipH = 0.24;
      for (let ei = 0; ei < walkPoly.edges.length; ei++) {
        const e = walkPoly.edges[ei];
        const segs = Math.max(1, Math.ceil(e.len / 4));
        const oxv = -e.inX * lipW, ozv = -e.inZ * lipW;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const x0 = lerp(e.ax, e.bx, t0), z0 = lerp(e.az, e.bz, t0);
          const x1 = lerp(e.ax, e.bx, t1), z1 = lerp(e.az, e.bz, t1);
          const h0 = groundAt(x0, z0), h1 = groundAt(x1, z1);
          const ho0 = groundAt(x0 + oxv, z0 + ozv), ho1 = groundAt(x1 + oxv, z1 + ozv);
          const base = lPos.length / 3;
          lPos.push(
            x0, h0 + 0.04, z0,
            x1, h1 + 0.04, z1,
            x0 + oxv, Math.max(h0 + lipH, ho0 + 0.06), z0 + ozv,
            x1 + oxv, Math.max(h1 + lipH, ho1 + 0.06), z1 + ozv,
          );
          for (let k = 0; k < 4; k++) {
            lNor.push(e.inX * 0.45, 0.89, e.inZ * 0.45);
            lCol.push(cCliff.r * 0.92, cCliff.g * 0.90, cCliff.b * 0.86);
          }
          lUv.push(0, 0, e.len / (segs * tileSize), 0, 0, 0.25, e.len / (segs * tileSize), 0.25);
          lIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
      if (lPos.length) {
        const lGeo = new THREE.BufferGeometry();
        lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
        lGeo.setAttribute('normal', new THREE.Float32BufferAttribute(lNor, 3));
        lGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
        lGeo.setAttribute('color', new THREE.Float32BufferAttribute(lCol, 3));
        lGeo.setIndex(lIdx);
        lGeo.computeBoundingSphere();
        const lMesh = new THREE.Mesh(lGeo, material);
        lMesh.castShadow = false;
        lMesh.receiveShadow = true;
        lMesh.userData.isTerrain = true;
        group.add(lMesh);
      }
    }

    return { group, chunks, material, stride };
  }

  return {
    origin: [ox, oz],
    localOffset: [shiftX, shiftZ],
    size: [width, depth],
    res,
    resX,
    resZ,
    nx,
    nz,
    cellsX,
    cellsZ,
    heights,
    minH,
    maxH,
    surface: defaultSurface,
    maxSlopeDeg,
    minNy,
    maxSlopeTan,
    stepHeight,
    cliffLip,
    occlude: occludeEnabled,
    bounds: walkRect,
    walkPoly,
    groundAt,
    normalAt,
    slopeAt,
    surfaceAt,
    inGrid,
    inBounds,
    clampToBounds,
    raycastSun,
    isTerrainBlocked,
    resolvePlayer,
    buildMesh,
  };
}
