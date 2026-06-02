/**
 * Artillery-процессор: подготовка каждого виртуального пользователя.
 * Регистрирует уникального пользователя, логинится, создаёт чат с общим
 * партнёром `loadpeer` и заранее шифрует одно сообщение — затем сценарий
 * многократно отправляет его по WebSocket, имитируя 5 сообщений/с.
 */
const crypto = require('@securechat/crypto');

const TARGET = process.env.LOADTEST_TARGET || 'http://localhost:3000';
const PEER_USERNAME = 'loadpeer';
const PEER_PASSWORD = 'loadpeerpass';

let peerReady = null;
let peerKeysB64 = null;

async function apiPost(path, body, token) {
  const res = await fetch(`${TARGET}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return res;
}

/** Однократно регистрирует общего партнёра и возвращает его публичные ключи. */
async function ensurePeer() {
  if (peerReady) return peerReady;
  peerReady = (async () => {
    await crypto.ready();
    const peer = crypto.generateIdentity();
    const res = await apiPost('/api/register', {
      username: PEER_USERNAME,
      password: PEER_PASSWORD,
      ed25519Pub: crypto.toBase64(peer.ed25519.publicKey),
      x25519Pub: crypto.toBase64(peer.x25519.publicKey),
    });
    // 409 — партнёр уже создан другим VU: получаем его ключи через API.
    const login = await apiPost('/api/login', {
      username: PEER_USERNAME,
      password: PEER_PASSWORD,
    });
    const { token } = await login.json();
    const keysRes = await fetch(`${TARGET}/api/users/${PEER_USERNAME}/keys`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    peerKeysB64 = await keysRes.json();
    void res;
    return peerKeysB64;
  })();
  return peerReady;
}

async function setupUser(context, _events, done) {
  try {
    await crypto.ready();
    const peerKeys = await ensurePeer();
    const peerXPub = crypto.fromBase64(peerKeys.x25519Pub);

    const id = crypto.generateIdentity();
    const username = `load_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const password = 'loadtestpass';

    await apiPost('/api/register', {
      username,
      password,
      ed25519Pub: crypto.toBase64(id.ed25519.publicKey),
      x25519Pub: crypto.toBase64(id.x25519.publicKey),
    });
    const login = await apiPost('/api/login', { username, password });
    const { token } = await login.json();

    const chatRes = await apiPost('/api/chats', { peerUsername: PEER_USERNAME }, token);
    const { chatId } = await chatRes.json();

    // Шифруем одно сообщение для партнёра — будем слать его многократно.
    const enc = crypto.encryptMessage(
      crypto.fromString('нагрузочное сообщение'),
      peerXPub,
      id.ed25519.privateKey,
    );

    context.vars.token = token;
    context.vars.chatId = String(chatId);
    context.vars.ephemeralPub = crypto.toBase64(enc.ephemeralPub);
    context.vars.nonce = crypto.toBase64(enc.nonce);
    context.vars.ciphertext = crypto.toBase64(enc.ciphertext);
    context.vars.signature = crypto.toBase64(enc.signature);

    done();
  } catch (err) {
    done(err);
  }
}

module.exports = { setupUser };
