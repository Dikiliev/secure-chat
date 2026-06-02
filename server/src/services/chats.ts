import * as chatsRepo from '../repositories/chats';
import * as messagesRepo from '../repositories/messages';
import * as usersRepo from '../repositories/users';
import { AppError } from './auth';

/**
 * Идемпотентно создаёт (или находит) личный чат текущего пользователя с peerUsername.
 * Авторизация по членству проверяется здесь, независимо от клиента.
 */
export async function getOrCreateChat(
  userId: string,
  peerUsername: string,
): Promise<{ chatId: string }> {
  const peer = await usersRepo.findByUsername((peerUsername ?? '').trim());
  if (!peer) {
    throw new AppError(404, 'Собеседник не найден');
  }
  if (peer.id === userId) {
    throw new AppError(400, 'Нельзя создать чат с самим собой');
  }

  const existing = await chatsRepo.findDirectChat(userId, peer.id);
  if (existing) {
    return { chatId: existing };
  }
  const chatId = await chatsRepo.createChat(userId, peer.id);
  return { chatId };
}

export async function listChats(userId: string): Promise<chatsRepo.ChatListItem[]> {
  return chatsRepo.listForUser(userId);
}

/** Гарантирует, что пользователь — участник чата, иначе 403 (защита от EoP). */
export async function assertMembership(chatId: string, userId: string): Promise<void> {
  if (!(await chatsRepo.isMember(chatId, userId))) {
    throw new AppError(403, 'Нет доступа к этому чату');
  }
}

export interface WireMessage {
  id: string;
  chatId: string;
  senderId: string;
  ephemeralPub: string;
  nonce: string;
  ciphertext: string;
  signature: string;
  delivered: boolean;
  read: boolean;
  createdAt: string;
}

function toWire(r: messagesRepo.MessageRow): WireMessage {
  return {
    id: r.id,
    chatId: r.chat_id,
    senderId: r.sender_id,
    ephemeralPub: r.ephemeral_pub.toString('base64'),
    nonce: r.nonce.toString('base64'),
    ciphertext: r.ciphertext.toString('base64'),
    signature: r.signature.toString('base64'),
    delivered: r.delivered,
    read: r.read,
    createdAt: r.created_at,
  };
}

export async function getMessages(
  chatId: string,
  userId: string,
  afterId: string,
): Promise<WireMessage[]> {
  await assertMembership(chatId, userId);
  const rows = await messagesRepo.listAfter(chatId, afterId || '0');
  return rows.map(toWire);
}
