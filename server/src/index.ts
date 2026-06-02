import http from 'node:http';
import https from 'node:https';
import { readFileSync, existsSync } from 'node:fs';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { createApp } from './app';
import { setupSockets } from './sockets';
import { sodiumReady } from './sodium';
import { deleteExpiredSessions } from './repositories/sessions';

async function main(): Promise<void> {
  // Инициализируем libsodium до приёма запросов (Argon2id, токены).
  await sodiumReady();

  const app = createApp();

  // TLS 1.3 self-signed для локального прогона, если заданы пути к сертификату.
  let server: http.Server | https.Server;
  let scheme = 'http';
  if (config.tlsCertPath && config.tlsKeyPath && existsSync(config.tlsCertPath)) {
    server = https.createServer(
      {
        cert: readFileSync(config.tlsCertPath),
        key: readFileSync(config.tlsKeyPath),
        minVersion: 'TLSv1.3',
      },
      app,
    );
    scheme = 'https';
  } else {
    server = http.createServer(app);
  }

  const io = new SocketIOServer(server, {
    cors: { origin: config.clientOrigin, methods: ['GET', 'POST'] },
  });
  setupSockets(io);

  server.listen(config.port, () => {
    console.log(`SecureChat сервер запущен: ${scheme}://localhost:${config.port}`);
    if (scheme === 'http') {
      console.log('TLS не настроен — для продакшна задайте TLS_CERT_PATH/TLS_KEY_PATH (см. README).');
    }
  });

  // Раз в час удаляем просроченные сессии из БД.
  setInterval(() => {
    deleteExpiredSessions().catch((err) =>
      console.error('deleteExpiredSessions error:', err),
    );
  }, 60 * 60 * 1000);
}

main().catch((err) => {
  console.error('Не удалось запустить сервер:', err);
  process.exit(1);
});
