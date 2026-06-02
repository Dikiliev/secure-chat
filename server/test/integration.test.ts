/**
 * Интеграционный тест (раздел 9 ТЗ):
 *   регистрация двух пользователей → создание чата → отправка сообщения →
 *   получатель дешифрует; проверка, что в БД ciphertext не содержит открытый текст.
 *
 * Требует запущенный PostgreSQL (docker-compose up). Использует DATABASE_URL.
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, type Socket } from 'socket.io-client';
import {
  ready,
  generateIdentity,
  encryptMessage,
  decryptMessage,
  toBase64,
  fromBase64,
  fromString,
  toString,
  type Identity,
} from '@securechat/crypto';
import { createApp } from '../src/app';
import { setupSockets } from '../src/sockets';
import { pool, closePool } from '../src/db';

let server: http.Server;
let io: SocketIOServer;
let baseUrl: string;

async function applyMigrations(): Promise<void> {
  const sql = readFileSync(join(__dirname, '..', 'migrations', '001_init.sql'), 'utf8');
  await pool.query(sql);
}

async function resetDb(): Promise<void> {
  await pool.query(
    `TRUNCATE messages, chat_members, chats, sessions, users RESTART IDENTITY CASCADE`,
  );
}

async function api(path: string, body: unknown, token?: string): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function registerUser(
  username: string,
  password: string,
): Promise<Identity> {
  const id = generateIdentity();
  const res = await api('/api/register', {
    username,
    password,
    ed25519Pub: toBase64(id.ed25519.publicKey),
    x25519Pub: toBase64(id.x25519.publicKey),
  });
  expect(res.status).toBe(201);
  return id;
}

async function loginUser(username: string, password: string): Promise<string> {
  const res = await api('/api/login', { username, password });
  expect(res.status).toBe(200);
  const data = (await res.json()) as { token: string };
  return data.token;
}

function connectSocket(token: string): Socket {
  return ioClient(baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true });
}

beforeAll(async () => {
  await ready();
  await applyMigrations();
  await resetDb();

  const app = createApp();
  server = http.createServer(app);
  io = new SocketIOServer(server, { cors: { origin: '*' } });
  setupSockets(io);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  baseUrl = `http://localhost:${port}`;
});

afterAll(async () => {
  // Сначала закрываем Socket.IO (отключает клиентов и ждёт), затем HTTP-сервер,
  // даём обработчикам disconnect доработать и только потом закрываем пул БД.
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve) => setTimeout(resolve, 300));
  await closePool();
});

describe('Сквозной обмен сообщением E2EE', () => {
  it('A регистрируется, создаёт чат, шлёт сообщение, B дешифрует; ciphertext в БД не содержит открытый текст', async () => {
    const plaintext = 'Привет, это секрет №' + Date.now();

    const alice = await registerUser('alice_test', 'password123');
    const bob = await registerUser('bob_test', 'password123');

    const aliceToken = await loginUser('alice_test', 'password123');
    await loginUser('bob_test', 'password123');
    const bobToken = await loginUser('bob_test', 'password123');

    // A создаёт чат с B (идемпотентно).
    const chatRes = await api('/api/chats', { peerUsername: 'bob_test' }, aliceToken);
    expect(chatRes.status).toBe(200);
    const { chatId } = (await chatRes.json()) as { chatId: string };
    expect(chatId).toBeTruthy();

    const aliceSock = connectSocket(aliceToken);
    const bobSock = connectSocket(bobToken);

    await Promise.all([
      new Promise<void>((r) => aliceSock.on('connect', () => r())),
      new Promise<void>((r) => bobSock.on('connect', () => r())),
    ]);

    // B ждёт входящее сообщение и дешифрует его.
    const received = new Promise<string>((resolve) => {
      bobSock.on('message:new', (msg: Record<string, string>) => {
        const decrypted = decryptMessage(
          {
            ephemeralPub: fromBase64(msg.ephemeralPub),
            nonce: fromBase64(msg.nonce),
            ciphertext: fromBase64(msg.ciphertext),
            signature: fromBase64(msg.signature),
          },
          bob.x25519.privateKey,
          alice.ed25519.publicKey,
        );
        resolve(toString(decrypted));
      });
    });

    // A шифрует для B и отправляет.
    const enc = encryptMessage(fromString(plaintext), bob.x25519.publicKey, alice.ed25519.privateKey);
    aliceSock.emit('message:send', {
      chatId,
      ephemeralPub: toBase64(enc.ephemeralPub),
      nonce: toBase64(enc.nonce),
      ciphertext: toBase64(enc.ciphertext),
      signature: toBase64(enc.signature),
    });

    const decryptedText = await received;
    expect(decryptedText).toBe(plaintext);

    // Проверяем БД: ciphertext не содержит открытого текста.
    const { rows } = await pool.query<{ ciphertext: Buffer }>(
      `SELECT ciphertext FROM messages WHERE chat_id = $1`,
      [chatId],
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.ciphertext.toString('utf8').includes(plaintext)).toBe(false);
      expect(row.ciphertext.toString('latin1').includes(plaintext)).toBe(false);
    }

    aliceSock.close();
    bobSock.close();
  });
});
