[English](./README.md) | [עברית](./README.he.md)

<div dir="rtl">

# dlna.js

מציאת המסכים, הרמקולים ושרתי המדיה ברשת, עיון בקבצים וניגון.

בלי תלויות. עובד עם Node.js 22.12 ומעלה ועם Bun. כתוב ב־TypeScript.

</div>

```bash
npm install dlna.js
```

<div dir="rtl">

## התחלה מהירה

שומרים בקובץ `devices.mjs` ומריצים `node devices.mjs`:

</div>

```js
import { discover } from 'dlna.js';

for await (const device of discover()) {
  console.log(device.name, device.address, device.isRenderer ? '(player)' : '(media server)');
}
```

<div dir="rtl">

ניגון על מסך:

</div>

```js
for await (const device of discover()) {
  if (device.isRenderer) {
    await device.play('http://192.168.1.10/song.mp3');
    break;
  }
}
```

<div dir="rtl">

המסך מוריד את הקובץ בעצמו, ולכן הכתובת צריכה להיות נגישה ממנו. רוב המסכים מקבלים רק `http:`, ולא `https:`.

## עיון בשרת מדיה

</div>

```js
for await (const item of server.browse()) console.log(item.kind, item.title);
for await (const item of server.browse(folder)) await tv.play(item);
```

<div dir="rtl">

## שליטה בניגון

</div>

```js
await tv.pause();
await tv.resume();
await tv.seek(90);
await tv.stop();
await tv.volume(25);
await tv.mute(true);
await tv.status();
```

<div dir="rtl">

## רשימת שירים

</div>

```js
const songs = await Array.fromAsync(server.browse(folder));
const queue = tv.queue();
queue.subscribe((state) => console.log(state.phase, state.position));
await queue.play(songs);
await queue.next();
```

<div dir="rtl">

התוכנית צריכה להמשיך לרוץ כדי שהרשימה תתקדם, כי המסך זוכר לכל היותר שיר אחד קדימה.

## לא נמצאו מכשירים?

- המחשב והמכשירים צריכים להיות באותה רשת. רשת אורחים בדרך כלל חוסמת.
- יש לאפשר לתוכנית לעבור בחומת האש (UDP, פורט 1900).
- עם VPN או מכונות וירטואליות, מעבירים ב־`interfaces` את כתובת המחשב ברשת הביתית.
- יש מסכים שעונים רק כשהם דולקים.

כל האפשרויות נמצאות ב־[README באנגלית](./README.md).

</div>
