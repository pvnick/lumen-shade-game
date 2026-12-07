// Shared input-action layer so keyboard and touch bind to the same game intents.
// Edges (consumed once per update): jump, rest, interact, confirm, begin, restart
// Levels: restHeld (hold E / hold Rest), sprint (hold Shift / hold Sprint)

export type InputAction =
  | 'jump'
  | 'jumpHeld'
  | 'dash'
  | 'rest'
  | 'restHeld'
  | 'sprint'
  | 'interact'
  | 'confirm'
  | 'begin'
  | 'restart';

export const input: Record<InputAction, boolean> = {
  jump: false,
  jumpHeld: false,
  dash: false,
  rest: false,
  restHeld: false,
  sprint: false,
  interact: false,
  confirm: false,
  begin: false,
  restart: false,
};

const EDGES: readonly InputAction[] = ['jump', 'dash', 'rest', 'interact', 'confirm', 'begin', 'restart'];

export function press(action: InputAction): void {
  if (action in input) input[action] = true;
}

export function release(action: InputAction): void {
  if (action in input) input[action] = false;
}

export function consume(action: InputAction): boolean {
  const v = !!input[action];
  if (action !== 'restHeld' && action !== 'sprint' && action !== 'jumpHeld') input[action] = false;
  return v;
}

export function held(action: InputAction): boolean {
  return !!input[action];
}

export function endFrame(): void {
  for (const k of EDGES) input[k] = false;
}

export function clearAll(): void {
  for (const k of Object.keys(input) as InputAction[]) input[k] = false;
}
