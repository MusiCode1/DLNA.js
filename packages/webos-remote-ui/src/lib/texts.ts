/** כל הטקסטים של הממשק במקום אחד. */

/** שמות תצוגה למסכים, לפי השם ב־tv-list.json. מסך שלא מופיע כאן מוצג בשמו. */
const TV_LABELS: Record<string, string> = {
  'Turciz-Living-Room': 'טורקיז סלון',
  'Turciz-Basement': 'טורקיז מרתף',
  'Galim-Living-Room': 'גלים סלון'
};

export const tvLabel = (name: string) => TV_LABELS[name] ?? name;

export const t = {
  title: 'שלט למסך',
  pickTv: 'בחירת מסך',
  pickTvFirst: 'איזה מסך להפעיל?',
  listFailed: 'רשימת המסכים לא נטענה.',
  retry: 'ניסיון חוזר',

  status: {
    idle: 'לא נבחר מסך',
    checking: 'בודק אם המסך דולק',
    off: 'המסך כבוי',
    waking: 'מדליק את המסך',
    connecting: 'מתחבר למסך',
    prompt: 'מחכה לאישור על המסך',
    connected: 'מחובר',
    error: 'אין חיבור למסך'
  },
  wakingHint: 'זה יכול לקחת עד דקה.',
  promptHint: 'על המסך מופיעה בקשת חיבור. צריך לאשר אותה עם השלט הרגיל.',
  errorHint: 'ייתכן שהמסך כבוי או לא מחובר לרשת.',
  rejected: 'המסך דחה את החיבור.',
  wakeFailed: 'המסך לא הגיב. כדאי לבדוק שהוא מחובר לחשמל ולנסות שוב.',
  noMac: 'אי אפשר להדליק את המסך הזה מרחוק, כי לא הוגדרה לו כתובת MAC.',
  actionFailed: 'הפעולה לא הגיעה למסך. נסו שוב.',

  turnOn: 'הדלקת המסך',
  turnOff: 'כיבוי',
  disconnect: 'התנתקות',
  turnOffAsk: 'לכבות את המסך?',
  cancel: 'ביטול',
  close: 'סגירה',

  back: 'חזרה',
  home: 'בית',
  mute: 'השתקה',
  unmute: 'ביטול השתקה',
  up: 'למעלה',
  down: 'למטה',
  left: 'שמאלה',
  right: 'ימינה',
  ok: 'אישור',
  volumeUp: 'הגברה',
  volumeDown: 'הנמכה',
  volume: 'עוצמה',
  rewind: 'אחורה',
  play: 'ניגון',
  pause: 'השהיה',
  forward: 'קדימה',

  screen: 'צפייה במסך',
  screenLoading: 'טוען תמונה',
  screenFailed: 'לא התקבלה תמונה מהמסך.',
  screenAlt: 'מה שמוצג עכשיו על המסך',

  keyboard: 'מקלדת',
  keyboardHint: 'קודם בוחרים על המסך את שדה הכתיבה.',
  keyboardLabel: 'טקסט לכתיבה על המסך',
  keyboardSend: 'כתיבה על המסך',
  keyboardDelete: 'מחיקת תו',
  keyboardEnter: 'Enter',

  message: 'הודעה',
  messageLabel: 'הודעה שתופיע על המסך',
  messageSend: 'הצגה על המסך',
  messageSent: 'ההודעה נשלחה למסך.',

  tabs: 'מה להציג',
  tabRemote: 'שלט',
  tabMusic: 'שירים',
  tabQueue: 'תור',

  servers: 'מקורות',
  noServers: 'לא נמצא שרת מדיה ברשת.',
  mediaFailed: 'הרשימה לא נטענה.',
  mediaLoading: 'טוען',
  mediaEmpty: 'התיקייה ריקה.',
  filter: 'חיפוש בתיקייה',
  filterEmpty: 'לא נמצא.',
  playAll: 'ניגון הכול',
  addToQueue: 'הוספה לתור',
  added: 'נוסף לתור.',
  commandFailed: 'הפעולה לא הצליחה. נסו שוב.',

  queueEmpty: 'התור ריק. בוחרים שיר בלשונית "שירים".',
  queueClear: 'ניקוי התור',
  moveUp: 'הזזה למעלה',
  moveDown: 'הזזה למטה',
  remove: 'הסרה',

  nowPlaying: 'מתנגן עכשיו',
  next: 'הבא',
  previous: 'הקודם',
  stop: 'עצירה',
  seek: 'מיקום בשיר',
  stage: {
    checking: 'בודק אם המסך דולק',
    waking: 'מדליק את המסך',
    finding: 'מחכה שהמסך יהיה מוכן',
    starting: 'מתחיל לנגן'
  } as Record<string, string>,
  failure: {
    cannotWake: 'המסך כבוי, ואי אפשר להדליק אותו מרחוק.',
    noWake: 'המסך לא נדלק.',
    noPlayer: 'המסך דולק, אבל לא מקבל ניגון.',
    refused: 'המסך לא הצליח לנגן את השיר.'
  } as Record<string, string>,

  manual: 'מסך אחר',
  manualIp: 'כתובת IP',
  manualMac: 'כתובת MAC (להדלקה מרחוק)',
  manualKey: 'מפתח חיבור (לא חובה)',
  manualIpBad: 'כתובת IP לא תקינה. לדוגמה: 192.168.1.42',
  manualMacBad: 'כתובת MAC לא תקינה. לדוגמה: AA:BB:CC:DD:EE:FF',
  manualConnect: 'חיבור'
};
