import { Hono } from 'hono';

/** תמונות ממכשירים ברשת: צילום מסך ועטיפות. רק ממכשירים מוכרים, ורק תמונות. */
export function images(isKnown: (host: string) => boolean) {
  return new Hono().get('/proxy', async (c) => {
    let url: URL;
    try {
      url = new URL(c.req.query('url') ?? '');
    } catch {
      return c.text('כתובת לא תקינה', 400);
    }
    if (!/^https?:$/.test(url.protocol) || !isKnown(url.hostname)) return c.text('המכשיר לא מוכר', 403);
    try {
      // למסכים יש תעודה עצמית.
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), tls: { rejectUnauthorized: false } });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !/^image\/(jpeg|png|gif|webp|bmp)/i.test(type)) return c.text('לא התקבלה תמונה', 500);
      return new Response(response.body, { headers: { 'content-type': type, 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' } });
    } catch {
      return c.text('המכשיר לא ענה', 500);
    }
  });
}
