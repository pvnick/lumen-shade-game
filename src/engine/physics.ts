// Player physics, OBB/cylinder/ramp/gap/water collision, vine climbing, and orbit camera controller.
import { activePhysics } from '../levels/physics.js';
import { TUNE } from '../core/tune.js';
import { Vector3 } from '@babylonjs/core/Maths/math';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';

import { clamp, rand, rr, C } from '../core/math.js';
import { consume, held } from '../core/input.js';
import { rayBox } from './lighting.js';
import type {
  BoxCollider,
  CylCollider,
  PlayerState,
  RampCollider,
  WorldInstance,
} from '../types/index.js';

export const STEP = 0.5;

export interface PhysicsDeps {
  getWorld: () => WorldInstance;
  getBoxes: () => BoxCollider[];
  getCyls: () => CylCollider[];
  getRamps: () => RampCollider[];
  getTerrain: () => any;
  getState: () => string;
  getClockT: () => number;
  keys: Record<string, boolean>;
  touchMove: { x: number; y: number };
  sfx: any;
  embers: any;
  flashHint: (text: string, sec?: number) => void;
  capture: boolean;
}

export function createPhysicsEngine(deps: PhysicsDeps) {
  const P: PlayerState = {
    pos: new Vector3(0, 0, -77),
    vel: new Vector3(0, 0, 0),
    r: 0.36,
    h: 1.0,
    ground: true,
    jumps: 0,
    coyote: 0,
    climbing: false,
    touchClimb: null,
    face: 0,
  };

  let landSq = 0;
  let jumpSt = 0; // jump stretch pulse (visual only)
  let landPuffQ = 0; // pending landing puff strength (visual only, consumed by emitLandPuff)
  const laSm = new Vector3(); // smoothed camera look-ahead offset
  let jumpBufferT = 0;
  let sprintHeld = false;
  let waterWadeHint = false;
  let waterSplashArmed = true;
  let waterFaceContact = false;
  let lastGapTakeoff: { x: number; z: number } | null = null;
  let waterSplashT = 0;

  let camYaw = Math.PI;
  let camPitch = 0.22;
  // Default follow distance. Was 7 (camera height above Foto = sin(pitch) * dist, so height scales with it at the same angle); widened ~17% to 8.2.
  let camDist = 8.2;
  let curFovDeg = 60;
  let driveYaw: number | null = null;
  let nudgeT = 0;
  let nudgeDur = 0.85;
  let nudgeSlow = 0;
  const nudgePos = new Vector3();
  const camTmp = new Vector3();
  const camLook = new Vector3();
  const nudgeDir = new Vector3();
  let camAvoidSide = 0;

  function pointInsideCamBox(boxes: BoxCollider[], x: number, y: number, z: number, pad = 0.22): boolean {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.thin || b.noCam) continue;
      if (y < b.y0 - pad || y > b.y1 + pad) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + pad && Math.abs(lz) <= b.hd + pad) return true;
    }
    return false;
  }

  function castCamDist(boxes: BoxCollider[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number): number {
    let d = maxD;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.thin || b.noCam) continue;
      const t = rayBox(b, ox, oy, oz, dx, dy, dz);
      if (t >= 0 && t < d) d = Math.max(0.45, t - 0.3);
    }
    return d;
  }

  function boxLocalXZ(b: BoxCollider, x: number, z: number) {
    const px = x - b.x;
    const pz = z - b.z;
    return { lx: b.c * px - b.s * pz, lz: b.s * px + b.c * pz };
  }

  function emitWaterSplash(x: number, y: number, z: number): void {
    waterFaceContact = true;
    if (!waterSplashArmed) return;
    waterSplashArmed = false;
    waterSplashT = 0.35;
    deps.sfx('splash');
    for (let i = 0; i < 10; i++) {
      const a = rand() * 6.28;
      const sp = rr(0.4, 1.6);
      deps.embers.emit(
        x,
        y + 0.15,
        z,
        Math.cos(a) * sp,
        rr(0.8, 2.2),
        Math.sin(a) * sp,
        rr(0.25, 0.55),
        0.06,
        0.02,
        0.9,
        C(1.6, 1.5, 1.2),
        C(1.3, 1.25, 1.1)
      );
    }
    if (!waterWadeHint) {
      waterWadeHint = true;
      deps.flashHint('Too deep to wade. Jump.', 3);
    }
  }

  function findBoxRampGround(x: number, z: number, maxY: number): number {
    let g = -1e9;
    const boxes = deps.getBoxes();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.lip || b.gap || b.y1 > maxY || b.y1 < g) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) g = b.y1;
    }
    const ramps = deps.getRamps();
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const px = x - r.ax;
      const pz = z - r.az;
      const s = px * r.ux + pz * r.uz;
      if (s < -0.2 || s > r.len + 0.2) continue;
      if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
      const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
      if (h <= maxY + 0.35 && h > g) g = h;
    }
    return g;
  }

  const findGround = Object.assign(
    function findGroundFn(x: number, z: number, maxY: number): number {
      const ter = deps.getTerrain();
      const W = deps.getWorld();
      let g = ter ? -1e9 : W.floorY;
      let surf: string | null = null;
      if (ter) {
        const th = ter.groundAt(x, z);
        if (th <= maxY + 0.02) {
          g = th;
          surf = ter.surfaceAt(x, z);
        }
      }
      const boxes = deps.getBoxes();
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.lip || b.gap || b.y1 > maxY || b.y1 < g || (b.y1 === g && (!b.surface || surf))) continue;
        const px = x - b.x;
        const pz = z - b.z;
        const lx = b.c * px - b.s * pz;
        const lz = b.s * px + b.c * pz;
        if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) {
          g = b.y1;
          surf = b.surface || null;
        }
      }
      const ramps = deps.getRamps();
      for (let i = 0; i < ramps.length; i++) {
        const r = ramps[i];
        const px = x - r.ax;
        const pz = z - r.az;
        const s = px * r.ux + pz * r.uz;
        if (s < -0.2 || s > r.len + 0.2) continue;
        if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
        const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
        if (h <= maxY + 0.35 && h > g) {
          g = h;
          surf = r.surface || null;
        }
      }
      const cyls = deps.getCyls();
      for (let i = 0; i < cyls.length; i++) {
        const c = cyls[i];
        if (!c.surface || c.y1 > maxY || c.y1 < g || (c.y1 === g && surf)) continue;
        if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.12) {
          g = c.y1;
          surf = c.surface;
        }
      }
      findGround.surface = surf;
      return g;
    },
    { surface: null as string | null }
  );

  function resolveGapLanding(): void {
    if (deps.getState() !== 'play' || !P.ground) return;
    const p = P.pos;
    const boxes = deps.getBoxes();
    const ter = deps.getTerrain();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.gap) continue;
      const { lx, lz } = boxLocalXZ(b, p.x, p.z);
      if (Math.abs(lx) > b.hw || Math.abs(lz) > b.hd) continue;
      const opts = [
        { d: b.hw - lx, lx: b.hw + P.r + 0.04, lz },
        { d: lx + b.hw, lx: -(b.hw + P.r + 0.04), lz },
        { d: b.hd - lz, lx, lz: b.hd + P.r + 0.04 },
        { d: lz + b.hd, lx, lz: -(b.hd + P.r + 0.04) },
      ];
      let best = Infinity;
      let pick = opts[3];
      const take = lastGapTakeoff;
      const takeLocal = take ? boxLocalXZ(b, take.x, take.z) : null;
      for (const o of opts) {
        if (o.d < best - 1e-4) {
          best = o.d;
          pick = o;
        } else if (Math.abs(o.d - best) <= 1e-4 && takeLocal) {
          const curD = Math.hypot(pick.lx - takeLocal.lx, pick.lz - takeLocal.lz);
          const newD = Math.hypot(o.lx - takeLocal.lx, o.lz - takeLocal.lz);
          if (newD < curD) pick = o;
        }
      }
      p.x = b.x + b.c * pick.lx + b.s * pick.lz;
      p.z = b.z - b.s * pick.lx + b.c * pick.lz;
      const gy = (ter ? ter.groundAt(p.x, p.z) : findGround(p.x, p.z, p.y + 2)) + 0.04;
      p.y = gy;
      // Gentle dry-bank hop instead of jarring dead stop
      P.vel.set(P.vel.x * -0.25, 2.6, P.vel.z * -0.25);
      P.ground = false;
      if (b.water) emitWaterSplash(p.x, p.y, p.z);
      return;
    }
    lastGapTakeoff = { x: p.x, z: p.z };
  }

  function resolveWalls(): void {
    const p = P.pos;
    P.touchClimb = null;
    const ter = deps.getTerrain();
    const stepH = ter ? ter.stepHeight : STEP;
    const boxes = deps.getBoxes();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.gap && !P.ground) continue;
      if (b.gap || b.lip) {
        if (P.climbing || b.y1 <= p.y || b.y0 >= p.y + P.h) continue;
      } else if (b.thin || b.y1 <= p.y + stepH || b.y0 >= p.y + P.h) continue;
      const px = p.x - b.x;
      const pz = p.z - b.z;
      let lx = b.c * px - b.s * pz;
      let lz = b.s * px + b.c * pz;
      const cx = clamp(lx, -b.hw, b.hw);
      const cz = clamp(lz, -b.hd, b.hd);
      const ddx = lx - cx;
      const ddz = lz - cz;
      const d = Math.hypot(ddx, ddz);
      if (d >= P.r) continue;
      let nLx = 0;
      let nLz = 0;
      if (d < 1e-6) {
        const ex = b.hw - Math.abs(lx);
        const ez = b.hd - Math.abs(lz);
        if (ex < ez) {
          nLx = Math.sign(lx || 1);
          lx = nLx * (b.hw + P.r);
        } else {
          nLz = Math.sign(lz || 1);
          lz = nLz * (b.hd + P.r);
        }
      } else {
        nLx = ddx / d;
        nLz = ddz / d;
        lx = cx + nLx * P.r;
        lz = cz + nLz * P.r;
      }
      p.x = b.x + b.c * lx + b.s * lz;
      p.z = b.z - b.s * lx + b.c * lz;
      // Smooth tangent wall sliding: strip only inward normal velocity so corners never snag
      const wnx = b.c * nLx + b.s * nLz;
      const wnz = -b.s * nLx + b.c * nLz;
      const vInto = -(P.vel.x * wnx + P.vel.z * wnz);
      if (vInto > 0) {
        P.vel.x += wnx * vInto;
        P.vel.z += wnz * vInto;
      }
      if (b.water && P.ground) emitWaterSplash(p.x, p.y, p.z);
    }

    const cyls = deps.getCyls();
    for (let i = 0; i < cyls.length; i++) {
      const c = cyls[i];
      if (c.y1 <= p.y + stepH * 0.6 || c.y0 >= p.y + P.h) continue;
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const m = c.r + P.r;
      if (d < m) {
        const nx = d > 1e-6 ? dx / d : 1;
        const nz = d > 1e-6 ? dz / d : 0;
        p.x = c.x + nx * m;
        p.z = c.z + nz * m;
        const vInto = -(P.vel.x * nx + P.vel.z * nz);
        if (vInto > 0) {
          P.vel.x += nx * vInto;
          P.vel.z += nz * vInto;
        }
        if (c.climb && p.y < c.climbTop) P.touchClimb = c;
      }
    }

    const bd = deps.getWorld().bounds;
    if (bd && bd.length >= 4) {
      p.x = clamp(p.x, bd[0], bd[1]);
      p.z = clamp(p.z, bd[2], bd[3]);
    }
  }

  function updatePlayer(dt: number): void {
    waterFaceContact = false;
    if (waterSplashT > 0) waterSplashT = Math.max(0, waterSplashT - dt);

    let ix = 0;
    let iz = 0;
    const keys = deps.keys;
    if (keys.KeyW || keys.ArrowUp) iz += 1;
    if (keys.KeyS || keys.ArrowDown) iz -= 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    ix += deps.touchMove.x;
    iz -= deps.touchMove.y;
    const il = Math.hypot(ix, iz);
    if (il > 1) {
      ix /= il;
      iz /= il;
    }

    const my = deps.capture && driveYaw !== null ? driveYaw : camYaw;
    const fx = -Math.sin(my);
    const fz = -Math.cos(my);
    const rx = Math.cos(my);
    const rz = -Math.sin(my);
    const wx = fx * iz + rx * ix;
    const wz = fz * iz + rz * ix;

    sprintHeld = !!(keys.ShiftLeft || keys.ShiftRight || held('sprint'));
    let speed = (sprintHeld ? activePhysics().movement.sprintMul : 1) * TUNE.walkSpeed;
    const W = deps.getWorld();
    if (W.mechanics && W.mechanics.speedMul) speed *= W.mechanics.speedMul(P.pos, deps.getClockT(), W.sw);
    if (W.sandbox && W.sandbox.speedMul) speed *= W.sandbox.speedMul();
    const ter = deps.getTerrain();

    // Gentle slope-aware momentum boost downhill (makes rolling meadows feel alive!)
    if (P.ground && ter && Math.hypot(wx, wz) > 0.1) {
      const tn = ter.normalAt(P.pos.x, P.pos.z);
      const downhill = wx * tn.x + wz * tn.z; // >0 moving downhill
      if (downhill > 0.05) speed *= 1 + Math.min(0.08, downhill * 0.25);
    }

    // Crisp acceleration, snappy braking, responsive turnaround & controlled air steering
    const hasInput = Math.hypot(wx, wz) > 0.08;
    const curSpd = Math.hypot(P.vel.x, P.vel.z);
    const reversing = hasInput && curSpd > 1.0 && (wx * P.vel.x + wz * P.vel.z) < 0;
    const rate = P.ground
      ? (reversing ? 28 * (TUNE.decel / 24) : hasInput ? TUNE.accel : TUNE.decel)
      : (hasInput ? TUNE.airControl : TUNE.airDrag);
    const k = 1 - Math.exp(-dt * rate);
    P.vel.x += (wx * speed - P.vel.x) * k;
    P.vel.z += (wz * speed - P.vel.z) * k;
    if (hasInput) {
      const tf = Math.atan2(wx, wz);
      let d = tf - P.face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      P.face += d * Math.min(1, dt * 14);
    }

    P.climbing = false;
    if (P.touchClimb && il > 0.3) {
      const c = P.touchClimb;
      const tx = c.x - P.pos.x;
      const tz = c.z - P.pos.z;
      const tl = Math.hypot(tx, tz) || 1;
      if ((tx * wx + tz * wz) / tl > 0.3 && P.pos.y < c.climbTop - 0.3) {
        P.climbing = true;
        P.vel.y = 4.6;
        P.jumps = 0;
      }
    }

    // Coyote time (0.14s) + Jump buffer (0.14s) for ultra-responsive brook/log/ledge jumps!
    P.coyote = P.ground ? TUNE.coyoteMs / 1000 : Math.max(0, P.coyote - dt);
    if (consume('jump')) jumpBufferT = TUNE.jumpBufferMs / 1000;
    else if (jumpBufferT > 0) jumpBufferT = Math.max(0, jumpBufferT - dt);

    if (jumpBufferT > 0) {
      if (P.ground || P.coyote > 0 || P.climbing) {
        P.vel.y = TUNE.jumpImpulse;
        jumpSt = 1;
        P.jumps = 1;
        P.ground = false;
        P.coyote = 0;
        jumpBufferT = 0;
        deps.sfx('jump');
      } else if (P.jumps < 2) {
        P.vel.y = TUNE.jumpImpulse * activePhysics().movement.doubleJumpMul;
        jumpSt = 0.8;
        P.jumps = 2;
        jumpBufferT = 0;
        deps.sfx('jump', { rate: 1.2 });
        for (let i = 0; i < 14; i++) {
          deps.embers.emit(
            P.pos.x,
            P.pos.y + 0.2,
            P.pos.z,
            rr(-1.6, 1.6),
            rr(-0.9, 0.2),
            rr(-1.6, 1.6),
            0.5,
            0.07,
            0.01,
            0.85,
            C(2.8, 2.3, 1.3),
            C(1.0, 0.65, 0.3)
          );
        }
      }
    }

    // Asymmetric gravity: crisp short-hop cut on jump release, subtle apex hang, grounded fall!
    if (!P.climbing) {
      {
        const jumpDown = !!(keys.Space || held('jumpHeld'));
        const nearApex = !P.ground && Math.abs(P.vel.y) < 1.25;
        const GR = activePhysics().movement.gravity; // level physics (PHYSICS_BASE: 16.5 / 21.5 / 35 / 30.5)
        const grav = nearApex
          ? GR.apex
          : P.vel.y > 0
            ? (jumpDown ? GR.riseHeld : GR.riseCut)
            : GR.fall;
        P.vel.y -= grav * TUNE.gravityMul * dt;
      }
    }
    P.vel.y = Math.max(P.vel.y, -32);

    const sub = 2;
    const h = dt / sub;
    const stepH = ter ? ter.stepHeight : STEP;
    const boxes = deps.getBoxes();

    for (let i = 0; i < sub; i++) {
      const prevX = P.pos.x;
      const prevY = P.pos.y;
      const prevZ = P.pos.z;
      const wasGround = P.ground;
      P.pos.x += P.vel.x * h;
      P.pos.z += P.vel.z * h;
      resolveWalls();
      if (ter) {
        ter.resolvePlayer(P, prevX, prevY, prevZ, h, findBoxRampGround);
        resolveWalls();
      }
      const ny = P.pos.y + P.vel.y * h;
      const g = findGround(P.pos.x, P.pos.z, P.pos.y + stepH);
      const thFloor = ter ? ter.groundAt(P.pos.x, P.pos.z) : -1e9;
      if (P.vel.y <= 0 && ny <= g) {
        if (!P.ground && P.vel.y < -6) {
          landSq = Math.min(1, -P.vel.y / 16);
          deps.sfx('land');
        } else if (!P.ground && P.vel.y < -3.5) {
          landSq = Math.max(landSq, Math.min(1, -P.vel.y / 16) * 0.6);
        }
        if (!P.ground && P.vel.y < -3.5) landPuffQ = Math.max(landPuffQ, Math.min(1, (-P.vel.y - 3.5) / 10));
        P.pos.y = g;
        P.vel.y = 0;
        P.ground = true;
        P.jumps = 0;
      } else if (ter && wasGround && P.vel.y <= 0 && ny > g && P.pos.y - g <= 0.28 && P.pos.y - g >= -stepH) {
        P.pos.y = g;
        P.vel.y = 0;
        P.ground = true;
        P.jumps = 0;
      } else {
        let y2 = ny;
        if (P.vel.y > 0) {
          for (let j = 0; j < boxes.length; j++) {
            const b = boxes[j];
            if (b.gap || b.thin || b.y0 < P.pos.y + P.h - 0.05 || b.y0 > y2 + P.h) continue;
            const px = P.pos.x - b.x;
            const pz = P.pos.z - b.z;
            const lx = b.c * px - b.s * pz;
            const lz = b.s * px + b.c * pz;
            if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) {
              y2 = b.y0 - P.h;
              P.vel.y = 0;
            }
          }
        }
        if (ter && y2 < thFloor) {
          y2 = thFloor;
          if (P.vel.y < 0) P.vel.y = 0;
        }
        P.pos.y = y2;
        P.ground = P.vel.y <= 0 && Math.abs(P.pos.y - g) < 0.02;
      }
      resolveGapLanding();
    }

    if (!waterFaceContact && waterSplashT <= 0) waterSplashArmed = true;
  }

  function cameraNudge(pos: Vector3, dur = 0.85, slow = 0.25): void {
    if (deps.capture || !pos) return;
    nudgePos.copyFrom(pos);
    nudgeDur = dur;
    nudgeT = dur;
    nudgeSlow = Math.max(nudgeSlow, slow);
  }

  function tickNudgeSlow(dt: number): number {
    if (nudgeSlow > 0) {
      nudgeSlow = Math.max(0, nudgeSlow - dt);
      return 0.45;
    }
    return 1;
  }

  function updateCamera(camera: UniversalCamera, dt: number, celT: number, snap = false): void {
    const tgt = camTmp.set(P.pos.x, P.pos.y + 1.0, P.pos.z);
    const off = new Vector3(
      Math.sin(camYaw) * Math.cos(camPitch),
      Math.sin(camPitch),
      Math.cos(camYaw) * Math.cos(camPitch)
    );
    // Phones in portrait see far less sideways at the same vertical FOV, and the HUD takes the top: pull back up to 12% more as the aspect drops toward 0.5.
    const aspect = camera.getEngine().getAspectRatio(camera);
    let dist = camDist * (aspect < 1 ? 1 + 0.12 * clamp((1 - aspect) / 0.5, 0, 1) : 1);
    const celAmt = !deps.capture && celT > 0 ? Math.sin(clamp(celT / 1.6, 0, 1) * Math.PI) : 0;
    const horizSpd = Math.hypot(P.vel.x, P.vel.z);
    const wantFov = 60 + clamp((horizSpd - 6.0) * 0.75, 0, 4.5);
    curFovDeg += (wantFov - curFovDeg) * Math.min(1, dt * 8);
    camera.fov = (curFovDeg * Math.PI) / 180;
    dist *= 1 - 0.28 * celAmt;
    const boxes = deps.getBoxes();
    const ter = deps.getTerrain();
    const maxDist = dist;
    dist = castCamDist(boxes, tgt.x, tgt.y, tgt.z, off.x, off.y, off.z, maxDist);
    // If a solid building/wall sits right behind Foto (< 4.5 m), swing/lift the camera smoothly to a clear vantage without mutating camYaw.
    if (!deps.capture && dist < 4.5) {
      let bestOx = off.x;
      let bestOy = off.y;
      let bestOz = off.z;
      let bestDist = dist;
      let bestScore = -1e9;
      let bestSide = camAvoidSide;
      const yawOffs = [0, 0.38, -0.38, 0.78, -0.78, 1.18, -1.18, 1.58, -1.58, 2.05, -2.05, 2.55, -2.55, Math.PI];
      const pitchOffs = [0, 0.24, 0.48];
      for (let pi = 0; pi < pitchOffs.length; pi++) {
        const cp = clamp(camPitch + pitchOffs[pi], -0.25, 1.05);
        const cosP = Math.cos(cp);
        const sinP = Math.sin(cp);
        for (let yi = 0; yi < yawOffs.length; yi++) {
          const dyaw = yawOffs[yi];
          if (pi === 0 && yi === 0) continue;
          const cy = camYaw + dyaw;
          const ox = Math.sin(cy) * cosP;
          const oy = sinP;
          const oz = Math.cos(cy) * cosP;
          const cd = castCamDist(boxes, tgt.x, tgt.y, tgt.z, ox, oy, oz, maxDist);
          if (cd < 2.2) continue;
          const wx = tgt.x + ox * cd;
          const wz = tgt.z + oz * cd;
          const wy = Math.max(tgt.y + oy * cd, ter ? ter.groundAt(wx, wz) + 0.45 : 0.4);
          if (pointInsideCamBox(boxes, wx, wy, wz, 0.25)) continue;
          const side = dyaw === 0 ? 0 : dyaw > 0 ? 1 : -1;
          const clearBonus = cd >= 4.5 ? 20 : 0;
          const sideBonus = camAvoidSide !== 0 && side === camAvoidSide ? 0.45 : 0;
          const score = clearBonus + Math.min(cd, maxDist) * 1.4 - Math.abs(dyaw) * 1.15 - pitchOffs[pi] * 1.6 + sideBonus;
          if (score > bestScore) {
            bestScore = score;
            bestDist = cd;
            bestOx = ox;
            bestOy = oy;
            bestOz = oz;
            bestSide = side;
          }
        }
      }
      if (bestDist > dist + 0.5) {
        off.set(bestOx, bestOy, bestOz);
        dist = bestDist;
        if (bestSide !== 0) camAvoidSide = bestSide;
      }
    } else if (dist >= 5.0) {
      camAvoidSide = 0;
    }
    const want = tgt.add(off.scale(dist));
    const camFloor = ter ? ter.groundAt(want.x, want.z) + 0.45 : 0.4;
    want.y = Math.max(want.y, camFloor);
    if (snap) {
      camera.position.copyFrom(want);
    } else {
      const rate = Math.max(1, TUNE.camSmooth) * (1 - 0.6 * celAmt);
      Vector3.LerpToRef(camera.position, want, Math.min(1, dt * rate), camera.position);
    }
    camLook.copyFrom(tgt);
    // Look-ahead: lead the target toward where Foto is heading (smoothed; visual only, never in capture runs)
    if (!deps.capture && TUNE.camLookAhead > 0 && !snap) {
      const la = 0.32 * TUNE.camLookAhead;
      let lx = P.vel.x * la, lz = P.vel.z * la;
      const ll = Math.hypot(lx, lz), cap = 2.2 * Math.min(1.5, TUNE.camLookAhead);
      if (ll > cap) { lx *= cap / ll; lz *= cap / ll; }
      const k = Math.min(1, dt * 3);
      laSm.x += (lx - laSm.x) * k;
      laSm.z += (lz - laSm.z) * k;
      camLook.x += laSm.x;
      camLook.z += laSm.z;
    } else if (snap) {
      laSm.set(0, 0, 0);
    }
    if (nudgeT > 0 && !deps.capture) {
      nudgeT = Math.max(0, nudgeT - dt);
      const u = Math.sin(clamp(nudgeT / nudgeDur, 0, 1) * Math.PI);
      nudgePos.subtractToRef(tgt, nudgeDir);
      const len = Math.min(nudgeDir.length(), 14);
      if (len > 0.1) {
        nudgeDir.normalize();
        camLook.addInPlace(nudgeDir.scale(len * 0.42 * u));
      }
    }
    camera.setTarget(camLook);
  }

  return {
    P,
    findBoxRampGround,
    findGround,
    resolveWalls,
    resolveGapLanding,
    updatePlayer,
    cameraNudge,
    tickNudgeSlow,
    updateCamera,
    resetWaterHints() {
      waterWadeHint = false;
      waterSplashArmed = true;
      waterFaceContact = false;
      lastGapTakeoff = null;
      waterSplashT = 0;
    },
    get landSq() { return landSq; },
    get jumpSt() { return jumpSt; },
    set jumpSt(v: number) { jumpSt = v; },
    /** Emits (and clears) the pending landing dust puff; visual only. */
    emitLandPuff(mul: number) {
      const q = landPuffQ;
      landPuffQ = 0;
      if (q <= 0 || mul <= 0 || deps.capture) return;
      const n = Math.round((5 + 11 * q) * Math.min(3, mul));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + rr(-0.2, 0.2);
        const sp = rr(1.1, 2.4) * (0.6 + 0.6 * q);
        deps.embers.emit(P.pos.x + Math.cos(a) * 0.25, P.pos.y + 0.06, P.pos.z + Math.sin(a) * 0.25, Math.cos(a) * sp, rr(0.15, 0.55), Math.sin(a) * sp, rr(0.35, 0.7), 0.09, 0.22, 0.42, C(1.05, 0.98, 0.88), C(0.7, 0.66, 0.62));
      }
    },
    set landSq(v: number) { landSq = v; },
    /** Sprint held (keyboard Shift or the touch Sprint button). Sprint is Foto's only burst move. */
    get sprinting() { return sprintHeld; },
    resetMotion() { jumpBufferT = 0; },
    get camYaw() { return camYaw; },
    set camYaw(v: number) { camYaw = v; },
    get camPitch() { return camPitch; },
    set camPitch(v: number) { camPitch = clamp(v, -0.25, 1.25); },
    get camDist() { return camDist; },
    set camDist(v: number) { camDist = clamp(v, 3, 16); },
    get driveYaw() { return driveYaw; },
    set driveYaw(v: number | null) { driveYaw = v; },
    clearNudge() { nudgeT = 0; nudgeSlow = 0; },
  };
}
