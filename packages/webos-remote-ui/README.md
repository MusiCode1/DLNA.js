# webos-remote-ui

ממשק השלט למסכי LG, ב־SvelteKit. נבנה לאתר סטטי, ו־`proxy-server` מגיש אותו תחת `/v2/`.

| קובץ | תפקיד |
|---|---|
| `src/lib/remote.svelte.ts` | מצב השלט: בחירת מסך, הדלקה, חיבור, חיבור מחדש ופקודות |
| `src/lib/tv-list.ts` | טעינת `tv-list.json`, המסך האחרון ומפתחות החיבור |
| `src/lib/texts.ts` | כל הטקסטים, כולל שמות התצוגה של המסכים |
| `src/routes/` | רכיבי התצוגה |
| `e2e/` | בדיקות מול מסך מדומה (`mock-server.ts`) |

```bash
bun install
bun run check
bun run test     # CHROMIUM_PATH לדפדפן שלא הותקן דרך Playwright
bun run build    # התוצר ב־build/
```

**פריסה:** מעתיקים את `build/` אל `packages/proxy-server/public/v2/`, **חוץ מ־`tv-list.json`**. הקובץ שבמחשב מחזיק את המפתחות העדכניים של המסכים.
