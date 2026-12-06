import { discover } from 'dlna.js';

/** The first device whose name contains `name` and that passes `test`. */
export async function find(name, test) {
  for await (const device of discover()) {
    if (test(device) && device.name.toLowerCase().includes(name.toLowerCase())) return device;
  }
  console.error(`No device named "${name}" was found.`);
  process.exit(1);
}
