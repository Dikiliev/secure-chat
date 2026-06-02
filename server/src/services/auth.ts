import { config } from '../config';
import * as users from '../repositories/users';
import * as sessions from '../repositories/sessions';
import { hashPassword, verifyPassword, generateToken } from '../sodium';

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface RegisterInput {
  username: string;
  password: string;
  ed25519Pub: string; // base64
  x25519Pub: string; // base64
}

function decodeKey(b64: string, name: string, expectedLen: number): Buffer {
  let buf: Buffer;
  try {
    buf = Buffer.from(b64, 'base64');
  } catch {
    throw new AppError(400, `Некорректный ключ ${name}`);
  }
  if (buf.length !== expectedLen) {
    throw new AppError(400, `Ключ ${name} должен быть длиной ${expectedLen} байт`);
  }
  return buf;
}

export async function register(input: RegisterInput): Promise<void> {
  const username = (input.username ?? '').trim();
  if (username.length < 3 || username.length > 32) {
    throw new AppError(400, 'Имя пользователя должно быть 3–32 символа');
  }
  if (!input.password || input.password.length < 8) {
    throw new AppError(400, 'Пароль должен быть не короче 8 символов');
  }
  const edPub = decodeKey(input.ed25519Pub, 'ed25519Pub', 32);
  const xPub = decodeKey(input.x25519Pub, 'x25519Pub', 32);

  if (await users.findByUsername(username)) {
    throw new AppError(409, 'Имя пользователя уже занято');
  }

  const passwordHash = await hashPassword(input.password);
  await users.createUser(username, passwordHash, edPub, xPub);
}

export async function login(username: string, password: string): Promise<string> {
  const user = await users.findByUsername((username ?? '').trim());
  // Проверяем пароль даже при отсутствии пользователя — защита от тайминг-атак.
  const hash = user?.password_hash ?? '$argon2id$v=19$m=65536,t=2,p=1$invalidinvalid$invalidinvalidinvalidinvalidinvalid';
  const ok = await verifyPassword(hash, password ?? '');
  if (!user || !ok) {
    throw new AppError(401, 'Неверное имя пользователя или пароль');
  }

  const token = await generateToken();
  const expiresAt = new Date(Date.now() + config.tokenTtlMs);
  await sessions.createSession(token, user.id, expiresAt);
  return token;
}

export async function getUserKeys(
  username: string,
): Promise<{ ed25519Pub: string; x25519Pub: string }> {
  const keys = await users.getKeys((username ?? '').trim());
  if (!keys) {
    throw new AppError(404, 'Пользователь не найден');
  }
  return {
    ed25519Pub: keys.ed25519_pub.toString('base64'),
    x25519Pub: keys.x25519_pub.toString('base64'),
  };
}
