// Level 2 (escort) mission brief and always-visible spirit counter HUD.

interface SpiritTally {
  collected: number;
  saved: number;
  total: number;
}

type BriefPhase = 'idle' | 'armed' | 'shown' | 'done';

const SPIRIT_BRIEF_S = 11.5;
const BRIEF_FADE_S = 0.6;
const BRIEF_TEXT =
  'Collect as many spirit creatures as you can and bring them to the Light Shrine, where there is perpetual light and food.';

export interface SpiritHudEscortLike {
  getState(): {
    creatures: unknown[];
    rescuedCount: number;
    followingCount: number;
    waitingCount: number;
  };
}

export interface SpiritHudTickCtx {
  escort: SpiritHudEscortLike | null | undefined;
  playing: boolean;
  cardUp: boolean;
  toastUp: boolean;
}

let phase: BriefPhase = 'idle';
let briefTimer = 0;
let lastTallyKey = '';

let countEl: HTMLDivElement | null = null;
let countTextNode: Text | null = null;
let savedEl: HTMLSpanElement | null = null;
let briefEl: HTMLDivElement | null = null;
let briefTextEl: HTMLDivElement | null = null;
let keyListenerBound = false;

// While the brief is on screen, body.lumen-brief-open hides the in-world tutorial hint (#tutHint, z-index 21)
// so it cannot draw over the mission card.
function setBriefOpen(open: boolean): void {
  document.body.classList.toggle('lumen-brief-open', open);
}

function dismissBrief(): void {
  phase = 'done';
  briefTimer = 0;
  setBriefOpen(false);
  if (briefEl) {
    briefEl.classList.add('hidden');
    briefEl.style.opacity = '1';
  }
}

function onWindowKeyDown(e: KeyboardEvent): void {
  if (phase === 'shown' && (e.key === 'Escape' || e.code === 'Escape')) {
    dismissBrief();
  }
}

function ensureElements(): boolean {
  if (countEl && briefEl) return true;
  const hud = document.getElementById('hud');
  if (!hud) return false;

  if (!countEl) {
    const el = document.createElement('div');
    el.id = 'spiritCount';
    el.className = 'hidden';
    el.setAttribute('aria-live', 'polite');

    const icon = document.createElement('span');
    icon.className = 'scIcon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '✦';

    const textNode = document.createTextNode('');

    const saved = document.createElement('span');
    saved.className = 'scSaved';

    el.append(icon, textNode, saved);
    hud.appendChild(el);

    countEl = el;
    countTextNode = textNode;
    savedEl = saved;
  }

  if (!briefEl) {
    const el = document.createElement('div');
    el.id = 'spiritBrief';
    el.className = 'hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');

    const kicker = document.createElement('div');
    kicker.className = 'sbKicker';
    kicker.textContent = 'Your Mission';

    const text = document.createElement('div');
    text.className = 'sbText';

    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'sbDismiss';
    dismiss.setAttribute('aria-label', 'Dismiss mission');
    dismiss.textContent = 'Got it';
    dismiss.addEventListener('click', () => {
      if (phase === 'shown') dismissBrief();
    });

    el.append(kicker, text, dismiss);
    hud.appendChild(el);

    briefEl = el;
    briefTextEl = text;
  }

  if (!keyListenerBound) {
    window.addEventListener('keydown', onWindowKeyDown);
    keyListenerBound = true;
  }

  return true;
}

function hideElements(): void {
  setBriefOpen(false);
  if (countEl) countEl.classList.add('hidden');
  if (briefEl) {
    briefEl.classList.add('hidden');
    briefEl.style.opacity = '1';
  }
}

function readTally(escort: SpiritHudEscortLike): SpiritTally {
  const st = escort.getState();
  const saved = st.rescuedCount;
  const collected = st.followingCount + st.waitingCount + saved;
  const total = st.creatures.length;
  return { collected, saved, total };
}

function renderTally(tally: SpiritTally): void {
  if (!countTextNode || !savedEl) return;
  const key = `${tally.collected}/${tally.saved}/${tally.total}`;
  if (key === lastTallyKey) return;
  lastTallyKey = key;

  if (tally.total > 0 && tally.saved === tally.total) {
    countTextNode.nodeValue = `Spirits: ${tally.total} / ${tally.total}`;
    savedEl.textContent = ' · all safe';
  } else if (tally.saved > 0 && tally.saved < tally.total) {
    countTextNode.nodeValue = `Spirits: ${tally.collected} / ${tally.total}`;
    savedEl.textContent = ` · ${tally.saved} safe`;
  } else {
    countTextNode.nodeValue = `Spirits: ${tally.collected} / ${tally.total}`;
    savedEl.textContent = '';
  }
}

export function spiritHudOnEnter(escort: boolean): void {
  briefTimer = 0;
  lastTallyKey = '';

  if (!escort) {
    phase = 'idle';
    hideElements();
    return;
  }

  phase = 'armed';
  setBriefOpen(false);
  if (!ensureElements()) return;
  if (countEl) countEl.classList.remove('hidden');
  if (briefEl) {
    briefEl.classList.add('hidden');
    briefEl.style.opacity = '1';
  }
}

export function spiritHudTick(dt: number, ctx: SpiritHudTickCtx): void {
  if (!ctx.escort || phase === 'idle') {
    hideElements();
    return;
  }

  if (!ensureElements()) return;

  renderTally(readTally(ctx.escort));

  if (phase === 'armed') {
    if (ctx.playing && !ctx.cardUp && !ctx.toastUp && briefEl && briefTextEl) {
      phase = 'shown';
      briefTimer = SPIRIT_BRIEF_S;
      briefTextEl.textContent = BRIEF_TEXT;
      briefEl.style.opacity = '1';
      briefEl.classList.remove('hidden');
      setBriefOpen(true);
    }
  } else if (phase === 'shown') {
    if (ctx.playing) {
      briefTimer -= dt;
      if (briefTimer <= 0) {
        dismissBrief();
      } else if (briefTimer < BRIEF_FADE_S && briefEl) {
        briefEl.style.opacity = String(Math.max(0, Math.min(1, briefTimer / BRIEF_FADE_S)));
      }
    }
  }
}
