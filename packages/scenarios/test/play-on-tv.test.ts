import { expect, test } from 'bun:test';
import { playOnTv, type PlayEffect } from '../src/index.ts';

async function run(answers: Partial<Record<PlayEffect, boolean[]>>, canWake = true, cancelAt?: PlayEffect) {
  const stop = new AbortController();
  const log: string[] = [];
  const state = await playOnTv({
    canWake,
    async run(effect) {
      log.push(effect);
      if (effect === cancelAt) stop.abort();
      return answers[effect]?.shift() ?? true;
    }
  }, stop.signal, () => {});
  return `${log.join(' ')} → ${state.failure ?? state.stage}`;
}

test('מסך דולק', async () => expect(await run({})).toBe('check find play → done'));
test('מסך כבוי נדלק ומנגן', async () => expect(await run({ check: [false] })).toBe('check wake find play → done'));
test('מסך שלא נדלק', async () => expect(await run({ check: [false], wake: [false] })).toBe('check wake → noWake'));
test('מסך כבוי בלי כתובת להדלקה', async () => expect(await run({ check: [false] }, false)).toBe('check → cannotWake'));
test('מסך בהמתנה עונה ברשת אבל לא מנגן', async () => expect(await run({ find: [false] })).toBe('check find wake find play → done'));
test('מסך שלא מופיע ב־DLNA', async () => expect(await run({ find: [false, false] })).toBe('check find wake find → noPlayer'));
test('מסך שמסרב לנגן', async () => expect(await run({ play: [false] })).toBe('check find play → refused'));
test('ביטול באמצע', async () => expect(await run({ check: [false] }, true, 'wake')).toBe('check wake → cancelled'));
