import _sodium from 'libsodium-wrappers-sumo';

let sodium: typeof _sodium;
let readyPromise: Promise<void> | null = null;

/** Дождаться инициализации libsodium (для Argon2id и генерации токенов). */
export async function sodiumReady(): Promise<typeof _sodium> {
  if (!readyPromise) {
    readyPromise = _sodium.ready.then(() => {
      sodium = _sodium;
    });
  }
  await readyPromise;
  return sodium;
}

/** Хеш пароля Argon2id для хранения (crypto_pwhash_str). */
export async function hashPassword(password: string): Promise<string> {
  const s = await sodiumReady();
  return s.crypto_pwhash_str(
    password,
    s.crypto_pwhash_OPSLIMIT_INTERACTIVE,
    s.crypto_pwhash_MEMLIMIT_INTERACTIVE,
  );
}

/** Проверка пароля против сохранённого Argon2id-хеша. */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const s = await sodiumReady();
  return s.crypto_pwhash_str_verify(hash, password);
}

/** Случайный токен сессии: 32 байта в hex (раздел 8 ТЗ). */
export async function generateToken(): Promise<string> {
  const s = await sodiumReady();
  return s.to_hex(s.randombytes_buf(32));
}
