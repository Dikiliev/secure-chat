import { query } from '../db';

/**
 * Находит личный чат (ровно из двух участников) между двумя пользователями.
 * Возвращает chatId или null.
 *
 * Старый вариант через HAVING COUNT(*) был сломан: self-join оставлял ровно
 * одну строку на чат, поэтому COUNT(*) всегда == 1, а условие 1 == total(2)
 * никогда не выполнялось → функция всегда возвращала null → каждый openChat
 * создавал новый дубль.
 */
export async function findDirectChat(userA: string, userB: string): Promise<string | null> {
  const { rows } = await query<{ chat_id: string }>(
    `SELECT a.chat_id
       FROM chat_members a
       JOIN chat_members b ON a.chat_id = b.chat_id AND b.user_id = $2
      WHERE a.user_id = $1
        AND (SELECT COUNT(*) FROM chat_members WHERE chat_id = a.chat_id) = 2
      ORDER BY a.chat_id
      LIMIT 1`,
    [userA, userB],
  );
  return rows[0]?.chat_id ?? null;
}

export async function createChat(memberA: string, memberB: string): Promise<string> {
  const { rows } = await query<{ id: string }>(
    `INSERT INTO chats DEFAULT VALUES RETURNING id`,
  );
  const chatId = rows[0].id;
  await query(
    `INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2), ($1, $3)`,
    [chatId, memberA, memberB],
  );
  return chatId;
}

export async function isMember(chatId: string, userId: string): Promise<boolean> {
  const { rowCount } = await query(
    `SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2`,
    [chatId, userId],
  );
  return rowCount > 0;
}

/** Возвращает id второго участника личного чата. */
export async function getPeerId(chatId: string, userId: string): Promise<string | null> {
  const { rows } = await query<{ user_id: string }>(
    `SELECT user_id FROM chat_members WHERE chat_id = $1 AND user_id <> $2 LIMIT 1`,
    [chatId, userId],
  );
  return rows[0]?.user_id ?? null;
}

export interface ChatListItem {
  chatId: string;
  peerUsername: string;
  lastMessage: {
    id: string;
    senderId: string;
    ephemeralPub: string;
    nonce: string;
    ciphertext: string;
    signature: string;
    delivered: boolean;
    read: boolean;
    createdAt: string;
  } | null;
}

/** Список чатов пользователя с именем собеседника и последним (зашифрованным) сообщением. */
export async function listForUser(userId: string): Promise<ChatListItem[]> {
  const { rows } = await query<{
    chat_id: string;
    peer_username: string;
    id: string | null;
    sender_id: string | null;
    ephemeral_pub: Buffer | null;
    nonce: Buffer | null;
    ciphertext: Buffer | null;
    signature: Buffer | null;
    delivered: boolean | null;
    read: boolean | null;
    created_at: string | null;
  }>(
    `SELECT c.id AS chat_id,
            peer.username AS peer_username,
            m.id, m.sender_id, m.ephemeral_pub, m.nonce, m.ciphertext,
            m.signature, m.delivered, m.read, m.created_at
       FROM chat_members me
       JOIN chats c ON c.id = me.chat_id
       JOIN chat_members other ON other.chat_id = c.id AND other.user_id <> me.user_id
       JOIN users peer ON peer.id = other.user_id
       LEFT JOIN LATERAL (
            SELECT * FROM messages msg
             WHERE msg.chat_id = c.id
             ORDER BY msg.created_at DESC, msg.id DESC
             LIMIT 1
       ) m ON true
      WHERE me.user_id = $1
      ORDER BY m.created_at DESC NULLS LAST`,
    [userId],
  );

  return rows.map((r) => ({
    chatId: r.chat_id,
    peerUsername: r.peer_username,
    lastMessage: r.id
      ? {
          id: r.id,
          senderId: r.sender_id as string,
          ephemeralPub: (r.ephemeral_pub as Buffer).toString('base64'),
          nonce: (r.nonce as Buffer).toString('base64'),
          ciphertext: (r.ciphertext as Buffer).toString('base64'),
          signature: (r.signature as Buffer).toString('base64'),
          delivered: r.delivered as boolean,
          read: r.read as boolean,
          createdAt: r.created_at as string,
        }
      : null,
  }));
}
