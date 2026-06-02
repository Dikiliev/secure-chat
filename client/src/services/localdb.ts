/**
 * Локальное хранилище IndexedDB (через idb).
 * Открытый текст и приватные ключи живут ТОЛЬКО здесь, локально в браузере.
 * На сервер уходит лишь зашифрованный объект.
 *
 * Хранилища (раздел 5 ТЗ):
 *   keys      — зашифрованные приватные ключи { name, salt, nonce, ciphertext }
 *   contacts  — { username, ed25519Pub, x25519Pub, verified }
 *   messages  — расшифрованные сообщения { chatId, direction, plaintext, createdAt }
 *   profile   — публичные ключи и имя текущего пользователя (служебное)
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SealedIdentity } from './crypto-bridge';

export type Direction = 'in' | 'out';
export type MessageStatus = 'sent' | 'delivered' | 'read';

export interface KeyRecord {
  name: 'ed25519' | 'x25519';
  salt: string;
  nonce: string;
  ciphertext: string;
}

export interface ProfileRecord {
  id: 'me';
  username: string;
  ed25519Pub: string;
  x25519Pub: string;
}

export interface ContactRecord {
  username: string;
  ed25519Pub: string;
  x25519Pub: string;
  verified: boolean;
}

export interface MessageRecord {
  localId?: number;
  serverId: string | null;
  chatId: string;
  direction: Direction;
  plaintext: string;
  createdAt: string;
  status: MessageStatus;
}

interface SecureChatDB extends DBSchema {
  keys: { key: string; value: KeyRecord };
  profile: { key: string; value: ProfileRecord };
  contacts: { key: string; value: ContactRecord };
  messages: {
    key: number;
    value: MessageRecord;
    indexes: { byChat: string; byServerId: string };
  };
}

let dbPromise: Promise<IDBPDatabase<SecureChatDB>> | null = null;

function getDb(): Promise<IDBPDatabase<SecureChatDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SecureChatDB>('securechat', 1, {
      upgrade(db) {
        db.createObjectStore('keys', { keyPath: 'name' });
        db.createObjectStore('profile', { keyPath: 'id' });
        db.createObjectStore('contacts', { keyPath: 'username' });
        const messages = db.createObjectStore('messages', {
          keyPath: 'localId',
          autoIncrement: true,
        });
        messages.createIndex('byChat', 'chatId');
        messages.createIndex('byServerId', 'serverId');
      },
    });
  }
  return dbPromise;
}

// --- Идентичность ----------------------------------------------------------

export async function saveIdentity(username: string, sealed: SealedIdentity): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['keys', 'profile'], 'readwrite');
  await tx.objectStore('keys').put({
    name: 'ed25519',
    salt: sealed.salt,
    nonce: sealed.ed25519.nonce,
    ciphertext: sealed.ed25519.ciphertext,
  });
  await tx.objectStore('keys').put({
    name: 'x25519',
    salt: sealed.salt,
    nonce: sealed.x25519.nonce,
    ciphertext: sealed.x25519.ciphertext,
  });
  await tx.objectStore('profile').put({
    id: 'me',
    username,
    ed25519Pub: sealed.ed25519Pub,
    x25519Pub: sealed.x25519Pub,
  });
  await tx.done;
}

export async function loadIdentity(): Promise<{
  username: string;
  sealed: SealedIdentity;
} | null> {
  const db = await getDb();
  const ed = await db.get('keys', 'ed25519');
  const x = await db.get('keys', 'x25519');
  const profile = await db.get('profile', 'me');
  if (!ed || !x || !profile) return null;

  return {
    username: profile.username,
    sealed: {
      salt: ed.salt,
      ed25519: { nonce: ed.nonce, ciphertext: ed.ciphertext },
      x25519: { nonce: x.nonce, ciphertext: x.ciphertext },
      ed25519Pub: profile.ed25519Pub,
      x25519Pub: profile.x25519Pub,
    },
  };
}

export async function hasIdentity(): Promise<boolean> {
  return (await loadIdentity()) !== null;
}

// --- Контакты --------------------------------------------------------------

export async function upsertContact(contact: ContactRecord): Promise<void> {
  const db = await getDb();
  const existing = await db.get('contacts', contact.username);
  // Не сбрасываем флаг verified при обновлении ключей.
  await db.put('contacts', {
    ...contact,
    verified: existing?.verified ?? contact.verified,
  });
}

export async function getContact(username: string): Promise<ContactRecord | undefined> {
  const db = await getDb();
  return db.get('contacts', username);
}

export async function setContactVerified(username: string, verified: boolean): Promise<void> {
  const db = await getDb();
  const c = await db.get('contacts', username);
  if (c) await db.put('contacts', { ...c, verified });
}

export async function listContacts(): Promise<ContactRecord[]> {
  const db = await getDb();
  return db.getAll('contacts');
}

// --- Сообщения -------------------------------------------------------------

export async function appendMessage(msg: MessageRecord): Promise<number> {
  const db = await getDb();
  // Дедупликация по серверному id (повторная доставка / догрузка через REST).
  if (msg.serverId) {
    const existing = await db.getFromIndex('messages', 'byServerId', msg.serverId);
    if (existing) return existing.localId!;
  }
  return (await db.add('messages', msg)) as number;
}

export async function getMessages(chatId: string): Promise<MessageRecord[]> {
  const db = await getDb();
  const rows = await db.getAllFromIndex('messages', 'byChat', chatId);
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function updateMessageStatus(
  serverId: string,
  status: MessageStatus,
): Promise<void> {
  const db = await getDb();
  const row = await db.getFromIndex('messages', 'byServerId', serverId);
  if (row) await db.put('messages', { ...row, status });
}

/** Привязать серверный id и статус к локально созданному (отправленному) сообщению. */
export async function attachServerInfo(
  localId: number,
  serverId: string,
  status: MessageStatus,
): Promise<void> {
  const db = await getDb();
  const row = await db.get('messages', localId);
  if (row) await db.put('messages', { ...row, serverId, status });
}

/** Наибольший серверный id среди сообщений чата — для параметра ?after=. */
export async function lastServerId(chatId: string): Promise<string> {
  const rows = await getMessages(chatId);
  let max = 0n;
  for (const r of rows) {
    if (r.serverId) {
      const v = BigInt(r.serverId);
      if (v > max) max = v;
    }
  }
  return max.toString();
}
