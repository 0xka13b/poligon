import { createGameServer } from './http.js';

const app = createGameServer();
const host = process.env.HOST || '127.0.0.1';
app.server.listen(Number(process.env.PORT || 8080), host, () => {
  console.log(`Poligon listening on ${host}:${app.server.address().port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close());
