import { expect, test, type Page } from '@playwright/test';

const mock = (page: Page, data: object) => page.request.post('/mock', { data });
const log = async (page: Page) => (await (await page.request.get('/mock')).json()).log as string[];
const living = (page: Page) => page.getByRole('button', { name: 'טורקיז סלון' });
const connected = (page: Page) => expect(page.getByText('מחובר', { exact: true })).toBeVisible();

test.beforeEach(async ({ page }) => {
  await mock(page, { on: true, stage: 'idle', player: null, checkDelay: 0, reject: false, prompt: false, volume: 12, muted: false, log: [] });
  await page.goto('./');
});

test('בחירת מסך מתחברת, ורענון חוזר לאותו מסך', async ({ page }) => {
  await expect(page.getByText('איזה מסך להפעיל?')).toBeVisible();
  expect(await log(page)).toEqual([]);
  await living(page).click();
  await connected(page);
  await page.reload();
  await connected(page);
  expect((await log(page)).filter((line) => line.startsWith('register'))).toEqual(['register k42', 'register k42']);
});

test('כל לחיצה נשלחת פעם אחת, ולחיצה ארוכה חוזרת', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await mock(page, { log: [] });
  await page.getByRole('button', { name: 'אישור' }).click();
  await page.getByRole('button', { name: 'חזרה' }).click();
  for (const [name, x, y] of [['למעלה', 0.5, 0.1], ['שמאלה', 0.1, 0.5], ['ימינה', 0.9, 0.5], ['למטה', 0.5, 0.9]] as const) {
    const box = (await page.getByRole('button', { name }).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
  }
  await expect.poll(() => log(page)).toEqual(['ENTER', 'BACK', 'UP', 'LEFT', 'RIGHT', 'DOWN']);

  await page.getByRole('button', { name: 'הגברה' }).hover();
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  const ups = (await log(page)).filter((line) => line === 'audio/volumeUp').length;
  expect(ups).toBeGreaterThan(2);
  await expect(page.locator('output strong')).toHaveText(String(12 + ups));
  await page.waitForTimeout(500);
  expect((await log(page)).filter((line) => line === 'audio/volumeUp').length).toBe(ups);
});

test('חצי המקלדת שולטים במסך', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await mock(page, { log: [] });
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect.poll(() => log(page)).toEqual(['LEFT', 'ENTER']);
});

test('כיבוי דורש אישור, והדלקה מתחברת לבד', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await page.getByRole('button', { name: 'כיבוי' }).click();
  await page.getByRole('button', { name: 'ביטול', exact: true }).click();
  expect(await log(page)).not.toContain('system/turnOff');
  await page.getByRole('button', { name: 'כיבוי' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'כיבוי' }).click();
  await expect(page.getByText('המסך כבוי')).toBeVisible();
  await page.getByRole('button', { name: 'הדלקת המסך' }).click();
  await connected(page);
});

for (const [name, target] of [['טורקיז סלון', '10.0.0.255'], ['גלים סלון', 'default']] as const) {
  test(`הדלקת ${name} נשלחת אל ${target}`, async ({ page }) => {
    await mock(page, { on: false });
    await page.getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'הדלקת המסך' }).click();
    await connected(page);
    expect(await log(page)).toContain(`wake ${target}`);
  });
}

test('אפשר להדליק כבר בזמן החיפוש', async ({ page }) => {
  await mock(page, { on: false, checkDelay: 3000 });
  await living(page).click();
  await expect(page.getByText('בודק אם המסך דולק')).toBeVisible();
  await page.getByRole('button', { name: 'הדלקת המסך' }).click();
  await connected(page);
  // תוצאת החיפוש שבוטל מגיעה אחרי החיבור, ולא משנה אותו.
  await page.waitForTimeout(3000);
  await connected(page);
  expect((await log(page)).filter((line) => line.startsWith('register'))).toHaveLength(1);
});

test('מסך כבוי לא מציג שלט', async ({ page }) => {
  await mock(page, { on: false });
  await living(page).click();
  await expect(page.getByText('המסך כבוי')).toBeVisible();
  await expect(page.getByRole('button', { name: 'אישור' })).toHaveCount(0);
});

test('השלט מופיע רק אחרי אישור על המסך', async ({ page }) => {
  await mock(page, { prompt: true });
  await living(page).click();
  await expect(page.getByText('מחכה לאישור על המסך')).toBeVisible();
  await expect(page.getByRole('button', { name: 'אישור' })).toHaveCount(0);
  await connected(page);
});

test('מסך שדוחה את המפתח מציג הסבר', async ({ page }) => {
  await mock(page, { reject: true });
  await living(page).click();
  await expect(page.getByText('המסך דחה את החיבור.')).toBeVisible();
});

test('חיבור שנפל מתחדש לבד', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await mock(page, { log: [], drop: true });
  await expect.poll(() => log(page)).toContain('register k42');
  await connected(page);
  await page.getByRole('button', { name: 'בית' }).click();
  await expect.poll(() => log(page)).toContain('HOME');
});

test('הקלדה נשלחת פעם אחת', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await mock(page, { log: [] });
  await page.getByRole('button', { name: 'מקלדת' }).click();
  await page.getByLabel('טקסט לכתיבה על המסך').pressSequentially('שלום');
  await page.getByRole('button', { name: 'כתיבה על המסך' }).click();
  await expect.poll(() => log(page)).toEqual(['שלום']);
});

test('התנתקות משאירה את המסך דולק, ורענון לא מתחבר שוב', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await mock(page, { log: [] });
  await page.getByRole('button', { name: 'התנתקות' }).click();
  await expect(page.getByText('איזה מסך להפעיל?')).toBeVisible();
  await expect(living(page)).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(living(page)).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await log(page)).toEqual([]);
  await living(page).click();
  await connected(page);
});

test('מעבר בין מסכים מתנתק מהקודם', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await page.getByRole('button', { name: 'גלים סלון' }).click();
  await expect.poll(() => log(page)).toContain('register k43');
  await connected(page);
});

for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`השלט נכנס לרוחב ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size);
    await living(page).click();
    await connected(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

const openSongs = async (page: Page) => {
  await page.getByRole('button', { name: 'שירים', exact: true }).click();
  await page.getByRole('button', { name: 'שירי שבת' }).click();
  await expect(page.getByRole('button', { name: /^לכה דודי/ })).toBeVisible();
};
const bar = (page: Page) => page.getByRole('complementary', { name: 'מתנגן עכשיו' });

test('שיר במסך כבוי: נדלק, מתנגן, והחצים עובדים באותו דף', async ({ page }) => {
  await mock(page, { on: false });
  await living(page).click();
  await expect(page.getByText('המסך כבוי')).toBeVisible();
  await openSongs(page);
  await page.getByRole('button', { name: /^שלום עליכם/ }).click();
  await expect(bar(page)).toContainText('מדליק את המסך');
  await expect(bar(page)).toContainText('שלום עליכם');
  expect(await log(page)).toContain('Turciz-Living-Room play s1');
  await page.getByRole('button', { name: 'שלט', exact: true }).click();
  await connected(page);
  await mock(page, { log: [] });
  await page.getByRole('button', { name: 'אישור' }).click();
  await expect.poll(() => log(page)).toContain('ENTER');
  await expect(bar(page)).toContainText('שלום עליכם');
});

test('פס הניגון והתור', async ({ page }) => {
  await living(page).click();
  await connected(page);
  await openSongs(page);
  await page.getByRole('button', { name: 'ניגון הכול' }).click();
  await expect(bar(page)).toContainText('לכה דודי');
  await bar(page).getByRole('button', { name: 'השהיה' }).click();
  await bar(page).getByRole('button', { name: 'ניגון' }).click();
  await bar(page).getByRole('button', { name: 'הבא' }).click();
  await expect(bar(page)).toContainText('שלום עליכם');
  await page.getByRole('button', { name: /^תור/ }).click();
  await page.getByRole('button', { name: 'הזזה למעלה: יום זה לישראל' }).click();
  await page.getByRole('button', { name: 'הסרה: לכה דודי' }).click();
  await expect(page.locator('ol bdi')).toHaveText(['שלום עליכם', 'יום זה לישראל', 'מנוחה ושמחה']);
  await page.locator('ol').getByRole('button', { name: /^מנוחה ושמחה/ }).click();
  await expect(bar(page)).toContainText('מנוחה ושמחה');
  await bar(page).getByRole('button', { name: 'עצירה' }).click();
  await expect(bar(page)).toHaveCount(0);
});

test('הוספה לתור וחיפוש המסך שנכשל', async ({ page }) => {
  await living(page).click();
  await openSongs(page);
  await page.getByRole('button', { name: 'הוספה לתור: לכה דודי' }).click();
  await expect(page.getByText('נוסף לתור.')).toBeVisible();
  await mock(page, { stage: 'failed' });
  await expect(page.getByText('המסך לא נדלק.')).toBeVisible();
  await bar(page).getByRole('button', { name: 'סגירה' }).click();
  await expect(bar(page)).toHaveCount(0);
});

test('נגן שאינו מסך LG: שירים בלי שלט', async ({ page }) => {
  await page.getByRole('button', { name: 'Kodi' }).click();
  await expect(page.getByRole('button', { name: 'שלט', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'שירי שבת' }).click();
  await page.getByRole('button', { name: /^לכה דודי/ }).click();
  await expect(bar(page)).toContainText('לכה דודי');
  expect(await log(page)).toEqual(['uuid:kodi play s0']);
});

test('ממשק השירים נכנס לרוחב 360', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await living(page).click();
  await openSongs(page);
  await page.getByRole('button', { name: 'ניגון הכול' }).click();
  await expect(bar(page)).toContainText('לכה דודי');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const tab of ['שירים', 'תור', 'שלט']) {
    await page.getByRole('button', { name: new RegExp(`^${tab}`) }).first().click();
    await page.screenshot({ path: `${process.env.SHOTS ?? 'test-results'}/${{ שירים: 'songs', תור: 'queue', שלט: 'remote' }[tab]}.png` });
  }
});
