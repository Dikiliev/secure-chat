import type { Server, Socket } from 'socket.io';
import { findValidSession } from './repositories/sessions';
import * as chatsRepo from './repositories/chats';
import * as messagesRepo from './repositories/messages';
import * as usersRepo from './repositories/users';

interface SendPayload {
  chatId: string;
  ephemeralPub: string; // base64
  nonce: string; // base64
  ciphertext: string; // base64
  signature: string; // base64
}

interface AckOk {
  ok: true;
  message: {
    id: string;
    chatId: string;
    senderId: string;
    delivered: boolean;
    createdAt: string;
  };
}
interface AckErr {
  ok: false;
  error: string;
}
type Ack = (res: AckOk | AckErr) => void;

const room = (userId: string): string => `user:${userId}`;

function decodeField(b64: unknown, len: number | null): Buffer | null {
  if (typeof b64 !== 'string') return null;
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) return null;
  if (len !== null && buf.length !== len) return null;
  return buf;
}

/** Узнать, есть ли у пользователя хотя бы один активный сокет. */
async function isOnline(io: Server, userId: string): Promise<boolean> {
  const sockets = await io.in(room(userId)).fetchSockets();
  return sockets.length > 0;
}

/** Разослать событие присутствия всем собеседникам пользователя. */
async function broadcastPresence(
  io: Server,
  userId: string,
  username: string,
  online: boolean,
): Promise<void> {
  const chats = await chatsRepo.listForUser(userId);
  const event = online ? 'presence:online' : 'presence:offline';
  for (const chat of chats) {
    const peerId = await chatsRepo.getPeerId(chat.chatId, userId);
    if (peerId) {
      io.to(room(peerId)).emit(event, { username });
    }
  }
}

export function setupSockets(io: Server): void {
  // Аутентификация рукопожатия: без валидного токена — отклонять.
  io.use(async (socket, next) => {
    // Основной путь по ТЗ — handshake.auth.token; заголовок Authorization
    // поддерживается как запасной вариант (используется в нагрузочном тесте).
    const headerToken = (socket.handshake.headers.authorization ?? '').match(
      /^Bearer\s+(.+)$/i,
    )?.[1];
    const token = (socket.handshake.auth?.token as string | undefined) ?? headerToken;
    if (!token) {
      next(new Error('Требуется токен'));
      return;
    }
    const userId = await findValidSession(token);
    if (!userId) {
      next(new Error('Недействительный токен'));
      return;
    }
    socket.data.userId = userId;
    next();
  });

  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId as string;

    // Получаем имя пользователя по id для событий присутствия.
    const me = await getUsername(userId);
    socket.data.username = me;

    socket.join(room(userId));
    await usersRepo.updateLastSeen(userId);
    await broadcastPresence(io, userId, me, true);

    // Отправить текущему сокету актуальные статусы всех его контактов.
    const myChats = await chatsRepo.listForUser(userId);
    for (const chat of myChats) {
      const peerId = await chatsRepo.getPeerId(chat.chatId, userId);
      if (peerId) {
        const peerUsername = await getUsername(peerId);
        const peerOnline = await isOnline(io, peerId);
        socket.emit(peerOnline ? 'presence:online' : 'presence:offline', { username: peerUsername });
      }
    }

    // Отметить доставленными недоставленные сообщения, адресованные пользователю.
    await markIncomingDelivered(userId);

    // --- Отправка сообщения ---------------------------------------------
    socket.on('message:send', async (payload: SendPayload, ack?: Ack) => {
      try {
        const ephemeralPub = decodeField(payload?.ephemeralPub, 32);
        const nonce = decodeField(payload?.nonce, 24);
        const signature = decodeField(payload?.signature, 64);
        const ciphertext = decodeField(payload?.ciphertext, null);
        const chatId = String(payload?.chatId ?? '');

        if (!ephemeralPub || !nonce || !signature || !ciphertext || !chatId) {
          ack?.({ ok: false, error: 'Некорректный формат сообщения' });
          return;
        }

        // Проверка членства отправителя в чате (защита от Elevation of Privilege).
        if (!(await chatsRepo.isMember(chatId, userId))) {
          ack?.({ ok: false, error: 'Нет доступа к этому чату' });
          return;
        }

        const peerId = await chatsRepo.getPeerId(chatId, userId);
        if (!peerId) {
          ack?.({ ok: false, error: 'Собеседник не найден' });
          return;
        }

        const peerOnline = await isOnline(io, peerId);
        const saved = await messagesRepo.insertMessage({
          chatId,
          senderId: userId,
          ephemeralPub,
          nonce,
          ciphertext,
          signature,
          delivered: peerOnline,
        });

        const wire = {
          id: saved.id,
          chatId,
          senderId: userId,
          ephemeralPub: payload.ephemeralPub,
          nonce: payload.nonce,
          ciphertext: payload.ciphertext,
          signature: payload.signature,
          delivered: peerOnline,
          read: false,
          createdAt: saved.created_at,
        };

        // Маршрутизация получателю.
        io.to(room(peerId)).emit('message:new', wire);

        // Подтверждение отправителю с серверным id (для сопоставления read-ack).
        ack?.({
          ok: true,
          message: {
            id: saved.id,
            chatId,
            senderId: userId,
            delivered: peerOnline,
            createdAt: saved.created_at,
          },
        });
      } catch (err) {
        console.error('message:send error:', err);
        ack?.({ ok: false, error: 'Внутренняя ошибка' });
      }
    });

    // --- Прочтение сообщения --------------------------------------------
    socket.on('message:read', async (payload: { messageId: string }) => {
      try {
        const result = await messagesRepo.markRead(String(payload?.messageId ?? ''), userId);
        if (result) {
          io.to(room(result.sender_id)).emit('message:read_ack', {
            messageId: String(payload.messageId),
          });
        }
      } catch (err) {
        console.error('message:read error:', err);
      }
    });

    socket.on('disconnect', async () => {
      await usersRepo.updateLastSeen(userId);
      // Сообщаем offline только если не осталось других сокетов пользователя.
      if (!(await isOnline(io, userId))) {
        await broadcastPresence(io, userId, me, false);
      }
    });
  });
}

// --- вспомогательные функции -----------------------------------------------

async function getUsername(userId: string): Promise<string> {
  const { rows } = await import('./db').then((db) =>
    db.query<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [userId]),
  );
  return rows[0]?.username ?? 'unknown';
}

async function markIncomingDelivered(userId: string): Promise<void> {
  const chats = await chatsRepo.listForUser(userId);
  for (const chat of chats) {
    await messagesRepo.markChatDeliveredFor(chat.chatId, userId);
  }
}
