import { WebOSRemote } from 'lg-webos-remote';
import { resolveProxyPath, resolveWebSocketUrl } from './env';
import { isValidMac } from './network';
import { t } from './texts';
import { clearLastTv, effectiveKey, fetchTvList, loadLastTv, MANUAL_NAME, savePairedKey, saveLastTv, type Tv } from './tv-list';
import { wakeService } from './wake-service';

export type Phase = keyof typeof t.status;

const CONNECT_TIMEOUT = 12_000;
const PROMPT_TIMEOUT = 60_000;
/** Cloudflare סוגר WebSocket שקט אחרי כ־100 שניות. */
const KEEP_ALIVE = 30_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Rejected extends Error {}

class RemoteState {
  tvs = $state<Tv[]>([]);
  music = $state(false);
  listFailed = $state(false);
  selected = $state<Tv | null>(null);
  phase = $state<Phase>('idle');
  errorText = $state('');
  volume = $state<number | null>(null);
  muted = $state(false);
  notice = $state('');

  #remote: WebOSRemote | null = null;
  /** עולה בכל התחלה חדשה; תוצאה של ניסיון ישן נזרקת. */
  #run = 0;
  #keepAlive: ReturnType<typeof setInterval> | undefined;
  #noticeTimer: ReturnType<typeof setTimeout> | undefined;
  #volumeTimer: ReturnType<typeof setTimeout> | undefined;

  async loadList() {
    this.listFailed = false;
    try {
      await this.refreshList();
    } catch {
      this.listFailed = true;
    }
    if (this.selected) return;
    const last = loadLastTv();
    if (!last) return;
    const tv = last.id === MANUAL_NAME ? last : this.tvs.find((item) => item.id === last.id);
    if (tv) this.select(tv);
  }

  /** נגני DLNA מצטרפים לרשימה ויוצאים ממנה תוך כדי. */
  async refreshList() {
    const list = await fetchTvList();
    this.music = list.music;
    if (JSON.stringify(list.tvs) !== JSON.stringify(this.tvs)) this.tvs = list.tvs;
  }

  select(tv: Tv) {
    if (this.selected?.id === tv.id && this.selected.ip === tv.ip && (this.phase === 'connected' || this.phase === 'waking')) return;
    this.selected = tv;
    saveLastTv(tv);
    void this.start();
  }

  /** בודק אם המסך דולק, ואם כן מתחבר. */
  async start() {
    const tv = this.selected;
    if (!tv) return;
    if (tv.dlnaOnly) {
      this.#reset('idle');
      return;
    }
    const run = this.#reset('checking');
    if (isValidMac(tv.mac)) {
      const power = await wakeService.checkPower(tv.ip, tv.mac);
      if (run !== this.#run) return;
      if (power.status === 'offline') {
        this.phase = 'off';
        return;
      }
    }
    await this.#connect(tv, run, 1);
  }

  async wake() {
    const tv = this.selected;
    if (!tv) return;
    if (!isValidMac(tv.mac)) {
      this.notify(t.noMac);
      return;
    }
    const run = this.#reset('waking');
    const result = await wakeService.wake(tv.ip, tv.mac, tv.wolBroadcast);
    if (run !== this.#run) return;
    if (result.status !== 'awake') {
      this.phase = 'off';
      this.notify(t.wakeFailed);
      return;
    }
    // המסך עונה לרשת כמה שניות לפני שהוא מקבל חיבורים.
    await this.#connect(tv, run, 5);
  }

  async turnOff() {
    const remote = this.#remote;
    if (!remote) return;
    try {
      await remote.turnOff();
    } catch {
      // יש מסכים שמתנתקים לפני שהם עונים; סגירת החיבור מטפלת בזה.
      if (remote === this.#remote && this.phase === 'connected') {
        this.notify(t.actionFailed);
        return;
      }
    }
    this.#reset('off');
  }

  press(name: string) {
    return this.#act((remote) => remote.sendButton(name));
  }

  media(action: 'play' | 'pause' | 'rewind' | 'fastForward') {
    return this.#act((remote) => remote.sendMessage({ type: 'request', uri: `ssap://media.controls/${action}` }));
  }

  async changeVolume(direction: 'up' | 'down') {
    const ok = await this.#act((remote) =>
      remote.sendMessage({ type: 'request', uri: direction === 'up' ? 'ssap://audio/volumeUp' : 'ssap://audio/volumeDown' })
    );
    if (!ok) return;
    clearTimeout(this.#volumeTimer);
    this.#volumeTimer = setTimeout(() => void this.#refreshVolume(), 250);
  }

  async toggleMute() {
    const next = !this.muted;
    if (await this.#act((remote) => remote.setMute(next))) this.muted = next;
  }

  sendText(text: string) {
    return this.#act((remote) => remote.sendText(text));
  }

  sendDelete() {
    return this.#act((remote) => remote.sendDelete());
  }

  sendEnter() {
    return this.#act((remote) => remote.sendEnter());
  }

  async showMessage(message: string) {
    const ok = await this.#act((remote) => remote.createToast(message));
    if (ok) this.notify(t.messageSent);
    return ok;
  }

  /** כתובת של צילום מסך עדכני. נזרקת שגיאה אם המסך לא החזיר תמונה. */
  async screenshot(): Promise<string> {
    if (!this.#remote) throw new Error('not connected');
    const url = await this.#remote.takeScreenshot();
    return `${resolveProxyPath('/proxy')}?url=${encodeURIComponent(url)}&t=${Date.now()}`;
  }

  /** כשחוזרים לדף, הטלפון אולי כבר סגר את החיבור. */
  resume() {
    if (this.phase === 'connected') void this.#refreshVolume();
    else if (this.phase === 'error') void this.start();
  }

  /** מתנתק ושוכח את המסך, כדי שרענון לא יתחבר אליו שוב. המסך נשאר דולק. */
  disconnect() {
    this.selected = null;
    clearLastTv();
    this.#reset('idle');
  }

  stop() {
    this.#reset('idle');
  }

  notify(text: string) {
    this.notice = text;
    clearTimeout(this.#noticeTimer);
    this.#noticeTimer = setTimeout(() => (this.notice = ''), 4000);
  }

  #reset(phase: Phase): number {
    clearInterval(this.#keepAlive);
    clearTimeout(this.#volumeTimer);
    this.#dispose();
    this.volume = null;
    this.muted = false;
    this.errorText = '';
    this.phase = phase;
    return ++this.#run;
  }

  #dispose() {
    const remote = this.#remote;
    this.#remote = null;
    if (!remote) return;
    remote.removeAllListeners();
    const sockets = [remote.ws, remote.inputWs];
    remote.disconnect();
    for (const socket of sockets) socket?.close();
  }

  async #connect(tv: Tv, run: number, attempts: number) {
    for (let attempt = 1; ; attempt++) {
      this.phase = 'connecting';
      try {
        await this.#connectOnce(tv);
        break;
      } catch (error) {
        if (run !== this.#run) return;
        this.#dispose();
        if (error instanceof Rejected || attempt >= attempts) {
          this.errorText = error instanceof Rejected ? t.rejected : t.errorHint;
          this.phase = 'error';
          return;
        }
        await sleep(2500);
        if (run !== this.#run) return;
      }
    }
    if (run !== this.#run) return;
    this.phase = 'connected';
    this.#remote?.on('disconnect', () => {
      if (run === this.#run) void this.start();
    });
    this.#keepAlive = setInterval(() => void this.#refreshVolume(), KEEP_ALIVE);
    void this.#refreshVolume();
  }

  #connectOnce(tv: Tv): Promise<void> {
    const remote = new WebOSRemote({
      ip: tv.ip,
      clientKey: effectiveKey(tv),
      proxyUrl: resolveWebSocketUrl('/ws')
    });
    this.#remote = remote;

    return new Promise<void>((resolve, reject) => {
      let timer = setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT);
      const finish = (done: () => void) => {
        clearTimeout(timer);
        remote.off('message', onMessage);
        done();
      };
      const onMessage = (message: { type: string }) => {
        if (message.type === 'error') finish(() => reject(new Rejected()));
      };
      remote.on('message', onMessage);
      remote.on('prompt', () => {
        if (remote !== this.#remote) return;
        this.phase = 'prompt';
        clearTimeout(timer);
        timer = setTimeout(() => reject(new Error('prompt timeout')), PROMPT_TIMEOUT);
      });
      remote.once('registered', (key) => {
        savePairedKey(tv, key);
        finish(resolve);
      });
      remote.connect().catch((error) => finish(() => reject(error)));
    });
  }

  async #act(action: (remote: WebOSRemote) => Promise<unknown>): Promise<boolean> {
    const remote = this.#remote;
    if (!remote || this.phase !== 'connected') return false;
    try {
      await action(remote);
      return true;
    } catch {
      if (remote === this.#remote) this.notify(t.actionFailed);
      return false;
    }
  }

  /** משמש גם כבדיקת חיים: בלי תשובה מתחברים מחדש. */
  async #refreshVolume() {
    const remote = this.#remote;
    if (!remote) return;
    try {
      const response = await remote.sendMessage({ type: 'request', uri: 'ssap://audio/getVolume' });
      if (remote !== this.#remote) return;
      // בדגמים חדשים הנתונים נמצאים בתוך volumeStatus.
      const status = response.payload?.volumeStatus ?? response.payload ?? {};
      this.volume = typeof status.volume === 'number' && status.volume >= 0 ? status.volume : null;
      this.muted = Boolean(status.muteStatus ?? status.muted ?? status.mute);
    } catch (error) {
      if (remote !== this.#remote) return;
      const dead = remote.ws?.readyState !== 1 || String(error).includes('timed out');
      if (dead) void this.start();
    }
  }
}

export const remote = new RemoteState();
