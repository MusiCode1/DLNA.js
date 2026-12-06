import { emptyQueue, stepQueue, type QueueCommand, type QueueEvent, type QueueState } from './core/queue.js';
import type { Device, Playable, PreparedMedia } from './device.js';
import { RefusedError, UnsupportedError } from './errors.js';
import type { ClockPort } from './ports.js';

const POLL = 1000;
/** A track that has not started after this long never will. */
const START_LIMIT = 30_000;
/** The player counts as gone after this long without an answer. */
const SILENCE_LIMIT = 30_000;

/** Plays a list of tracks on one device. */
export class Player {
  #state: QueueState<PreparedMedia> = emptyQueue();
  #listeners = new Set<(state: QueueState<PreparedMedia>, error?: unknown) => void>();
  #work: Promise<unknown> = Promise.resolve();
  #polling = false;
  #stop = new AbortController();

  constructor(readonly device: Device, private clock: ClockPort) {}

  get state(): QueueState<PreparedMedia> {
    return this.#state;
  }

  /** Calls `listener` on every change, and with an error when a command failed. Returns a function that stops it. */
  subscribe(listener: (state: QueueState<PreparedMedia>, error?: unknown) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Replaces the queue and starts playing. */
  async play(media: Playable[], start = 0): Promise<void> {
    await this.#send({ type: 'load', tracks: await this.#prepare(media), start });
  }

  /** Adds to the end of the queue, or right after the current track. */
  async add(media: Playable[], options: { next?: boolean } = {}): Promise<void> {
    await this.#send({ type: 'add', tracks: await this.#prepare(media), next: options.next });
  }

  remove = (key: number) => this.#send({ type: 'remove', key });
  move = (key: number, to: number) => this.#send({ type: 'move', key, to });
  jump = (key: number) => this.#send({ type: 'jump', key });
  next = () => this.#send({ type: 'next' });
  previous = () => this.#send({ type: 'previous' });
  stop = () => this.#send({ type: 'stop' });
  clear = () => this.#send({ type: 'clear' });

  pause = () => this.#control(() => this.device.pause());
  resume = () => this.#control(() => this.device.resume());
  seek = (seconds: number) => this.#control(() => this.device.seek(seconds));

  /** Stops following the device. What is playing keeps playing. */
  close(): void {
    this.#stop.abort();
    this.#listeners.clear();
  }

  #prepare(media: Playable[]): Promise<PreparedMedia[]> {
    return Promise.all(media.map((item) => this.device.prepare(item)));
  }

  /** One thing at a time, so that a status read never mixes with a command. */
  #serial<T>(task: () => Promise<T>): Promise<T> {
    const result = this.#work.then(task);
    this.#work = result.catch(() => {});
    return result;
  }

  #send(event: QueueEvent<PreparedMedia>): Promise<void> {
    return this.#serial(() => this.#apply(event));
  }

  async #control(task: () => Promise<void>): Promise<void> {
    await this.#serial(async () => {
      await task();
      await this.#apply({ type: 'status', ...(await this.device.status()) });
    });
  }

  async #apply(event: QueueEvent<PreparedMedia>): Promise<void> {
    const before = this.#state;
    const { state, commands } = stepQueue(before, event);
    this.#state = state;
    if (state !== before) this.#notify();
    for (const command of commands) await this.#run(command);
    if (this.#state.phase !== 'idle') void this.#poll();
  }

  async #run(command: QueueCommand<PreparedMedia>): Promise<void> {
    const signal = this.#stop.signal;
    switch (command.type) {
      case 'play':
        try {
          return await this.device.play(command.track, { signal });
        } catch (error) {
          await this.#apply({ type: 'playFailed' });
          throw error;
        }
      case 'stop':
        return this.device.stop({ signal });
      case 'arm':
        try {
          return await this.device.setNext(command.track, { signal });
        } catch (error) {
          if (error instanceof RefusedError || error instanceof UnsupportedError) return this.#apply({ type: 'armFailed' });
          throw error;
        }
      case 'disarm':
        // Many players refuse this, and then simply go on to the track they hold.
        return this.device.setNext(null, { signal }).catch(() => {});
    }
  }

  async #poll(): Promise<void> {
    if (this.#polling) return;
    this.#polling = true;
    const { signal } = this.#stop;
    let heard = this.clock.now();
    let starting = { key: null as number | null, since: 0 };
    try {
      while (!signal.aborted && this.#state.phase !== 'idle') {
        await this.clock.sleep(POLL, signal);
        if (signal.aborted) return;
        try {
          await this.#serial(async () => {
            const status = await this.device.status({ signal });
            heard = this.clock.now();
            await this.#apply({ type: 'status', ...status });
          });
        } catch (error) {
          if (signal.aborted) return;
          if (this.clock.now() - heard > SILENCE_LIMIT) await this.#serial(() => this.#apply({ type: 'playFailed' }));
          if (this.state.phase === 'idle') this.#notify(error);
        }
        if (this.#state.phase !== 'starting') starting = { key: null, since: 0 };
        else if (starting.key !== this.#state.current) starting = { key: this.#state.current, since: this.clock.now() };
        else if (this.clock.now() - starting.since > START_LIMIT) {
          await this.#serial(() => this.#apply({ type: 'playFailed' }));
          this.#notify(new RefusedError(`${this.device.name} did not start playing`));
        }
      }
    } finally {
      this.#polling = false;
    }
  }

  #notify(error?: unknown): void {
    for (const listener of this.#listeners) listener(this.#state, error);
  }
}
