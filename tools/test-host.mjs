// These fixtures run inside the test process. Production sockets only accept inputs.
import { createServer } from 'vite';
import { attachGame } from '../server/socket.js';

export async function testHost() {
  const vite = await createServer({
    configFile: false, envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false },
    define: { 'import.meta.env.VITE_GAME_SERVER': '""' },
  });
  const game = attachGame(vite.httpServer);
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}/index.html`;
  return { game, base, close() { game.close(); return vite.close(); } };
}

export async function testPlayer(game, page) {
  const [code, id] = await page.evaluate(() => [G.net.code, G.net.me.id]);
  const players = game.rooms.get(code).players;
  return { players, player: players.get(id) };
}

export async function placePlayer(game, page, x, z, yaw = 0, height = null) {
  const { players, player } = await testPlayer(game, page);
  const m = { type: 'move', ...player.place([x, z, yaw, 0], performance.now()) };
  if (height !== null) {
    player.body.position.y = m.y = height;
    player.updatePose();
  }
  for (const q of players.values()) q.send(m);
  await page.waitForFunction(life => G.net.me.life === life, m.life);
}
