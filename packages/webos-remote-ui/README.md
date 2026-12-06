# webos-remote-ui

שלט למסכי LG וניגון שירים ב־DLNA, ב־SvelteKit. נבנה לאתר סטטי, ו־`app-server` מגיש אותו.

| קובץ | תפקיד |
|---|---|
| `src/lib/remote.svelte.ts` | מצב השלט: בחירת מסך, הדלקה, חיבור, חיבור מחדש ופקודות |
| `src/lib/tv-list.ts` | רשימת המסכים מהשרת והמסך האחרון |
| `src/lib/music.svelte.ts` | שירים, תור ומה מתנגן |
| `src/lib/texts.ts` | כל הטקסטים, כולל שמות התצוגה של המסכים |
| `src/routes/` | רכיבי התצוגה |
| `e2e/` | בדיקות מול מסך מדומה (`mock-server.ts`) |

```bash
bun install
bun run check
bun run test     # CHROMIUM_PATH לדפדפן שלא הותקן דרך Playwright
bun run build    # התוצר ב־build/
```

**פריסה:** `app-server` מגיש את `build/`. רשימת המסכים והמפתחות נמצאים בשרת.
