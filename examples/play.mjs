// Plays a file:  node play.mjs <player name> <address>
import { find } from './find.mjs';

const [name, url] = process.argv.slice(2);
if (!url) {
  console.error('Usage: node play.mjs <player name> <address>');
  process.exit(1);
}
const player = await find(name, (device) => device.isRenderer);
await player.play(url);
console.log(`Playing on ${player.name}`);
