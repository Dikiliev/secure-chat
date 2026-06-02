/**
 * Модульные тесты криптоядра. Итого 135 кейсов, распределение из ТЗ (раздел 9):
 *   - Согласование ключа (симметрия A↔B):        30
 *   - Шифрование/дешифрование (round-trip):       40
 *   - Обнаружение фальсификации (порча 1 бита):   30
 *   - Верификация подписей Ed25519 (10 + 10):     20
 *   - Прямая секретность (forward secrecy):       15
 *                                          ИТОГО: 135
 */
import _sodium from 'libsodium-wrappers-sumo';
import {
  ready,
  generateIdentity,
  encryptMessage,
  decryptMessage,
  fingerprint,
  deriveStorageKey,
  generateSalt,
  sealKey,
  openKey,
  type EncryptedMessage,
} from './index';

let sodium: typeof _sodium;

beforeAll(async () => {
  await ready();
  await _sodium.ready;
  sodium = _sodium;
});

// --- утилиты для тестов ----------------------------------------------------

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

function randomMessage(): Uint8Array {
  const len = 1 + (sodium.randombytes_uniform(256) as number);
  return sodium.randombytes_buf(len);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Сеансовый ключ, восстановленный на стороне получателя (как в протоколе 4.4). */
function recipientSessionKey(ephemeralPub: Uint8Array, recipientX25519Priv: Uint8Array): Uint8Array {
  const shared = sodium.crypto_scalarmult(recipientX25519Priv, ephemeralPub);
  const recipientPub = sodium.crypto_scalarmult_base(recipientX25519Priv);
  return sodium.crypto_generichash(32, concat(shared, ephemeralPub, recipientPub));
}

// ===========================================================================
// Группа 1. Согласование ключа — симметрия A↔B (30 кейсов)
// ===========================================================================
describe('Согласование ключа (симметрия A↔B)', () => {
  test.each(range(30))('случай #%i: shared_A == shared_B и sessionKey_A == sessionKey_B', () => {
    // A играет роль эфемерной пары отправителя, B — пары получателя.
    const a = sodium.crypto_box_keypair();
    const b = sodium.crypto_box_keypair();

    const sharedA = sodium.crypto_scalarmult(a.privateKey, b.publicKey);
    const sharedB = sodium.crypto_scalarmult(b.privateKey, a.publicKey);
    expect(Buffer.from(sharedA)).toEqual(Buffer.from(sharedB));

    // sessionKey = H(shared || ephemeralPub(=A_pub) || recipientPub(=B_pub))
    const sessionKeyA = sodium.crypto_generichash(32, concat(sharedA, a.publicKey, b.publicKey));
    const sessionKeyB = sodium.crypto_generichash(32, concat(sharedB, a.publicKey, b.publicKey));
    expect(Buffer.from(sessionKeyA)).toEqual(Buffer.from(sessionKeyB));
  });
});

// ===========================================================================
// Группа 2. Шифрование/дешифрование — round-trip (40 кейсов)
// ===========================================================================
describe('Шифрование/дешифрование (round-trip)', () => {
  test.each(range(40))('случай #%i: decrypt(encrypt(m)) == m', () => {
    const alice = generateIdentity();
    const bob = generateIdentity();
    const message = randomMessage();

    const enc = encryptMessage(message, bob.x25519.publicKey, alice.ed25519.privateKey);
    const dec = decryptMessage(enc, bob.x25519.privateKey, alice.ed25519.publicKey);

    expect(Buffer.from(dec)).toEqual(Buffer.from(message));
  });
});

// ===========================================================================
// Группа 3. Обнаружение фальсификации — порча 1 бита (30 кейсов)
// ===========================================================================
describe('Обнаружение фальсификации', () => {
  test.each(range(30))('случай #%i: порча 1 бита → secretbox_open бросает исключение', (i) => {
    const alice = generateIdentity();
    const bob = generateIdentity();
    const message = randomMessage();

    const enc = encryptMessage(message, bob.x25519.publicKey, alice.ed25519.privateKey);

    // Чётные кейсы портят ciphertext, нечётные — nonce.
    const tampered: EncryptedMessage = {
      ephemeralPub: enc.ephemeralPub,
      nonce: Uint8Array.from(enc.nonce),
      ciphertext: Uint8Array.from(enc.ciphertext),
      signature: enc.signature,
    };
    if (i % 2 === 0) {
      const pos = sodium.randombytes_uniform(tampered.ciphertext.length) as number;
      tampered.ciphertext[pos] ^= 1 << (i % 8);
    } else {
      const pos = sodium.randombytes_uniform(tampered.nonce.length) as number;
      tampered.nonce[pos] ^= 1 << (i % 8);
    }

    // Переподписываем испорченные данные валидной подписью отправителя, чтобы
    // проверка подписи прошла и сработала именно проверка MAC в secretbox_open.
    tampered.signature = sodium.crypto_sign_detached(
      concat(tampered.ephemeralPub, tampered.nonce, tampered.ciphertext),
      alice.ed25519.privateKey,
    );

    expect(() =>
      decryptMessage(tampered, bob.x25519.privateKey, alice.ed25519.publicKey),
    ).toThrow();
  });
});

// ===========================================================================
// Группа 4. Верификация подписей Ed25519 — 10 валидных + 10 невалидных (20)
// ===========================================================================
describe('Верификация подписей Ed25519', () => {
  test.each(range(10))('валидная подпись #%i принимается', () => {
    const alice = generateIdentity();
    const bob = generateIdentity();
    const message = randomMessage();

    const enc = encryptMessage(message, bob.x25519.publicKey, alice.ed25519.privateKey);
    const dec = decryptMessage(enc, bob.x25519.privateKey, alice.ed25519.publicKey);

    expect(Buffer.from(dec)).toEqual(Buffer.from(message));
  });

  test.each(range(10))('невалидная подпись #%i (изменён 1 бит) отклоняется', (i) => {
    const alice = generateIdentity();
    const bob = generateIdentity();
    const message = randomMessage();

    const enc = encryptMessage(message, bob.x25519.publicKey, alice.ed25519.privateKey);

    const badSig = Uint8Array.from(enc.signature);
    const pos = sodium.randombytes_uniform(badSig.length) as number;
    badSig[pos] ^= 1 << (i % 8);

    const broken: EncryptedMessage = { ...enc, signature: badSig };
    expect(() =>
      decryptMessage(broken, bob.x25519.privateKey, alice.ed25519.publicKey),
    ).toThrow(/подпись/i);
  });
});

// ===========================================================================
// Группа 5. Прямая секретность — forward secrecy (15 кейсов)
// ===========================================================================
describe('Прямая секретность', () => {
  test.each(range(15))(
    'случай #%i: два сообщения → разные ephemeralPub → разные sessionKey',
    () => {
      const alice = generateIdentity();
      const bob = generateIdentity();

      const enc1 = encryptMessage(randomMessage(), bob.x25519.publicKey, alice.ed25519.privateKey);
      const enc2 = encryptMessage(randomMessage(), bob.x25519.publicKey, alice.ed25519.privateKey);

      // Эфемерные ключи должны отличаться.
      expect(Buffer.from(enc1.ephemeralPub)).not.toEqual(Buffer.from(enc2.ephemeralPub));

      // Восстановленные у получателя сеансовые ключи тоже должны отличаться.
      const sk1 = recipientSessionKey(enc1.ephemeralPub, bob.x25519.privateKey);
      const sk2 = recipientSessionKey(enc2.ephemeralPub, bob.x25519.privateKey);
      expect(Buffer.from(sk1)).not.toEqual(Buffer.from(sk2));
    },
  );
});

// ===========================================================================
// Дополнительно: защита приватных ключей и отпечаток (вне счётчика 135,
// но критичны для критериев приёмки 6 и 7).
// ===========================================================================
describe('Защита приватных ключей (Argon2id + secretbox)', () => {
  it('верный пароль расшифровывает приватный ключ', () => {
    const id = generateIdentity();
    const salt = generateSalt();
    const storageKey = deriveStorageKey(sodium.from_string('correct horse'), salt);
    const sealed = sealKey(id.ed25519.privateKey, storageKey);

    const opened = openKey(sealed, storageKey);
    expect(Buffer.from(opened)).toEqual(Buffer.from(id.ed25519.privateKey));
  });

  it('неверный пароль приводит к исключению (Неверный пароль)', () => {
    const id = generateIdentity();
    const salt = generateSalt();
    const good = deriveStorageKey(sodium.from_string('correct horse'), salt);
    const sealed = sealKey(id.x25519.privateKey, good);

    const bad = deriveStorageKey(sodium.from_string('wrong password'), salt);
    expect(() => openKey(sealed, bad)).toThrow();
  });
});

describe('Отпечаток ключей', () => {
  it('одинаков у обеих сторон независимо от порядка аргументов', () => {
    const a = generateIdentity();
    const b = generateIdentity();
    const ak = { ed: a.ed25519.publicKey, x: a.x25519.publicKey };
    const bk = { ed: b.ed25519.publicKey, x: b.x25519.publicKey };

    const fpAB = fingerprint(ak, bk);
    const fpBA = fingerprint(bk, ak);
    expect(fpAB).toEqual(fpBA);
    // Формат: группы по 4 hex-символа, разделённые пробелом.
    expect(fpAB).toMatch(/^([0-9a-f]{4} )*[0-9a-f]{4}$/);
  });
});
