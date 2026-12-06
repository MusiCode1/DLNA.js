/** "נגן במסך": בודק אם המסך דולק, מדליק, מחכה שיופיע ב־DLNA ומנגן. */

export type PlayStage = 'idle' | 'checking' | 'waking' | 'finding' | 'starting' | 'done' | 'failed' | 'cancelled';
/** cannotWake: אין כתובת להדלקה. noWake: לא נדלק. noPlayer: דולק, אבל לא מופיע ב־DLNA. refused: לא ניגן. */
export type PlayFailure = 'cannotWake' | 'noWake' | 'noPlayer' | 'refused';

export interface PlayState {
  stage: PlayStage;
  woke: boolean;
  failure?: PlayFailure;
}

export type PlayEvent = { type: 'start' } | { type: 'cancel' } | { type: 'yes' } | { type: 'no' };
/** כל פעולה עונה כן או לא. */
export type PlayEffect = 'check' | 'wake' | 'find' | 'play';

const STAGES: Record<PlayEffect, PlayStage> = { check: 'checking', wake: 'waking', find: 'finding', play: 'starting' };

export const initialPlay: PlayState = { stage: 'idle', woke: false };
export const isRunning = (state: PlayState) => Object.values(STAGES).includes(state.stage);

export function stepPlay(state: PlayState, event: PlayEvent, canWake: boolean): { state: PlayState; effect?: PlayEffect } {
  const go = (effect: PlayEffect, woke = state.woke) => ({ state: { stage: STAGES[effect], woke }, effect });
  const fail = (failure: PlayFailure) => ({ state: { stage: 'failed' as const, woke: state.woke, failure } });

  if (event.type === 'start') return { state: { stage: 'checking', woke: false }, effect: 'check' };
  if (!isRunning(state)) return { state };
  if (event.type === 'cancel') return { state: { stage: 'cancelled', woke: state.woke } };
  const yes = event.type === 'yes';

  switch (state.stage) {
    case 'checking':
      if (yes) return go('find');
      return canWake ? go('wake', true) : fail('cannotWake');
    case 'waking':
      return yes ? go('find') : fail('noWake');
    case 'finding':
      if (yes) return go('play');
      // יש מסכים שעונים ברשת גם כשהם במצב המתנה.
      return canWake && !state.woke ? go('wake', true) : fail('noPlayer');
    default:
      return yes ? { state: { stage: 'done', woke: state.woke } } : fail('refused');
  }
}

export interface PlayActions {
  canWake: boolean;
  run(effect: PlayEffect, signal: AbortSignal): Promise<boolean>;
}

/** מריץ את התרחיש עד הסוף. */
export async function playOnTv(actions: PlayActions, signal: AbortSignal, onChange: (state: PlayState) => void): Promise<PlayState> {
  let step = stepPlay(initialPlay, { type: 'start' }, actions.canWake);
  for (;;) {
    onChange(step.state);
    if (!step.effect) return step.state;
    const ok = signal.aborted ? false : await actions.run(step.effect, signal).catch(() => false);
    step = stepPlay(step.state, { type: signal.aborted ? 'cancel' : ok ? 'yes' : 'no' }, actions.canWake);
  }
}
