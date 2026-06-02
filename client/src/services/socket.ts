import { io, type Socket } from 'socket.io-client';
import { SERVER_URL } from '../config';
import type { WireMessage } from './api';
import type { WireEncrypted } from './crypto-bridge';

export interface SocketHandlers {
  onMessageNew: (msg: WireMessage) => void;
  onReadAck: (messageId: string) => void;
  onPresence: (username: string, online: boolean) => void;
  onConnectionChange: (connected: boolean) => void;
  onConnectError?: (err: Error) => void;
}

let socket: Socket | null = null;

export function connectSocket(token: string, handlers: SocketHandlers): Socket {
  disconnectSocket();

  socket = io(SERVER_URL, {
    auth: { token },
    transports: ['websocket'],
    reconnection: true, // авто-переподключение (раздел 7 ТЗ)
  });

  socket.on('connect', () => handlers.onConnectionChange(true));
  socket.on('disconnect', () => handlers.onConnectionChange(false));
  socket.on('connect_error', (err: Error) => {
    handlers.onConnectionChange(false);
    handlers.onConnectError?.(err);
  });

  socket.on('message:new', (msg: WireMessage) => handlers.onMessageNew(msg));
  socket.on('message:read_ack', (data: { messageId: string }) =>
    handlers.onReadAck(data.messageId),
  );
  socket.on('presence:online', (data: { username: string }) =>
    handlers.onPresence(data.username, true),
  );
  socket.on('presence:offline', (data: { username: string }) =>
    handlers.onPresence(data.username, false),
  );

  return socket;
}

export interface SendAck {
  ok: boolean;
  error?: string;
  message?: {
    id: string;
    chatId: string;
    senderId: string;
    delivered: boolean;
    createdAt: string;
  };
}

/** Отправить зашифрованное сообщение; resolve с подтверждением сервера (id, createdAt). */
export function sendMessage(chatId: string, enc: WireEncrypted): Promise<SendAck> {
  return new Promise((resolve, reject) => {
    if (!socket) {
      reject(new Error('Нет соединения'));
      return;
    }
    socket.timeout(10000).emit('message:send', { chatId, ...enc }, (err: unknown, ack: SendAck) => {
      if (err) reject(new Error('Таймаут отправки'));
      else resolve(ack);
    });
  });
}

export function sendRead(messageId: string): void {
  socket?.emit('message:read', { messageId });
}

export function disconnectSocket(): void {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

export function isConnected(): boolean {
  return socket?.connected ?? false;
}
