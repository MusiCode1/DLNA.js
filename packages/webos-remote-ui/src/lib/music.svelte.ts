import { resolveProxyPath } from './env';
import { remote } from './remote.svelte';
import { t } from './texts';

export interface MediaItem {
  id: string;
  title: string;
  kind: 'folder' | 'audio' | 'video' | 'image' | 'other';
  artist?: string;
  art?: string;
  duration?: number;
  count?: number;
  playable: boolean;
}

export interface PlayerView {
  stage: string;
  failure?: string;
  phase: 'idle' | 'starting' | 'playing' | 'paused';
  current: number | null;
  position: number;
  duration?: number;
  entries: { key: number; title?: string; artist?: string; art?: string; duration?: number }[];
}

const NOTHING: PlayerView = { stage: 'idle', phase: 'idle', current: null, position: 0, entries: [] };
const RUNNING = ['checking', 'waking', 'finding', 'starting'];
const RETRY = 5000;

type Folder = { id: string; title: string };

class MusicState {
  servers = $state<{ id: string; name: string }[]>([]);
  server = $state<{ id: string; name: string } | null>(null);
  path = $state<Folder[]>([]);
  items = $state.raw<MediaItem[]>([]);
  loading = $state(false);
  failed = $state(false);
  player = $state.raw<PlayerView>(NOTHING);
  /** כישלון שכבר נסגר. */
  dismissed = $state(false);

  running = $derived(RUNNING.includes(this.player.stage));
  current = $derived(this.player.entries.find((entry) => entry.key === this.player.current));
  failure = $derived(this.player.stage === 'failed' && !this.dismissed ? (t.failure[this.player.failure ?? ''] ?? t.commandFailed) : '');
  visible = $derived(this.running || !!this.failure || this.player.phase !== 'idle');

  #tv: string | null = null;
  #load = 0;

  /** עוקב אחרי מה שמתנגן במסך. מחזיר פונקציה שמפסיקה. */
  follow(tv: string | null) {
    this.#tv = tv;
    this.player = NOTHING;
    if (!tv) return;
    let source: EventSource;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      source = new EventSource(resolveProxyPath(`/api/players/${encodeURIComponent(tv)}/events`));
      source.onmessage = (event) => {
        const view = JSON.parse(event.data) as PlayerView;
        if (view.stage !== 'failed') this.dismissed = false;
        this.player = view;
      };
      source.onerror = () => {
        if (source.readyState === EventSource.CLOSED) timer = setTimeout(open, RETRY);
      };
    };
    open();
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }

  async loadServers() {
    const servers = await this.#fetch<{ id: string; name: string }[]>('/api/media');
    if (!servers) return;
    this.servers = servers;
    if (servers.length === 1 && !this.server) await this.openServer(servers[0]);
  }

  async openServer(server: { id: string; name: string } | null) {
    this.server = server;
    this.items = [];
    if (server) await this.#open([{ id: '0', title: server.name }]);
    else {
      this.path = [];
      await this.loadServers();
    }
  }

  openFolder(folder: Folder) {
    return this.#open([...this.path, { id: folder.id, title: folder.title }]);
  }

  goTo(index: number) {
    return this.#open(this.path.slice(0, index + 1));
  }

  reload() {
    return this.server ? this.#open(this.path) : this.loadServers();
  }

  async #open(path: Folder[]) {
    const server = this.server;
    if (!server) return;
    this.path = path;
    this.items = [];
    const folder = path[path.length - 1].id;
    const items = await this.#fetch<MediaItem[]>(`/api/media/${encodeURIComponent(server.id)}/items?folder=${encodeURIComponent(folder)}`);
    if (items) this.items = items;
  }

  /** null: נכשל, או שבינתיים נפתח משהו אחר. */
  async #fetch<T>(path: string): Promise<T | null> {
    const load = ++this.#load;
    this.loading = true;
    this.failed = false;
    try {
      const response = await fetch(resolveProxyPath(path), { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const result = (await response.json()) as T;
      return load === this.#load ? result : null;
    } catch {
      if (load === this.#load) this.failed = true;
      return null;
    } finally {
      if (load === this.#load) this.loading = false;
    }
  }

  /** מנגן את התיקייה, מהשיר שנבחר. */
  play(item?: MediaItem) {
    this.dismissed = false;
    return this.command('play', this.#target(item));
  }

  async add(item: MediaItem) {
    if (await this.command('add', this.#target(item))) remote.notify(t.added);
  }

  #target(item?: MediaItem) {
    return { server: this.server?.id, folder: this.path.at(-1)?.id, item: item?.id };
  }

  async command(action: string, extra: object = {}): Promise<boolean> {
    if (!this.#tv) return false;
    try {
      const response = await fetch(resolveProxyPath(`/api/players/${encodeURIComponent(this.#tv)}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra })
      });
      if (!response.ok) throw new Error(String(response.status));
      return true;
    } catch {
      remote.notify(t.commandFailed);
      return false;
    }
  }
}

export const music = new MusicState();

export const imageUrl = (url: string) => `${resolveProxyPath('/proxy')}?url=${encodeURIComponent(url)}`;

export function clockText(seconds: number | undefined): string {
  if (seconds === undefined) return '';
  const total = Math.max(0, Math.floor(seconds));
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${minutes}:${pad(total % 60)}`;
}
