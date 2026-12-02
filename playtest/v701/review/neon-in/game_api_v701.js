window.__game = {
  music, sfx,
  get surface() { return playerSurface(); },
  get state() { return state; }, get meter() { return meter; }, get status() { return status; }, get exposure() { return expSmooth; }, get fps() { return fps; },
  get shade() { return shadeAmt; }, get audioShade() { return audioShade; }, get foto() { return foto; }, get clip() { return foto ? foto.current : null; }, MAZE, P, lamps, setTime: f => { clockT = DAY * f; }, teleport: (x, y, z) => P.pos.set(x, y, z),
  jump: () => press('jump'), set yaw(v) { camYaw = v; }, set pitch(v) { camPitch = v; }, set dist(v) { camDist = v; }, keys, respawn, setQuality, input, press, release, consume, held,
  expAt: (x, y, z) => { if (nearLamp(new V3(x, y, z))) return 2; return sunExposure(new V3(x, y, z)); },
  sky: () => updateSky(),
  sim: sec => { for (let i = 0; i < sec * 30; i++) update(1 / 30); },
  info: () => ({ objects: scene.children.length, occluders: occ.length, boxes: boxes.length, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  // v5 levels
  LEVELS, enter: i => { enterWorld(i, { noCard: true }); hideCard(); state = 'play'; updateTouchVisibility(); }, get world() { return W; }, get level() { return W.id; }, interact: () => press('interact'), die: cause => die(cause), get checkpointName() { return checkpoint ? checkpoint.name : null; },
  get introHold() { return isIntroHold(); }, get cardVisible() { return cardVisible(); }, get deathCause() { return deathCause; }, get menuOpen() { return isMenuOpen(); },
  hideCard: () => hideCard(), showCard: () => { if (W.def) showCard(W); },
  get waiting() { return waiting; }, wait: on => { waiting = !!on; if (!waiting) { sunSkip = false; sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 }; } else { P.vel.x = 0; P.vel.z = 0; } }, get sunSkip() { return sunSkip; },
  get sunSkipInfo() { return { active: sunSkipInfo.active, until: sunSkipInfo.until, reason: sunSkipInfo.reason, atLamp: !!sunSkipInfo.atLamp }; },
  get floorGloomT() { return floorGloomT; },
  get lastWarnLead() { return lastWarnLead; },
  lowLightWarn, currentDrainRate, canNonLampSunSkip: () => canNonLampSunSkip(true),
  get lampBeaconActive() { return lampBeaconT > 0 && lampBeacon.visible; },
  get clockT() { return clockT; }, set clockT(v) { clockT = v; }, get DAY() { return DAY; }, get nextGoGap() { return nextGoGap(); },
  get f() { return clockT / DAY; }, solve: (i, opts) => { if (W.id !== i) enterWorld(i, { noCard: true }); hideCard(); return solveLevel(K, W, opts || {}); }, K,
  levelMenu: () => toggleLevelMenu(), startGame: i => startGame(i), get resting() { return resting; }, findGround: (x, z, y) => findGround(x, z, y), isGo: e => isGo(e), get levelDoneShown() { return !document.getElementById('lvlDone').classList.contains('hidden'); }, levelDone: () => levelDone(), get W0lamps() { return W0.lamps; },
  naive: i => { if (W.id !== i) enterWorld(i, { noCard: true }); hideCard(); return naiveCheck(K, W); },
  nearestInter: () => { const it = nearestInter(); return it ? it.label() : null; },
  get tele() { return teleInfo; }, sfxLog, get checkpoint() { return checkpoint ? checkpoint.name : null; }, get deaths() { return deaths; },
  // MOBILE v6.2 / v6.4
  touch, get quality() { return quality; }, get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist }; },
  get touchHiddenReason() { return touchHiddenReason; },
  get cardShownFull() { return cardFullCount; },
  get lastCardKind() { return lastCardKind; },
  get toastVisible() { return !$('lvlToast').classList.contains('hidden'); },
  toggleFps: on => toggleFps(on),
  get fpsStats() { return { ...fpsStats }; },
  // /MOBILE v6.2 / v6.4
};
if (CAPTURE) Object.defineProperties(window.__game, Object.getOwnPropertyDescriptors({ frame: captureFrame, set driveYaw(v) { driveYaw = v; }, get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist, pos: camera.position }; }, get meter() { return meter; }, set meter(v) { meter = v; }, setHint: (t, s) => flashHint(t, s), rest: () => press('rest'), get sunF() { return updateSky().f; } }));
if (FAST) {
  window.__game.step = (dt = 1 / 60, n = 1) => {
    const stepDt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? dt : (1 / 60);
    const count = Math.max(0, Math.floor(Number(n) || 0));
    for (let i = 0; i < count; i++) update(stepDt);
    return { steps: count, dt: stepDt, clockT, f: clockT / DAY, state };
  };
}
if (NORENDER) {
  window.__game.renderOnce = () => {
    renderScene();
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
}
// V7 ENGINE
window.__game.v7 = {
  get info() { return W.v7 ? W.v7.debug() : null; },
  evilAt: (x, y, z) => (W.v7 && W.v7.light) ? W.v7.light.evilAt(new V3(x, y, z)) : 0,
  expAt: (x, y, z) => { const p = new V3(x, y, z); if (nearLamp(p)) return 2; return Math.max(sunExposure(p) * (W.v7 && W.v7.light ? W.v7.light.goodIntensity : 1), W.v7 && W.v7.lightAt ? W.v7.lightAt(p, clockT) : 0, W.def && W.def.light ? W.def.light(W, K, p) : 0); },
  evalAt: (x, y, z) => { const p = new V3(x, y, z); return (W.v7 && W.v7.light) ? W.v7.light.evalAt(p) : { good: sunExposure(p), evil: 0 }; },
  lightAt: (x, y, z, t) => (W.v7 && W.v7.lightAt) ? W.v7.lightAt(new V3(x, y, z), t ?? clockT) : 0,
  enabled: id => (W.v7 && W.v7.enabled) ? W.v7.enabled(id) : false,
  near: (id, x, z, r, opts) => (W.v7 && W.v7.near) ? W.v7.near(id, x, z, r, opts) : false,
  expAtTime: (x, z, t, sw) => (W.v7 && W.v7.expAt) ? W.v7.expAt(x, z, t ?? clockT, sw ?? W.sw) : null,
  makeExpAt: (w = W) => makeExpAt(w),
  get fx() { return W.v7 ? W.v7.fx : null; },
  get v7fx() { return v7fx; },
  get counterSun() { return v7CounterSun; },
  get evilTint() { return v7EvilTint; },
  get audioReady() { return v7AudioReady; },
  petalAt: (x, y, z, t) => (W.v7 && W.v7.petalAt) ? W.v7.petalAt(new V3(x, y, z), t ?? clockT) : null,
  zoneAt: (x, y, z, t, sw) => (W.v7 && W.v7.zoneAt) ? W.v7.zoneAt(new V3(x, y, z), t ?? clockT, sw ?? W.sw) : null,
  evalRate: (x, y, z, t, sw) => (W.v7 && W.v7.evalRate) ? W.v7.evalRate(new V3(x, y, z), t ?? clockT, sw ?? W.sw) : null,
  eclipseAt: t => (W.v7 && W.v7.eclipseAt) ? W.v7.eclipseAt(t ?? clockT) : false,
  pose: id => W.v7 ? W.v7.at(id) : null,
  get evil() { return evilSmooth; },
  get status() { return W.v7 ? v7Status : status; },
  get startCheck() {
    if (W.v7 && W.v7.startCheck) return W.v7.startCheck;
    const st = W.def ? W.def.start : [0, 0, -77, 0];
    let best = null, bd = Infinity;
    for (const l of W.lamps || []) {
      const d = Math.hypot(st[0] - l.pos.x, (st[1] ?? l.pos.y) - l.pos.y, st[2] - l.pos.z);
      if (d < bd) { bd = d; best = l; }
    }
    return { ok: bd <= 1.5 + 1e-6, dist: isFinite(bd) ? +bd.toFixed(3) : Infinity, maxDist: 1.5, lamp: best ? best.name : null, inRing: !!(best && bd < best.r), warned: false };
  },
  evalMotion,
  lowLightWarnDue,
  hookLog,
  clearHookLog,
  setAudioHooks,
  audioHooks,
  relightRimeLantern: () => (W.v7 && W.v7.relightRimeLantern) ? W.v7.relightRimeLantern() : callAudioHook('onRimeLanternRelight'),
};
// /V7 ENGINE
