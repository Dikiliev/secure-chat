/**
 * @securechat/crypto — изолированное криптографическое ядро E2EE.
 *
 * Модуль НЕ зависит от сети и UI: только libsodium-wrappers. Это обеспечивает
 * заявленную в ВКР изоляцию и архитектурную возможность замены примитивов
 * (например, на ГОСТ) без правок остального кода.
 *
 * Перед любым вызовом необходимо дождаться готовности libsodium: `await ready()`.
 */
import _sodium from 'libsodium-wrappers-sumo';

// libsodium-wrappers инициализируется асинхронно. Держим единственный
// инициализированный экземпляр и предоставляем функцию ожидания готовности.
let sodium: typeof _sodium;
let readyPromise: Promise<void> | null = null;

/**
 * Дождаться инициализации libsodium. Идемпотентна — можно звать многократно.
 * Должна быть вызвана (и завершена) до использования остальных функций.
 */
export async function ready(): Promise<void> {
  if (!readyPromise) {
    readyPromise = _sodium.ready.then(() => {
      sodium = _sodium;
    });
  }
  return readyPromise;
}

// ---------------------------------------------------------------------------
// Типы
// ---------------------------------------------------------------------------

export interface KeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export interface Identity {
  /** Идентификационная пара Ed25519 — для подписи/верификации. */
  ed25519: KeyPair;
  /** Пара X25519 — для согласования сеансовых ключей. */
  x25519: KeyPair;
}

/** Зашифрованный приватный ключ для хранения в IndexedDB. */
export interface SealedKey {
  nonce: Uint8Array;
  ciphertext: Uint8Array;
}

/** Полезная нагрузка одного зашифрованного сообщения, передаваемая через сервер. */
export interface EncryptedMessage {
  ephemeralPub: Uint8Array;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  signature: Uint8Array;
}

/** Публичные ключи участника для расчёта отпечатка. */
export interface PublicKeys {
  ed: Uint8Array;
  x: Uint8Array;
}

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function assertReady(): void {
  if (!sodium) {
    throw new Error('Криптомодуль не инициализирован: вызовите await ready() перед использованием');
  }
}

/** Конкатенация произвольного числа байтовых массивов. */
function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Лексикографическое (побайтовое) сравнение — детерминированный порядок. */
function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

// ---------------------------------------------------------------------------
// 4.1 Генерация ключей
// ---------------------------------------------------------------------------

/**
 * Сгенерировать идентификационную пару Ed25519 и пару X25519.
 * Приватные ключи остаются у вызывающей стороны и не должны покидать браузер.
 */
export function generateIdentity(): Identity {
  assertReady();
  const ed = sodium.crypto_sign_keypair();
  const x = sodium.crypto_box_keypair();
  return {
    ed25519: { publicKey: ed.publicKey, privateKey: ed.privateKey },
    x25519: { publicKey: x.publicKey, privateKey: x.privateKey },
  };
}

// ---------------------------------------------------------------------------
// 4.2 Защита приватных ключей (Argon2id + secretbox)
// ---------------------------------------------------------------------------

/** Длина соли для деривации ключа хранилища (16 байт). */
export const STORAGE_SALT_BYTES = 16;

/**
 * Вывести симметричный ключ хранилища из пароля по Argon2id.
 * Параметры зафиксированы ТЗ: opslimit=3, memlimit=64 MiB, ALG_ARGON2ID13.
 */
export function deriveStorageKey(password: Uint8Array, salt: Uint8Array): Uint8Array {
  assertReady();
  if (salt.length !== sodium.crypto_pwhash_SALTBYTES) {
    throw new Error(`Соль должна быть длиной ${sodium.crypto_pwhash_SALTBYTES} байт`);
  }
  return sodium.crypto_pwhash(
    32,
    password,
    salt,
    3,
    64 * 1024 * 1024,
    sodium.crypto_pwhash_ALG_ARGON2ID13,
  );
}

/** Сгенерировать случайную соль для деривации ключа хранилища. */
export function generateSalt(): Uint8Array {
  assertReady();
  return sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
}

/** Зашифровать приватный ключ ключом хранилища для записи в IndexedDB. */
export function sealKey(privKey: Uint8Array, storageKey: Uint8Array): SealedKey {
  assertReady();
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
  const ciphertext = sodium.crypto_secretbox_easy(privKey, nonce, storageKey);
  return { nonce, ciphertext };
}

/**
 * Расшифровать приватный ключ. При неверном ключе хранилища (неверный пароль)
 * libsodium бросит исключение — это и есть индикатор «Неверный пароль».
 */
export function openKey(sealed: SealedKey, storageKey: Uint8Array): Uint8Array {
  assertReady();
  return sodium.crypto_secretbox_open_easy(sealed.ciphertext, sealed.nonce, storageKey);
}

// ---------------------------------------------------------------------------
// 4.3 Отправка сообщения A → B
// ---------------------------------------------------------------------------

/**
 * Зашифровать сообщение для получателя B.
 * Эфемерная пара X25519 генерируется заново на КАЖДОЕ сообщение (прямая секретность).
 * Эфемерный приватный ключ обнуляется сразу после согласования.
 */
export function encryptMessage(
  plaintext: Uint8Array,
  recipientX25519Pub: Uint8Array,
  senderEd25519Priv: Uint8Array,
): EncryptedMessage {
  assertReady();

  const eph = sodium.crypto_box_keypair();
  const shared = sodium.crypto_scalarmult(eph.privateKey, recipientX25519Pub);
  const sessionKey = sodium.crypto_generichash(
    32,
    concat(shared, eph.publicKey, recipientX25519Pub),
  );
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
  const ciphertext = sodium.crypto_secretbox_easy(plaintext, nonce, sessionKey);
  const signature = sodium.crypto_sign_detached(
    concat(eph.publicKey, nonce, ciphertext),
    senderEd25519Priv,
  );

  const ephemeralPub = eph.publicKey;

  // Обнулить эфемерный приватный ключ и общий секрет — больше не нужны.
  sodium.memzero(eph.privateKey);
  sodium.memzero(shared);

  return { ephemeralPub, nonce, ciphertext, signature };
}

// ---------------------------------------------------------------------------
// 4.4 Приём сообщения у B
// ---------------------------------------------------------------------------

/**
 * Расшифровать сообщение от отправителя A.
 * Бросает исключение, если подпись неверна (подмена) или повреждён MAC.
 */
export function decryptMessage(
  msg: EncryptedMessage,
  recipientX25519Priv: Uint8Array,
  senderEd25519Pub: Uint8Array,
): Uint8Array {
  assertReady();

  const signatureValid = sodium.crypto_sign_verify_detached(
    msg.signature,
    concat(msg.ephemeralPub, msg.nonce, msg.ciphertext),
    senderEd25519Pub,
  );
  if (!signatureValid) {
    throw new Error('Неверная подпись: сообщение отклонено');
  }

  const shared = sodium.crypto_scalarmult(recipientX25519Priv, msg.ephemeralPub);
  // recipientX25519Pub восстанавливаем из приватного ключа, чтобы расчёт
  // sessionKey совпал с отправителем: concat(shared, ephemeralPub, B_x25519_pub).
  const recipientX25519Pub = sodium.crypto_scalarmult_base(recipientX25519Priv);
  const sessionKey = sodium.crypto_generichash(
    32,
    concat(shared, msg.ephemeralPub, recipientX25519Pub),
  );

  // Бросит исключение при повреждённом ciphertext/nonce (несовпадение MAC).
  const plaintext = sodium.crypto_secretbox_open_easy(msg.ciphertext, msg.nonce, sessionKey);

  sodium.memzero(shared);
  return plaintext;
}

// ---------------------------------------------------------------------------
// 4.5 Отпечаток для верификации контакта
// ---------------------------------------------------------------------------

/**
 * Текстовый отпечаток пары публичных ключей двух собеседников.
 * Одинаков у обеих сторон за счёт детерминированной сортировки.
 */
export function fingerprint(aKeys: PublicKeys, bKeys: PublicKeys): string {
  assertReady();
  const a = concat(aKeys.ed, aKeys.x);
  const b = concat(bKeys.ed, bKeys.x);
  const sorted = [a, b].sort(compareBytes);
  const hash = sodium.crypto_generichash(32, concat(sorted[0], sorted[1]));
  return (sodium.to_hex(hash).match(/.{4}/g) ?? []).join(' ');
}

// ---------------------------------------------------------------------------
// Утилиты кодирования (удобны для мостов client/server)
// ---------------------------------------------------------------------------

export function toBase64(bytes: Uint8Array): string {
  assertReady();
  return sodium.to_base64(bytes, sodium.base64_variants.ORIGINAL);
}

export function fromBase64(text: string): Uint8Array {
  assertReady();
  return sodium.from_base64(text, sodium.base64_variants.ORIGINAL);
}

export function toHex(bytes: Uint8Array): string {
  assertReady();
  return sodium.to_hex(bytes);
}

export function fromString(text: string): Uint8Array {
  assertReady();
  return sodium.from_string(text);
}

export function toString(bytes: Uint8Array): string {
  assertReady();
  return sodium.to_string(bytes);
}
