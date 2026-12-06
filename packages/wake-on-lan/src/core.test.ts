import { expect, test } from 'bun:test';
import { buildMagicPacket } from './core';

test('הודעת ההדלקה', () => {
  const packet = buildMagicPacket('01-02:03:04:05:aF');
  expect(packet).toHaveLength(102);
  expect([...packet.slice(0, 12)]).toEqual([255, 255, 255, 255, 255, 255, 1, 2, 3, 4, 5, 0xaf]);
  expect([...packet.slice(-6)]).toEqual([1, 2, 3, 4, 5, 0xaf]);
  expect(() => buildMagicPacket('xx')).toThrow();
});
