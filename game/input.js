// Shared input-action layer so keyboard and touch bind to the same game intents.
// Edges (consumed once per update): jump, rest, interact, confirm, begin, restart
// Levels: restHeld (hold E / hold Rest), sprint (hold Shift / hold Sprint)
//   begin   — first real input: dismiss the intro card and start the clock
//   confirm — Enter, or Space on the death / level-complete screens (not a jump)
//   rest    — tap E / rest button; restHeld stays true while the control is down
//   sprint  — held while Shift or touch Sprint is down
//   restart — tap R / touch Restart button

export const input = {
  jump: false,
  rest: false,
  restHeld: false,
  sprint: false,
  interact: false,
  confirm: false,
  begin: false,
  restart: false,
};

const EDGES = ['jump', 'rest', 'interact', 'confirm', 'begin', 'restart'];

export function press(action) {
  if (action in input) input[action] = true;
}

export function release(action) {
  if (action in input) input[action] = false;
}

export function consume(action) {
  const v = !!input[action];
  if (action !== 'restHeld' && action !== 'sprint') input[action] = false;
  return v;
}

export function held(action) {
  return !!input[action];
}

export function endFrame() {
  for (const k of EDGES) input[k] = false;
}

export function clearAll() {
  for (const k of Object.keys(input)) input[k] = false;
}
