import { query } from '../db';

export interface MessageRow {
  id: string;
  chat_id: string;
  sender_id: string;
  ephemeral_pub: Buffer;
  nonce: Buffer;
  ciphertext: Buffer;
  signature: Buffer;
  delivered: boolean;
  read: boolean;
  created_at: string;
}

export interface NewMessage {
  chatId: string;
  senderId: string;
  ephemeralPub: Buffer;
  nonce: Buffer;
  ciphertext: Buffer;
  signature: Buffer;
  delivered: boolean;
}

export async function insertMessage(
  m: NewMessage,
): Promise<{ id: string; created_at: string }> {
  const { rows } = await query<{ id: string; created_at: string }>(
    `INSERT INTO messages
        (chat_id, sender_id, ephemeral_pub, nonce, ciphertext, signature, delivered)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, created_at`,
    [m.chatId, m.senderId, m.ephemeralPub, m.nonce, m.ciphertext, m.signature, m.delivered],
  );
  return rows[0];
}

/** Сообщения чата с id > after (для догрузки после переподключения). */
export async function listAfter(chatId: string, afterId: string): Promise<MessageRow[]> {
  const { rows } = await query<MessageRow>(
    `SELECT * FROM messages
      WHERE chat_id = $1 AND id > $2
      ORDER BY created_at ASC, id ASC`,
    [chatId, afterId],
  );
  return rows;
}

export async function markDelivered(messageId: string): Promise<void> {
  await query(`UPDATE messages SET delivered = true WHERE id = $1`, [messageId]);
}

/** Отмечает сообщение прочитанным. Возвращает sender_id и chat_id для маршрутизации ack. */
export async function markRead(
  messageId: string,
  readerId: string,
): Promise<{ sender_id: string; chat_id: string } | null> {
  // Прочитать может только участник чата, не являющийся отправителем.
  const { rows } = await query<{ sender_id: string; chat_id: string }>(
    `UPDATE messages SET read = true
      WHERE id = $1
        AND sender_id <> $2
        AND chat_id IN (SELECT chat_id FROM chat_members WHERE user_id = $2)
      RETURNING sender_id, chat_id`,
    [messageId, readerId],
  );
  return rows[0] ?? null;
}

/** Отметить доставленными все недоставленные сообщения чата, адресованные пользователю. */
export async function markChatDeliveredFor(
  chatId: string,
  recipientId: string,
): Promise<void> {
  await query(
    `UPDATE messages SET delivered = true
      WHERE chat_id = $1 AND sender_id <> $2 AND delivered = false`,
    [chatId, recipientId],
  );
}
