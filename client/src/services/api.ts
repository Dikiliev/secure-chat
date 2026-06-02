import { API_URL } from '../config';

let authToken: string | null = null;

export function setToken(token: string | null): void {
  authToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Ошибка ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* тело без JSON */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface PublicKeys {
  ed25519Pub: string;
  x25519Pub: string;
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

export interface ChatListItem {
  chatId: string;
  peerUsername: string;
  lastMessage: WireMessage | null;
}

export const api = {
  register(body: {
    username: string;
    password: string;
    ed25519Pub: string;
    x25519Pub: string;
  }): Promise<{ ok: boolean }> {
    return request('/register', { method: 'POST', body: JSON.stringify(body) });
  },

  login(username: string, password: string): Promise<{ token: string }> {
    return request('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  getUserKeys(username: string): Promise<PublicKeys> {
    return request(`/users/${encodeURIComponent(username)}/keys`);
  },

  createChat(peerUsername: string): Promise<{ chatId: string }> {
    return request('/chats', { method: 'POST', body: JSON.stringify({ peerUsername }) });
  },

  listChats(): Promise<ChatListItem[]> {
    return request('/chats');
  },

  getMessages(chatId: string, after = '0'): Promise<WireMessage[]> {
    return request(`/chats/${chatId}/messages?after=${encodeURIComponent(after)}`);
  },
};
