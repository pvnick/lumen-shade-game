// Preview-only Feel Tuner overlay (see PREVIEW_FEEL_TUNER_SPEC.md). Loaded from main.ts only when
// LUMEN_PREVIEW is true, so release builds never contain this module.
// Opens with `?tune=1` or the backtick key. Phone pass item 4: the default panel is two named-preset dropdowns
// (Look + Tutorial style) and a Submit button; the advanced sliders only appear with `?tune=dev`.
import { TUNE, TUNE_DEFAULTS, tuneDiff, resetTune, notifyTune, type TuneValues } from '../core/tune.js';
import { exposedVariants, VARIANT_SLOTS } from '../core/preview.js';
import { LUMEN_STAMP } from '../core/version.js';
import { ATMO_PRESETS } from '../worlds/L1/atmosphere.js';
import { TUTORIAL_STYLES, type TutorialStyle } from '../v7/triggers.js';

export interface LevelValues {
  slot: string;
  live: boolean;
  day: number;
  night: number;
  startF: number;
  rules: Record<string, number>;
}

export interface FeelTunerHost {
  variant: string;
  /** live Level 1 timing / rule values (reflect the active ?variant= overrides) */
  levelValues?: () => LevelValues;
  respawn: () => boolean;
  jumpToStage: (stage: 1 | 2 | 3) => boolean;
  /** Dev-only teleport to either end of Level 1 (?tune=dev). */
  jumpToEnd?: (which: 'north' | 'south') => boolean;
  applyAudio: () => void;
  flashHint: (text: string, sec?: number) => void;
  tutorialStyle?: () => TutorialStyle;
  setTutorialStyle?: (s: TutorialStyle) => boolean;
}

interface SliderDef {
  key: keyof TuneValues;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** discrete choice rendered as a <select> (value = option index) */
  options?: readonly string[];
}

const GROUPS: { title: string; sliders: SliderDef[] }[] = [
  {
    title: 'Foto Movement',
    sliders: [
      { key: 'walkSpeed', label: 'Walk speed', min: 3, max: 9, step: 0.1, unit: 'm/s' },
      { key: 'accel', label: 'Acceleration', min: 4, max: 40, step: 0.5, unit: '/s' },
      { key: 'decel', label: 'Deceleration', min: 4, max: 48, step: 0.5, unit: '/s' },
      { key: 'jumpImpulse', label: 'Jump impulse', min: 5, max: 13, step: 0.1, unit: 'm/s' },
      { key: 'gravityMul', label: 'Gravity', min: 0.5, max: 1.8, step: 0.01, unit: '×' },
      { key: 'coyoteMs', label: 'Coyote time', min: 0, max: 300, step: 5, unit: 'ms' },
      { key: 'jumpBufferMs', label: 'Jump buffer', min: 0, max: 300, step: 5, unit: 'ms' },
      { key: 'airControl', label: 'Air control', min: 0, max: 30, step: 0.5, unit: '/s' },
      { key: 'airDrag', label: 'Air drag', min: 0, max: 15, step: 0.25, unit: '/s' },
    ],
  },
  {
    title: 'Feel & Camera',
    sliders: [
      { key: 'squashStretch', label: 'Squash & stretch', min: 0, max: 2.5, step: 0.05, unit: '×' },
      { key: 'landPuff', label: 'Landing puffs', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'camSmooth', label: 'Camera follow rate', min: 2, max: 25, step: 0.5, unit: '/s' },
      { key: 'camLookAhead', label: 'Camera look-ahead', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'feedbackFx', label: 'Micro-feedback', min: 0, max: 2, step: 0.05, unit: '×' },
      { key: 'tensionFx', label: 'Evil-sun tension', min: 0, max: 2, step: 0.05, unit: '×' },
    ],
  },
  {
    title: 'Sun & Shade',
    sliders: [
      { key: 'sunCycleSpeed', label: 'Sun cycle speed', min: 0.25, max: 3, step: 0.05, unit: '×' },
      { key: 'movingShadeSpeed', label: 'Moving-shade speed', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'shadeDrainMul', label: 'Shade drain rate', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'evilStage1Mul', label: 'Anti-Sun stage 1 ramp', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'evilStage2Mul', label: 'Anti-Sun stage 2 ramp', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'evilStage3Mul', label: 'Anti-Sun stage 3 ramp', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'lampSafeRadiusMul', label: 'Lamp safe radius', min: 0.5, max: 2.5, step: 0.05, unit: '×' },
    ],
  },
  {
    title: 'Atmosphere & Audio',
    sliders: [
      { key: 'dawnTintWarmth', label: 'Dawn tint warmth', min: 0, max: 1, step: 0.01 },
      { key: 'dawnTintIntensity', label: 'Dawn tint intensity', min: 0, max: 1, step: 0.01 },
      { key: 'shadeMuffleHz', label: 'Shade muffling cutoff', min: 150, max: 6000, step: 10, unit: 'Hz' },
      { key: 'masterVolume', label: 'Master volume', min: 0, max: 1.5, step: 0.01 },
      { key: 'musicVolume', label: 'Music volume', min: 0, max: 1.5, step: 0.01 },
      { key: 'ambienceVolume', label: 'Ambience volume', min: 0, max: 1.5, step: 0.01 },
      { key: 'sfxVolume', label: 'SFX volume', min: 0, max: 1.5, step: 0.01 },
    ],
  },
  {
    title: 'Level 1 Look',
    sliders: [
      { key: 'atmoPreset', label: 'Dawn preset', min: 0, max: ATMO_PRESETS.length - 1, step: 1, options: ATMO_PRESETS.map((p) => p.name) },
      { key: 'fogDepth', label: 'Fog depth', min: 0, max: 2, step: 0.05 },
      { key: 'skyDepth', label: 'Sky depth', min: 0, max: 2, step: 0.05 },
      { key: 'dawnMotes', label: 'Dawn motes', min: 0, max: 3, step: 0.05, unit: '×' },
      { key: 'shadeDrama', label: 'Dual-sun shade drama', min: 0, max: 2, step: 0.05 },
      { key: 'evilStageRead', label: 'Evil-sun stage cues', min: 0, max: 2, step: 0.05 },
      { key: 'lampGlow', label: 'Lamp glow', min: 0, max: 2, step: 0.05 },
      { key: 'crystalShimmer', label: 'Crystal shimmer', min: 0, max: 2, step: 0.05 },
      { key: 'sightlines', label: 'Landmark sightlines', min: 0, max: 2, step: 0.05 },
    ],
  },
];

const AUDIO_KEYS = new Set<keyof TuneValues>(['masterVolume', 'musicVolume', 'ambienceVolume', 'sfxVolume']);
const STORE_KEY = 'lumenFeelTuner';

const CSS = `
#feelTuner{position:fixed;top:10px;right:10px;z-index:9999;box-sizing:border-box;width:354px;max-height:calc(100vh - 20px);overflow:auto;
  background:rgba(250,244,252,.94);color:#3a3550;border:1px solid #d9c9ea;border-radius:14px;
  box-shadow:0 8px 28px rgba(60,40,90,.25);font:12px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;padding:10px 12px}
#feelTuner.hidden{display:none}
#feelTuner h2{margin:0 0 2px;font-size:14px;color:#5b3f86}
#feelTuner .ftStamp{font-size:10px;color:#8a7fa3;margin-bottom:6px}
#feelTuner h3{margin:10px 0 4px;font-size:12px;color:#7a5aa8;border-top:1px solid #eadff3;padding-top:6px}
#feelTuner .ftRow{display:grid;grid-template-columns:118px 1fr 58px;gap:6px;align-items:center;margin:2px 0}
#feelTuner .ftRow.mod label{color:#b0487a;font-weight:600}
#feelTuner input[type=range]{width:100%;accent-color:#c58be0}
#feelTuner .ftVal{text-align:right;font-variant-numeric:tabular-nums}
#feelTuner select,#feelTuner button{font:inherit;border-radius:8px;border:1px solid #cdb8e3;background:#fff;color:#3a3550;padding:3px 7px;cursor:pointer}
#feelTuner button:hover{background:#f3e8fb}
#feelTuner .ftBtns{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
#feelTuner .ftVar{display:flex;gap:6px;align-items:center}
#feelTuner .ftNote{font-size:10px;color:#8a7fa3;margin-top:3px}
#feelTuner .ftVarVals{font-size:10.5px;color:#d9cdf2;margin-top:3px;font-variant-numeric:tabular-nums}
#feelTuner .ftPick{display:grid;grid-template-columns:96px 1fr;gap:6px 8px;align-items:center;margin:8px 0 4px}
#feelTuner .ftPick select{width:100%;padding:6px 8px;font-size:13px}
#feelTuner #ftSubmit{margin-top:8px;width:100%;padding:8px;font-size:13px;font-weight:700;background:#c58be0;color:#fff;border-color:#b070d4}
#feelTuner #ftSubmit:hover{background:#b070d4}
#feelTuner.simple{width:300px}
#feelTuner textarea{width:100%;height:70px;font:10px ui-monospace,monospace;margin-top:6px;display:none}
`;

function fmt(v: number, step: number): string {
  const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return v.toFixed(d);
}

function loadStored(): void {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (!raw) return;
    const o = JSON.parse(raw) || {};
    for (const k of Object.keys(TUNE_DEFAULTS) as (keyof TuneValues)[]) {
      if (typeof o[k] === 'number' && isFinite(o[k])) TUNE[k] = o[k];
    }
  } catch {}
}

function store(): void {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(tuneDiff()));
  } catch {}
}

export function tunedSnapshot(variant: string): Record<string, unknown> {
  const diff = tuneDiff();
  const baseline: Partial<TuneValues> = {};
  for (const k of Object.keys(diff) as (keyof TuneValues)[]) baseline[k] = TUNE_DEFAULTS[k];
  return { lumenFeelTuner: 1, build: LUMEN_STAMP, variant, tuned: diff, baseline };
}

export function installFeelTuner(host: FeelTunerHost): void {
  if (document.getElementById('feelTuner')) return;
  loadStored();
  host.applyAudio();
  notifyTune();

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'feelTuner';
  root.className = 'hidden';
  root.setAttribute('data-preview-only', '1');
  document.body.appendChild(root);

  // Keep slider drags / key presses inside the panel from steering Foto or the camera.
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'wheel', 'touchstart', 'contextmenu']) {
    root.addEventListener(ev, (e) => {
      if (ev === 'keydown' && (e as KeyboardEvent).key === '`') return;
      e.stopPropagation();
    });
  }

  const dev = new URLSearchParams(location.search).get('tune') === 'dev';
  root.classList.toggle('simple', !dev);
  const head = document.createElement('div');
  head.innerHTML = `<h2>Feel Tuner <small style="font-weight:400;color:#8a7fa3">· preview only${dev ? ' · dev' : ''}</small></h2><div class="ftStamp">${LUMEN_STAMP}</div>`;
  root.appendChild(head);

  // Named presets: pick a Look and a Tutorial style, then Submit applies both (no sliders by default)
  const pick = document.createElement('div');
  pick.className = 'ftPick';
  const lookLab = document.createElement('label');
  lookLab.htmlFor = 'ftLook';
  lookLab.textContent = 'Look';
  const look = document.createElement('select');
  look.id = 'ftLook';
  ATMO_PRESETS.forEach((p, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = i === TUNE_DEFAULTS.atmoPreset ? `${p.name} (current default)` : p.name;
    look.appendChild(o);
  });
  look.value = String(Math.round(TUNE.atmoPreset));
  const tutLab = document.createElement('label');
  tutLab.htmlFor = 'ftTutorial';
  tutLab.textContent = 'Tutorial style';
  const tut = document.createElement('select');
  tut.id = 'ftTutorial';
  for (const t of TUTORIAL_STYLES) {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${t.id} · ${t.name}`;
    tut.appendChild(o);
  }
  tut.value = host.tutorialStyle ? host.tutorialStyle() : 'a';
  const submit = document.createElement('button');
  submit.id = 'ftSubmit';
  submit.type = 'button';
  submit.textContent = 'Submit';
  pick.append(lookLab, look, tutLab, tut);
  root.appendChild(pick);
  root.appendChild(submit);
  const applyPicks = (): { look: string; tutorial: string } => {
    const li = Math.max(0, Math.min(ATMO_PRESETS.length - 1, parseInt(look.value, 10) || 0));
    TUNE.atmoPreset = li;
    notifyTune();
    store();
    const ts = tut.value as TutorialStyle;
    if (host.setTutorialStyle) host.setTutorialStyle(ts);
    refresh();
    const res = { look: ATMO_PRESETS[li].name, tutorial: ts };
    host.flashHint(`Applied: ${res.look} · tutorial style ${ts}`, 2.2);
    return res;
  };
  submit.addEventListener('click', (e) => {
    e.preventDefault();
    applyPicks();
    submit.blur();
  });

  // Variant switcher
  const vars = exposedVariants();
  const vWrap = document.createElement('div');
  vWrap.className = 'ftVar';
  vWrap.innerHTML = '<label for="ftVariant">Level 1 variant</label>';
  const sel = document.createElement('select');
  sel.id = 'ftVariant';
  for (const slot of VARIANT_SLOTS) {
    const o = document.createElement('option');
    o.value = slot;
    const spec = slot === 'default' ? null : vars[slot];
    o.textContent = slot === 'default' ? 'default · repo baseline' : spec ? `${slot} · ${spec.label}` : `${slot} · (none yet)`;
    if (slot !== 'default' && !spec) o.disabled = true;
    sel.appendChild(o);
  }
  sel.value = (VARIANT_SLOTS as readonly string[]).includes(host.variant) ? host.variant : 'default';
  sel.addEventListener('change', () => {
    store();
    const u = new URL(location.href);
    if (sel.value === 'default') u.searchParams.delete('variant');
    else u.searchParams.set('variant', sel.value);
    u.searchParams.set('tune', dev ? 'dev' : '1');
    location.href = u.toString();
  });
  vWrap.appendChild(sel);
  if (dev) root.appendChild(vWrap);
  const vNote = document.createElement('div');
  vNote.className = 'ftNote';
  const spec = host.variant !== 'default' ? vars[host.variant] : null;
  vNote.textContent = spec ? spec.note || '' : 'Switching reloads Level 1 with that solver-verified variant (tuned values carry over).';
  if (dev) root.appendChild(vNote);
  // Read-only: the timing and rule values the running level actually uses (variant overrides included)
  const vVals = document.createElement('div');
  vVals.id = 'ftVarVals';
  vVals.className = 'ftVarVals';
  root.appendChild(vVals);
  const fmtN = (n: unknown, dp = 1) => (typeof n === 'number' && isFinite(n) ? String(+n.toFixed(dp)) : '–');
  const renderVals = () => {
    if (!host.levelValues) return;
    const v = host.levelValues();
    const r = v.rules || {};
    const txt =
      `Variant ${v.slot}${v.live ? '' : ' (not started)'} · Day ${fmtN(v.day, 0)} s · Night ${fmtN(v.night, 0)} s · Start ${fmtN(v.startF, 2)}` +
      ` · Shade −${fmtN(r.shade)}/s · Dapple −${fmtN(r.dapple)}/s · Night −${fmtN(r.night)}/s · Sun +${fmtN(r.sun)}/s`;
    if (vVals.textContent !== txt) vVals.textContent = txt;
  };
  renderVals();
  setInterval(renderVals, 1000);

  const rows: { def: SliderDef; input: HTMLInputElement | HTMLSelectElement; val: HTMLElement; row: HTMLElement }[] = [];
  const refresh = () => {
    for (const r of rows) {
      const v = TUNE[r.def.key];
      r.input.value = String(v);
      r.val.textContent = r.def.options ? '' : fmt(v, r.def.step) + (r.def.unit ? ' ' + r.def.unit : '');
      r.row.classList.toggle('mod', Math.abs(v - TUNE_DEFAULTS[r.def.key]) > 1e-9);
    }
  };

  for (const g of dev ? GROUPS : []) {
    const h = document.createElement('h3');
    h.textContent = g.title;
    root.appendChild(h);
    for (const def of g.sliders) {
      const row = document.createElement('div');
      row.className = 'ftRow';
      const lab = document.createElement('label');
      lab.textContent = def.label;
      lab.htmlFor = 'ft_' + def.key;
      lab.title = `${def.key} (default ${TUNE_DEFAULTS[def.key]})`;
      let input: HTMLInputElement | HTMLSelectElement;
      if (def.options) {
        const s = document.createElement('select');
        def.options.forEach((name, i) => {
          const o = document.createElement('option');
          o.value = String(i);
          o.textContent = name;
          s.appendChild(o);
        });
        input = s;
      } else {
        const r = document.createElement('input');
        r.type = 'range';
        r.min = String(def.min);
        r.max = String(def.max);
        r.step = String(def.step);
        input = r;
      }
      input.id = 'ft_' + def.key;
      input.dataset.key = def.key;
      const val = document.createElement('span');
      val.className = 'ftVal';
      input.addEventListener(def.options ? 'change' : 'input', () => {
        TUNE[def.key] = parseFloat(input.value);
        if (AUDIO_KEYS.has(def.key)) host.applyAudio();
        notifyTune();
        store();
        refresh();
      });
      lab.addEventListener('dblclick', () => {
        TUNE[def.key] = TUNE_DEFAULTS[def.key];
        if (AUDIO_KEYS.has(def.key)) host.applyAudio();
        notifyTune();
        store();
        refresh();
      });
      row.append(lab, input, val);
      root.appendChild(row);
      rows.push({ def, input, val, row });
    }
  }

  const out = document.createElement('textarea');
  out.id = 'ftJson';
  out.readOnly = true;

  const btns = document.createElement('div');
  btns.className = 'ftBtns';
  const mk = (id: string, label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.id = id;
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      fn();
      (b as HTMLButtonElement).blur();
    });
    btns.appendChild(b);
  };
  mk('ftCopy', 'Copy Tuned JSON', () => {
    const json = JSON.stringify(tunedSnapshot(host.variant), null, 2);
    out.value = json;
    out.style.display = 'block';
    const done = () => host.flashHint('Feel Tuner JSON copied', 1.6);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(done, () => {
        out.select();
        host.flashHint('Clipboard blocked: JSON shown in the panel', 2.5);
      });
    } else {
      out.select();
      try {
        document.execCommand('copy');
        done();
      } catch {}
    }
  });
  mk('ftReset', 'Reset to Level Default', () => {
    resetTune();
    host.applyAudio();
    notifyTune();
    store();
    refresh();
    host.flashHint('Feel Tuner reset to repo defaults', 1.6);
  });
  mk('ftRespawn', 'Quick Respawn', () => {
    if (!host.respawn()) host.flashHint('Start Level 1 first', 1.4);
  });
  for (const st of [1, 2, 3] as const) {
    mk('ftStage' + st, `Stage ${st}`, () => {
      if (!host.jumpToStage(st)) host.flashHint('Start Level 1 first', 1.4);
      else host.flashHint(`Jumped to Anti-Sun stage ${st}`, 1.6);
    });
  }
  if (dev && host.jumpToEnd) {
    const jump = host.jumpToEnd;
    for (const [id, which, label] of [['ftStageNorth', 'north', 'Stage: North End'], ['ftStageSouth', 'south', 'Stage: South End']] as const) {
      mk(id, label, () => {
        if (!jump(which)) host.flashHint('Start Level 1 first', 1.4);
        else host.flashHint(`Jumped to the ${which} end`, 1.6);
      });
    }
    // ?tune=dev&stage=north|south: jump once Level 1 is playing (dev only; ignored under ?tune=1 and absent in release)
    const want = new URLSearchParams(location.search).get('stage');
    if (want === 'north' || want === 'south') {
      let tries = 0;
      const tick = () => {
        if (jump(want)) return;
        if (++tries < 240) setTimeout(tick, 500);
      };
      setTimeout(tick, 500);
    }
  }
  if (dev) {
    root.appendChild(btns);
    root.appendChild(out);
  } else {
    const more = document.createElement('div');
    more.className = 'ftNote';
    more.textContent = 'Advanced sliders: open with ?tune=dev';
    root.appendChild(more);
  }
  refresh();

  const setOpen = (open: boolean) => {
    root.classList.toggle('hidden', !open);
    (window as any).__feelTuner.open = open;
    // a locked pointer would swallow clicks on the sliders and buttons
    if (open && document.pointerLockElement) document.exitPointerLock?.();
  };
  (window as any).__feelTuner = {
    open: false,
    toggle: () => setOpen(root.classList.contains('hidden')),
    snapshot: () => tunedSnapshot(host.variant),
    dev,
    /** Scripted access: choose presets in the dropdowns and press Submit. */
    pick: (lookIdx: number, tutorial: TutorialStyle) => {
      look.value = String(lookIdx);
      tut.value = tutorial;
      return applyPicks();
    },
    variant: host.variant,
    /** Scripted access for Sentinel / screenshot tooling: set one tunable live. */
    set: (key: keyof TuneValues, value: number) => {
      if (!(key in TUNE_DEFAULTS) || !Number.isFinite(value)) return false;
      TUNE[key] = value;
      if (AUDIO_KEYS.has(key)) host.applyAudio();
      notifyTune();
      store();
      refresh();
      return true;
    },
  };
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === '`' || e.code === 'Backquote') {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text')) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(root.classList.contains('hidden'));
      }
    },
    { capture: true }
  );
  const tq = new URLSearchParams(location.search).get('tune');
  if (tq === '1' || tq === 'dev') setOpen(true);
}
