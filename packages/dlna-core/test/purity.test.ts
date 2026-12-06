import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const core = join(import.meta.dir, '../src/core');
const forbidden = /\b(fetch|setTimeout|setInterval|setImmediate|Date|performance|process|Buffer|console|require|await|Promise)\b|Math\.random|crypto\./;

for (const file of readdirSync(core)) {
  test(`core/${file} is pure`, () => {
    const code = readFileSync(join(core, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code).not.toMatch(forbidden);
    for (const [, from] of code.matchAll(/from '([^']+)'/g)) expect(from).toMatch(/^\.\/[a-z]+\.js$/);
  });
}
