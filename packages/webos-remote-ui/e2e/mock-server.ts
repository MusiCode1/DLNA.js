/** שרת בדיקות: מגיש את ה-build תחת /v2 ומדמה את proxy-server ואת המסך. הרצה: bun e2e/mock-server.ts */
import { join } from 'node:path';

const build = join(import.meta.dir, '..', 'build');
const tv = { on: true, stage: 'idle', player: null as null | { entries: number[]; current: number; phase: string }, checkDelay: 0, reject: false, prompt: false, volume: 12, muted: false, log: [] as string[] };
const songs = ['לכה דודי', 'שלום עליכם', 'מנוחה ושמחה', 'יום זה לישראל'];
const sockets = new Set<Bun.ServerWebSocket<{ target: string }>>();

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><rect width="960" height="540" fill="#24566b"/><circle cx="700" cy="150" r="70" fill="#f2c14e"/><path d="M0 420l260-190 210 150 170-110 320 220v50H0z" fill="#12313d"/></svg>`;
const list = [
  { name: 'Turciz-Basement', ip: '10.0.0.41', 'mac-address': 'AA:BB:CC:00:00:41', 'client-key': 'k41' },
  { name: 'Turciz-Living-Room', ip: '10.0.0.42', 'mac-address': 'AA:BB:CC:00:00:42', wol_broadcast: '10.0.0.255', 'client-key': 'k42' },
  { name: 'Galim-Living-Room', ip: '10.0.0.43', 'mac-address': 'AA:BB:CC:00:00:43', 'client-key': 'k43' }
];

Bun.serve<{ target: string }, never>({
  port: Number(process.env.PORT ?? 4180),
  idleTimeout: 60,
  async fetch(request, server) {
    const url = new URL(request.url);
    if (url.pathname === '/mock') {
      if (request.method === 'POST') {
        const body = (await request.json()) as Partial<typeof tv> & { drop?: boolean };
        if (body.drop) for (const socket of sockets) socket.close();
        delete body.drop;
        Object.assign(tv, body);
      }
      return Response.json(tv);
    }
    if (url.pathname === '/ws') {
      return server.upgrade(request, { data: { target: url.searchParams.get('targetUrl') ?? '' } })
        ? undefined
        : new Response('upgrade', { status: 400 });
    }
    if (url.pathname === '/api/wake') {
      const body = (await request.json()) as { dryRun?: boolean; broadcast?: string };
      if (!body.dryRun) {
        tv.log.push(`wake ${body.broadcast ?? 'default'}`);
        await Bun.sleep(400);
        tv.on = true;
      } else await Bun.sleep(tv.checkDelay);
      return Response.json({ status: tv.on ? 'awake' : 'offline' });
    }
    if (url.pathname === '/proxy') return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
    if (url.pathname === '/api/tvs') {
      const tvs = list.map(({ 'client-key': _, ...item }) => ({ id: item.name, ...item }));
      return Response.json({ music: true, remote: true, tvs: [...tvs, { id: 'uuid:kodi', name: 'Kodi', ip: '10.0.0.50', dlnaOnly: true }] });
    }
    if (url.pathname === '/api/media') return Response.json([{ id: 'nas', name: 'סרטונים' }]);
    if (url.pathname === '/api/media/nas/items') {
      if (url.searchParams.get('folder') === '0') return Response.json([{ id: 'f', title: 'שירי שבת', kind: 'folder', playable: false }]);
      return Response.json(songs.map((title, i) => ({ id: `s${i}`, title, kind: 'video', duration: 200, playable: true })));
    }
    if (url.pathname.endsWith('/events')) {
      let timer: ReturnType<typeof setInterval>;
      const stream = new ReadableStream({
        start(controller) {
          let sent = '';
          timer = setInterval(() => {
            const entries = tv.player?.entries ?? [];
            const view = JSON.stringify({
              stage: tv.stage, phase: tv.player?.phase ?? 'idle', current: tv.player?.current ?? null, position: 42, duration: 200,
              entries: entries.map((i) => ({ key: i, title: songs[i], duration: 200 })), ...(tv.stage === 'failed' && { failure: 'noWake' })
            });
            if (view !== sent) controller.enqueue(`data: ${(sent = view)}\n\n`);
          }, 30);
        },
        cancel: () => clearInterval(timer)
      });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    }
    if (url.pathname.startsWith('/api/players/')) {
      const body = (await request.json()) as { action: string; item?: string; key?: number; to?: number };
      tv.log.push(`${decodeURIComponent(url.pathname.split('/').at(-1)!)} ${body.action} ${body.item ?? body.key ?? ''}`.trim());
      const index = Number(body.item?.slice(1) ?? 0);
      if (body.action === 'play') {
        if (!tv.on && !url.pathname.includes('kodi')) {
          tv.stage = 'waking';
          await Bun.sleep(600);
          tv.on = true;
          tv.stage = 'starting';
          await Bun.sleep(200);
        }
        tv.stage = 'done';
        tv.player = { entries: songs.map((_, i) => i), current: index, phase: 'playing' };
      } else if (tv.player) {
        if (body.action === 'pause') tv.player.phase = 'paused';
        if (body.action === 'resume') tv.player.phase = 'playing';
        if (body.action === 'next') tv.player.current++;
        if (body.action === 'jump') tv.player.current = body.key!;
        if (body.action === 'stop') tv.player.phase = 'idle';
        if (body.action === 'remove') tv.player.entries = tv.player.entries.filter((key) => key !== body.key);
        if (body.action === 'move') {
          const rest = tv.player.entries.filter((key) => key !== body.key);
          tv.player.entries = rest.toSpliced(body.to!, 0, body.key!);
        }
      }
      return Response.json({ ok: true });
    }
    if (url.pathname.startsWith('/v2/')) {
      const file = Bun.file(join(build, url.pathname.slice(4) || 'index.html'));
      if (await file.exists()) return new Response(file);
    }
    return new Response('not found', { status: 404 });
  },
  websocket: {
    open(ws) {
      sockets.add(ws);
      if (!tv.on) ws.close();
      else setTimeout(() => ws.send('{"type":"proxy_connected"}'), 80);
    },
    close(ws) {
      sockets.delete(ws);
    },
    message(ws, data) {
      const text = String(data);
      if (ws.data.target.includes('pointer')) {
        tv.log.push(text.match(/name:(\w+)/)?.[1] ?? text);
        return;
      }
      const message = JSON.parse(text);
      // השרת האמיתי שולח כל הודעה פעמיים.
      const reply = (body: object) => {
        const raw = JSON.stringify({ id: message.id, ...body });
        ws.send(raw);
        ws.send(raw);
      };
      if (message.type === 'register') {
        // המפתח נמצא בשרת.
        tv.log.push(`register ${message.payload['client-key'] ?? list.find((item) => ws.data.target.includes(item.ip))?.['client-key']}`);
        if (tv.reject) return reply({ type: 'error', error: '403 rejected' });
        const registered = () => reply({ type: 'registered', payload: { 'client-key': message.payload['client-key'] ?? 'new' } });
        if (!tv.prompt) return registered();
        reply({ type: 'response', payload: { pairingType: 'PROMPT' } });
        setTimeout(registered, 1500);
        return;
      }
      const uri = message.uri.replace('ssap://', '');
      if (uri !== 'audio/getVolume') tv.log.push(message.payload?.text ?? message.payload?.message ?? uri);
      if (uri === 'audio/volumeUp') tv.volume++;
      if (uri === 'audio/volumeDown') tv.volume--;
      if (uri === 'audio/setMute') tv.muted = message.payload.mute;
      if (uri === 'system/turnOff') tv.on = false;
      const payload = uri.endsWith('getPointerInputSocket')
        ? { socketPath: 'wss://tv/pointer' }
        : uri === 'tv/executeOneShot'
          ? { imageUri: 'http://tv/shot.jpg' }
          : uri === 'audio/getVolume'
            ? { volumeStatus: { volume: tv.volume, muteStatus: tv.muted } }
            : { returnValue: true };
      reply({ type: 'response', payload });
      if (uri === 'system/turnOff') setTimeout(() => sockets.forEach((socket) => socket.close()), 150);
    }
  }
});
