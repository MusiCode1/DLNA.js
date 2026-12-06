import { expect, test } from 'bun:test';
import { emptyQueue, stepQueue, type QueueEvent } from '../src/core/index.js';

const track = (name: string) => ({ url: `http://h/${name}`, duration: 100 });

function queue(canArm = true) {
  let state = emptyQueue(canArm);
  return {
    get state() { return state; },
    get titles() { return state.entries.map((entry) => entry.track.url.at(-1)).join(''); },
    get current() { return state.entries.find((entry) => entry.key === state.current)?.track.url.at(-1); },
    key: (name: string) => state.entries.find((entry) => entry.track.url.endsWith(name))!.key,
    do(event: QueueEvent) {
      const step = stepQueue(state, event);
      state = step.state;
      return step.commands.map((command) => command.type + ('track' in command ? ` ${command.track.url.at(-1)}` : ''));
    },
    status(status: 'playing' | 'paused' | 'stopped', name?: string, position = 50) {
      return this.do({ type: 'status', status, url: name && `http://h/${name}`, position, duration: 100 });
    }
  };
}
const load = (q: ReturnType<typeof queue>, names = 'abc') => q.do({ type: 'load', tracks: [...names].map(track) });

test('only one next track is sent, and it follows the player', () => {
  const q = queue();
  expect(load(q)).toEqual(['play a']);
  expect(q.status('playing', 'a')).toEqual(['arm b']);
  expect(q.status('playing', 'a')).toEqual([]);
  expect(q.status('playing', 'b', 1)).toEqual(['arm c']);
  expect(q.current).toBe('b');
  expect(q.status('playing', 'c', 1)).toEqual(['disarm'].slice(1));
  expect(q.current).toBe('c');
  q.status('playing', 'c', 99);
  expect(q.status('stopped')).toEqual([]);
  expect(q.state.phase).toBe('idle');
});

test('a player that cannot hold a next track gets it at the end', () => {
  const q = queue();
  load(q);
  q.status('playing', 'a');
  q.do({ type: 'armFailed' });
  expect(q.status('playing', 'a', 98)).toEqual([]);
  expect(q.status('stopped')).toEqual(['play b']);
  expect(q.status('playing', 'b')).toEqual([]);
});

test('stopping on the TV in the middle ends the queue', () => {
  const q = queue();
  load(q);
  q.status('playing', 'a', 40);
  expect(q.status('stopped')).toEqual([]);
  expect(q.state.phase).toBe('idle');
});

test('a player that reports no position still goes on to the next track', () => {
  const q = queue(false);
  load(q);
  q.status('playing', 'a', 0);
  expect(q.status('stopped')).toEqual(['play b']);
});

test('something else started on the player: the queue lets go', () => {
  const q = queue();
  load(q);
  q.status('playing', 'a');
  expect(q.status('playing', 'z')).toEqual([]);
  expect(q.state.phase).toBe('idle');
});

test('a player that rewrites addresses is still followed', () => {
  const q = queue(false);
  load(q);
  q.status('playing', 'other', 50);
  q.status('playing', 'other', 95);
  expect(q.status('stopped')).toEqual(['play b']);
});

test('a stop report while starting is ignored', () => {
  const q = queue();
  load(q);
  expect(q.status('stopped')).toEqual([]);
  expect(q.state.phase).toBe('starting');
});

test('editing the queue keeps the next track right', () => {
  const q = queue();
  load(q);
  q.status('playing', 'a');
  expect(q.do({ type: 'add', tracks: [track('d')], next: true })).toEqual(['arm d']);
  expect(q.titles).toBe('adbc');
  expect(q.do({ type: 'remove', key: q.key('d') })).toEqual(['arm b']);
  expect(q.do({ type: 'move', key: q.key('c'), to: 1 })).toEqual(['arm c']);
  expect(q.titles).toBe('acb');
  expect(q.do({ type: 'remove', key: q.key('a') })).toEqual(['play c']);
  expect(q.do({ type: 'jump', key: q.key('b') })).toEqual(['play b']);
  expect(q.do({ type: 'next' })).toEqual([]);
  expect(q.do({ type: 'remove', key: q.key('b') })).toEqual(['stop']);
  expect(q.current).toBeUndefined();
});

test('previous restarts a track that is well under way', () => {
  const q = queue(false);
  load(q);
  q.do({ type: 'next' });
  q.status('playing', 'b', 60);
  expect(q.do({ type: 'previous' })).toEqual(['play b']);
  expect(q.do({ type: 'previous' })).toEqual(['play a']);
});

test('adding to an idle queue does not start it', () => {
  const q = queue();
  expect(q.do({ type: 'add', tracks: [track('a')] })).toEqual([]);
  expect(q.do({ type: 'jump', key: q.key('a') })).toEqual(['play a']);
  expect(q.do({ type: 'clear' })).toEqual(['stop']);
  expect(q.titles).toBe('');
});
