/**
 * Единственная точка взаимодействия клиента с криптографией.
 * Весь UI и сервисы работают ТОЛЬКО через этот мост, а он — через
 * изолированный пакет @securechat/crypto. UI не касается ключей напрямую.
 */
import {
  ready,
  generateIdentity,
  deriveStorageKey,
  generateSalt,
  sealKey,
  openKey,
  encryptMessage,
  decryptMessage,
  fingerprint,
  toBase64,
  fromBase64,
  fromString,
  toString,
  type Identity,
  type SealedKey,
} from '@securechat/crypto';

let initialized = false;

/** Инициализация libsodium. Вызывать один раз при старте приложения. */
export async function initCrypto(): Promise<void> {
  if (initialized) return;
  await ready();
  initialized = true;
}

/** Приватные ключи пользователя в памяти (после входа). Не сохраняются открыто. */
export interface SessionKeys {
  ed25519Priv: Uint8Array;
  ed25519Pub: Uint8Array;
  x25519Priv: Uint8Array;
  x25519Pub: Uint8Array;
}

export interface SealedIdentity {
  salt: string; // base64
  ed25519: { nonce: string; ciphertext: string };
  x25519: { nonce: string; ciphertext: string };
  ed25519Pub: string; // base64 (публичные — для отправки на сервер)
  x25519Pub: string; // base64
}

const b64Sealed = (s: SealedKey): { nonce: string; ciphertext: string } => ({
  nonce: toBase64(s.nonce),
  ciphertext: toBase64(s.ciphertext),
});

/**
 * Сгенерировать идентичность и зашифровать приватные ключи паролем (Argon2id).
 * Возвращает данные для записи в IndexedDB и публичные ключи для сервера.
 */
export function createSealedIdentity(password: string): {
  sealed: SealedIdentity;
  keys: SessionKeys;
} {
  const id: Identity = generateIdentity();
  const salt = generateSalt();
  const storageKey = deriveStorageKey(fromString(password), salt);

  const sealedEd = sealKey(id.ed25519.privateKey, storageKey);
  const sealedX = sealKey(id.x25519.privateKey, storageKey);

  return {
    sealed: {
      salt: toBase64(salt),
      ed25519: b64Sealed(sealedEd),
      x25519: b64Sealed(sealedX),
      ed25519Pub: toBase64(id.ed25519.publicKey),
      x25519Pub: toBase64(id.x25519.publicKey),
    },
    keys: {
      ed25519Priv: id.ed25519.privateKey,
      ed25519Pub: id.ed25519.publicKey,
      x25519Priv: id.x25519.privateKey,
      x25519Pub: id.x25519.publicKey,
    },
  };
}

/**
 * Расшифровать приватные ключи из IndexedDB паролем.
 * При неверном пароле openKey бросит исключение — индикатор «Неверный пароль».
 */
export function unsealIdentity(sealed: SealedIdentity, password: string): SessionKeys {
  const salt = fromBase64(sealed.salt);
  const storageKey = deriveStorageKey(fromString(password), salt);

  const ed25519Priv = openKey(
    { nonce: fromBase64(sealed.ed25519.nonce), ciphertext: fromBase64(sealed.ed25519.ciphertext) },
    storageKey,
  );
  const x25519Priv = openKey(
    { nonce: fromBase64(sealed.x25519.nonce), ciphertext: fromBase64(sealed.x25519.ciphertext) },
    storageKey,
  );

  return {
    ed25519Priv,
    ed25519Pub: fromBase64(sealed.ed25519Pub),
    x25519Priv,
    x25519Pub: fromBase64(sealed.x25519Pub),
  };
}

/** Зашифрованное сообщение в виде base64-полей для передачи на сервер. */
export interface WireEncrypted {
  ephemeralPub: string;
  nonce: string;
  ciphertext: string;
  signature: string;
}

/** Зашифровать текст для получателя B. */
export function encryptText(
  plaintext: string,
  recipientX25519PubB64: string,
  senderEd25519Priv: Uint8Array,
): WireEncrypted {
  const enc = encryptMessage(
    fromString(plaintext),
    fromBase64(recipientX25519PubB64),
    senderEd25519Priv,
  );
  return {
    ephemeralPub: toBase64(enc.ephemeralPub),
    nonce: toBase64(enc.nonce),
    ciphertext: toBase64(enc.ciphertext),
    signature: toBase64(enc.signature),
  };
}

/** Расшифровать сообщение от отправителя A. Бросает при неверной подписи/MAC. */
export function decryptText(
  wire: WireEncrypted,
  recipientX25519Priv: Uint8Array,
  senderEd25519PubB64: string,
): string {
  const plaintext = decryptMessage(
    {
      ephemeralPub: fromBase64(wire.ephemeralPub),
      nonce: fromBase64(wire.nonce),
      ciphertext: fromBase64(wire.ciphertext),
      signature: fromBase64(wire.signature),
    },
    recipientX25519Priv,
    fromBase64(senderEd25519PubB64),
  );
  return toString(plaintext);
}

/** Текстовый отпечаток пары ключей (одинаков у обеих сторон). */
export function computeFingerprint(
  mine: { ed: Uint8Array; x: Uint8Array },
  peerEdB64: string,
  peerXB64: string,
): string {
  return fingerprint(mine, { ed: fromBase64(peerEdB64), x: fromBase64(peerXB64) });
}
