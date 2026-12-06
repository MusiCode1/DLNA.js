/** החלק הטהור: בניית ההודעה שמדליקה מכשיר. */
export function buildMagicPacket(mac: string): Uint8Array {
  const hex = mac.replace(/[:\-\s]/g, '');
  if (!/^[0-9a-f]{12}$/i.test(hex)) throw new Error('פורמט כתובת MAC אינו תקין. הכתובת צריכה להכיל 12 תווים הקסדצימליים.');
  const address = hex.match(/../g)!.map((pair) => parseInt(pair, 16));
  const packet = new Uint8Array(6 + 16 * 6).fill(0xff, 0, 6);
  for (let i = 0; i < 16; i++) packet.set(address, 6 + i * 6);
  return packet;
}
