// Plays a whole folder:  node queue.mjs <player name> <server name> <folder id>
import { find } from './find.mjs';

const [playerName, serverName, folder] = process.argv.slice(2);
if (!folder) {
  console.error('Usage: node queue.mjs <player name> <server name> <folder id>');
  process.exit(1);
}
const player = await find(playerName, (device) => device.isRenderer);
const server = await find(serverName, (device) => device.isServer);
const tracks = (await Array.fromAsync(server.browse(folder))).filter((item) => item.kind === 'audio' || item.kind === 'video');

const queue = player.queue();
let shown;
queue.subscribe((state, error) => {
  if (error) console.error(error.message);
  if (state.phase === 'playing' && state.current !== shown) {
    shown = state.current;
    console.log(state.entries.find((entry) => entry.key === shown)?.track.title);
  }
  if (state.phase === 'idle') queue.close();
});
await queue.play(tracks);
