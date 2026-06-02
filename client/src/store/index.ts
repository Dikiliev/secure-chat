/**
 * Центральное состояние клиента (Zustand). Оркестрирует крипто-мост, IndexedDB,
 * REST и Socket.IO. UI-компоненты читают состояние и вызывают действия отсюда.
 */
import { create } from 'zustand';
import { api, setToken, type ChatListItem, type WireMessage } from '../services/api';
import {
  initCrypto,
  createSealedIdentity,
  unsealIdentity,
  encryptText,
  decryptText,
  computeFingerprint,
  type SessionKeys,
} from '../services/crypto-bridge';
import * as db from '../services/localdb';
import {
  connectSocket,
  disconnectSocket,
  sendMessage as wsSend,
  sendRead as wsRead,
} from '../services/socket';

export type View = 'login' | 'register' | 'list' | 'dialog' | 'contact' | 'settings';
export type Theme = 'light' | 'dark';

interface Session {
  username: string;
  token: string;
  keys: SessionKeys;
}

interface ChatMeta {
  chatId: string;
  peerUsername: string;
}

interface State {
  ready: boolean;
  hasAccount: boolean;
  session: Session | null;
  connected: boolean;
  view: View;
  theme: Theme;
  error: string | null;
  busy: boolean;

  chats: ChatMeta[];
  activeChatId: string | null;
  messages: Record<string, db.MessageRecord[]>; // по chatId
  contacts: Record<string, db.ContactRecord>; // по username
  presence: Record<string, boolean>; // по username

  bootstrap: () => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  setView: (view: View) => void;
  setError: (error: string | null) => void;
  toggleTheme: () => void;

  openChat: (peerUsername: string, existingChatId?: string) => Promise<void>;
  loadChats: () => Promise<void>;
  sendText: (text: string) => Promise<void>;
  verifyContact: (username: string, verified: boolean) => Promise<void>;
  getFingerprint: (peerUsername: string) => string | null;
}

const THEME_KEY = 'securechat-theme';
const SESSION_TOKEN_KEY = 'sc-token';
const SESSION_USERNAME_KEY = 'sc-username';
// Ключи кешируются в sessionStorage: переживают F5, но не закрытие вкладки.
const SESSION_KEYS_KEY = 'sc-keys';

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'dark') root.classList.add('dark');
  else root.classList.remove('dark');
}

export const useStore = create<State>((set, get) => ({
  ready: false,
  hasAccount: false,
  session: null,
  connected: false,
  view: 'login',
  theme: 'light',
  error: null,
  busy: false,

  chats: [],
  activeChatId: null,
  messages: {},
  contacts: {},
  presence: {},

  async bootstrap() {
    await initCrypto();
    const theme = (localStorage.getItem(THEME_KEY) as Theme) ?? 'light';
    applyTheme(theme);
    const hasAccount = await db.hasIdentity();
    const contacts = await db.listContacts();
    const contactsMap = Object.fromEntries(contacts.map((c) => [c.username, c]));

    const savedToken    = localStorage.getItem(SESSION_TOKEN_KEY);
    const savedUsername = localStorage.getItem(SESSION_USERNAME_KEY);
    const savedKeysJson = sessionStorage.getItem(SESSION_KEYS_KEY);

    // sessionStorage хранит ключи через F5 (но не через закрытие вкладки).
    // Если есть и токен, и ключи — восстанавливаем сессию без показа логина.
    if (savedToken && savedUsername && savedKeysJson && hasAccount) {
      try {
        // Uint8Array сериализован как number[].
        const raw = JSON.parse(savedKeysJson) as Record<string, number[]>;
        const keys: SessionKeys = {
          ed25519Priv: new Uint8Array(raw.ed25519Priv),
          ed25519Pub:  new Uint8Array(raw.ed25519Pub),
          x25519Priv:  new Uint8Array(raw.x25519Priv),
          x25519Pub:   new Uint8Array(raw.x25519Pub),
        };

        setToken(savedToken);
        await api.listChats(); // 401 → бросает, переходим в catch

        set({
          ready: true,
          theme,
          hasAccount,
          view: 'list',
          session: { username: savedUsername, token: savedToken, keys },
          contacts: contactsMap,
        });

        connectSocket(savedToken, {
          onMessageNew: (msg) =>
            handleIncoming(get, set, msg).catch((e) =>
              console.error('handleIncoming:', e),
            ),
          onReadAck: (messageId) =>
            handleReadAck(get, set, messageId).catch((e) =>
              console.error('handleReadAck:', e),
            ),
          onPresence: (user, online) =>
            set((s) => ({ presence: { ...s.presence, [user]: online } })),
          onConnectionChange: (connected) => {
            set({ connected });
            if (connected) void resyncAll(get, set);
          },
          onConnectError: (err) => {
            console.error('Socket error:', err.message);
            if (
              err.message === 'Недействительный токен' ||
              err.message === 'Требуется токен'
            ) {
              sessionStorage.removeItem(SESSION_KEYS_KEY);
              localStorage.removeItem(SESSION_TOKEN_KEY);
              localStorage.removeItem(SESSION_USERNAME_KEY);
            }
            set((s) => ({ error: s.error ?? `Ошибка соединения: ${err.message}` }));
          },
        });

        await get().loadChats();
        return; // сессия восстановлена — не показываем логин
      } catch {
        // Токен истёк или ошибка сети → сбрасываем ключевой кеш и идём на логин
        sessionStorage.removeItem(SESSION_KEYS_KEY);
        setToken(null);
      }
    } else if (savedToken) {
      // Токен есть, но ключей нет (например, другая вкладка) — токен понадобится в login()
      setToken(savedToken);
    }

    set({
      ready: true,
      theme,
      hasAccount,
      view: hasAccount ? 'login' : 'register',
      contacts: contactsMap,
    });
  },

  async register(username, password) {
    set({ busy: true, error: null });
    try {
      const { sealed } = createSealedIdentity(password);
      await api.register({
        username,
        password,
        ed25519Pub: sealed.ed25519Pub,
        x25519Pub: sealed.x25519Pub,
      });
      await db.saveIdentity(username, sealed);
      set({ hasAccount: true });
      // Сразу выполняем вход с теми же учётными данными.
      await get().login(username, password);
    } catch (err) {
      set({ error: (err as Error).message });
    } finally {
      set({ busy: false });
    }
  },

  async login(username, password) {
    set({ busy: true, error: null });
    try {
      const stored = await db.loadIdentity();
      if (!stored) {
        throw new Error('На этом устройстве нет сохранённого аккаунта. Зарегистрируйтесь.');
      }
      if (stored.username !== username) {
        throw new Error('На этом устройстве сохранён другой аккаунт');
      }

      // Расшифровка приватных ключей. Неверный пароль → исключение secretbox.
      let keys: SessionKeys;
      try {
        keys = unsealIdentity(stored.sealed, password);
      } catch {
        throw new Error('Неверный пароль');
      }

      // Пробуем переиспользовать сохранённый токен (срок жизни 24 ч).
      // Если он ещё валиден — не создаём новую сессию на сервере.
      let token: string;
      const savedToken = localStorage.getItem(SESSION_TOKEN_KEY);
      if (savedToken) {
        setToken(savedToken);
        try {
          await api.listChats(); // проверяем токен; результат не нужен — loadChats вызовется ниже
          token = savedToken;
        } catch {
          // Токен истёк или недействителен — получаем новый
          setToken(null);
          ({ token } = await api.login(username, password));
          localStorage.setItem(SESSION_TOKEN_KEY, token);
          localStorage.setItem(SESSION_USERNAME_KEY, username);
        }
      } else {
        ({ token } = await api.login(username, password));
        localStorage.setItem(SESSION_TOKEN_KEY, token);
        localStorage.setItem(SESSION_USERNAME_KEY, username);
      }

      setToken(token);
      // Кешируем ключи для автовосстановления после F5.
      sessionStorage.setItem(
        SESSION_KEYS_KEY,
        JSON.stringify({
          ed25519Priv: Array.from(keys.ed25519Priv),
          ed25519Pub:  Array.from(keys.ed25519Pub),
          x25519Priv:  Array.from(keys.x25519Priv),
          x25519Pub:   Array.from(keys.x25519Pub),
        }),
      );
      set({ session: { username, token, keys }, view: 'list', error: null });

      // Подключаем сокет и подгружаем чаты.
      connectSocket(token, {
        onMessageNew: (msg) =>
          handleIncoming(get, set, msg).catch((err) =>
            console.error('handleIncoming error:', err),
          ),
        onReadAck: (messageId) =>
          handleReadAck(get, set, messageId).catch((err) =>
            console.error('handleReadAck error:', err),
          ),
        onPresence: (user, online) =>
          set((s) => ({ presence: { ...s.presence, [user]: online } })),
        onConnectionChange: (connected) => {
          set({ connected });
          if (connected) void resyncAll(get, set);
        },
        onConnectError: (err) => {
          console.error('Socket connection error:', err.message);
          // Если сервер отверг токен — сбрасываем кеш, чтобы при следующем
          // входе пользователь получил свежий токен через /login.
          if (
            err.message === 'Недействительный токен' ||
            err.message === 'Требуется токен'
          ) {
            localStorage.removeItem(SESSION_TOKEN_KEY);
            localStorage.removeItem(SESSION_USERNAME_KEY);
          }
          set((s) => ({ error: s.error ?? `Ошибка соединения: ${err.message}` }));
        },
      });

      await get().loadChats();
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    } finally {
      set({ busy: false });
    }
  },

  logout() {
    disconnectSocket();
    setToken(null);
    sessionStorage.removeItem(SESSION_KEYS_KEY);
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_USERNAME_KEY);
    set({
      session: null,
      view: 'login',
      activeChatId: null,
      chats: [],
      messages: {},
      presence: {},
      connected: false,
    });
  },

  setView(view) {
    set({ view, error: null });
  },

  setError(error) {
    set({ error });
  },

  toggleTheme() {
    const theme: Theme = get().theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme);
    set({ theme });
  },

  async loadChats() {
    const list = await api.listChats();

    // Дедупликация: из-за старого бага в findDirectChat в БД могут быть
    // дублирующие чаты для одной пары пользователей. Оставляем наименьший
    // chatId (наиболее старый — с историей сообщений).
    const oldest = new Map<string, ChatListItem>();
    for (const c of list) {
      const prev = oldest.get(c.peerUsername);
      if (!prev || BigInt(c.chatId) < BigInt(prev.chatId)) {
        oldest.set(c.peerUsername, c);
      }
    }

    const chats: ChatMeta[] = [...oldest.values()].map((c) => ({
      chatId: c.chatId,
      peerUsername: c.peerUsername,
    }));
    set({ chats });
    // Префетчим публичные ключи всех собеседников (нужны для верификации/дешифровки).
    for (const c of chats) {
      await ensureContact(get, set, c.peerUsername);
    }
  },

  async openChat(peerUsername, existingChatId) {
    set({ busy: true, error: null });
    try {
      let chatId: string;

      if (existingChatId) {
        // Открываем уже известный чат — не трогаем сервер лишний раз.
        chatId = existingChatId;
        await ensureContact(get, set, peerUsername);
      } else {
        // Новый чат: идемпотентно найти или создать на сервере.
        ({ chatId } = await api.createChat(peerUsername));
        await ensureContact(get, set, peerUsername);
        // Добавить в список, если действительно новый.
        set((s) =>
          s.chats.some((c) => c.chatId === chatId)
            ? {}
            : { chats: [{ chatId, peerUsername }, ...s.chats] },
        );
      }

      set({ activeChatId: chatId, view: 'dialog' });

      // Загрузить локальную историю и догрузить новое с сервера.
      const local = await db.getMessages(chatId);
      set((s) => ({ messages: { ...s.messages, [chatId]: local } }));
      await syncChat(get, set, chatId);

      // Отметить все входящие в открытом диалоге прочитанными.
      for (const m of get().messages[chatId] ?? []) {
        if (m.direction === 'in' && m.serverId) wsRead(m.serverId);
      }
    } catch (err) {
      set({ error: (err as Error).message });
    } finally {
      set({ busy: false });
    }
  },

  async sendText(text) {
    const { session, activeChatId, chats } = get();
    if (!session || !activeChatId) return;
    const chat = chats.find((c) => c.chatId === activeChatId);
    if (!chat) return;
    const contact = get().contacts[chat.peerUsername];
    if (!contact) {
      set({ error: 'Нет ключей собеседника' });
      return;
    }

    // Локально сохраняем открытый текст (на сервер уйдёт только шифртекст).
    const record: db.MessageRecord = {
      serverId: null,
      chatId: activeChatId,
      direction: 'out',
      plaintext: text,
      createdAt: new Date().toISOString(),
      status: 'sent',
    };
    const localId = await db.appendMessage(record);
    record.localId = localId;
    appendToState(set, activeChatId, record);

    try {
      const enc = encryptText(text, contact.x25519Pub, session.keys.ed25519Priv);
      const ack = await wsSend(activeChatId, enc);
      if (ack.ok && ack.message) {
        const status: db.MessageStatus = ack.message.delivered ? 'delivered' : 'sent';
        await db.attachServerInfo(localId, ack.message.id, status);
        updateStateMessage(set, activeChatId, localId, {
          serverId: ack.message.id,
          status,
        });
      } else if (!ack.ok) {
        set({ error: ack.error ?? 'Не удалось отправить' });
      }
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  async verifyContact(username, verified) {
    await db.setContactVerified(username, verified);
    set((s) => ({
      contacts: {
        ...s.contacts,
        [username]: { ...s.contacts[username], verified },
      },
    }));
  },

  getFingerprint(peerUsername) {
    const { session, contacts } = get();
    const contact = contacts[peerUsername];
    if (!session || !contact) return null;
    return computeFingerprint(
      { ed: session.keys.ed25519Pub, x: session.keys.x25519Pub },
      contact.ed25519Pub,
      contact.x25519Pub,
    );
  },
}));

// --- вспомогательные функции вне store -------------------------------------

type Get = () => State;
type Set = (partial: Partial<State> | ((s: State) => Partial<State>)) => void;

function appendToState(set: Set, chatId: string, record: db.MessageRecord): void {
  set((s) => {
    const list = s.messages[chatId] ?? [];
    return { messages: { ...s.messages, [chatId]: [...list, record] } };
  });
}

function updateStateMessage(
  set: Set,
  chatId: string,
  localId: number,
  patch: Partial<db.MessageRecord>,
): void {
  set((s) => {
    const list = s.messages[chatId] ?? [];
    return {
      messages: {
        ...s.messages,
        [chatId]: list.map((m) => (m.localId === localId ? { ...m, ...patch } : m)),
      },
    };
  });
}

/** Гарантирует наличие публичных ключей собеседника в contacts/IndexedDB. */
async function ensureContact(get: Get, set: Set, username: string): Promise<db.ContactRecord> {
  const existing = get().contacts[username];
  if (existing) return existing;
  const local = await db.getContact(username);
  if (local) {
    set((s) => ({ contacts: { ...s.contacts, [username]: local } }));
    return local;
  }
  const keys = await api.getUserKeys(username);
  const contact: db.ContactRecord = {
    username,
    ed25519Pub: keys.ed25519Pub,
    x25519Pub: keys.x25519Pub,
    verified: false,
  };
  await db.upsertContact(contact);
  set((s) => ({ contacts: { ...s.contacts, [username]: contact } }));
  return contact;
}

function chatPeer(get: Get, chatId: string): string | null {
  return get().chats.find((c) => c.chatId === chatId)?.peerUsername ?? null;
}

/** Обработка входящего сообщения из сокета. */
async function handleIncoming(get: Get, set: Set, msg: WireMessage): Promise<void> {
  const { session } = get();
  if (!session) return;

  // Узнать собеседника по чату; при необходимости обновить список чатов.
  let peer = chatPeer(get, msg.chatId);
  if (!peer) {
    await get().loadChats();
    peer = chatPeer(get, msg.chatId);
  }
  if (!peer) return;

  const contact = await ensureContact(get, set, peer);
  await ingestWire(get, set, msg, contact, session.keys, peer);
  // Обновляем UI после того, как сообщение записано в IndexedDB.
  refreshChatFromDb(set, msg.chatId);
}

/**
 * Расшифровать и сохранить одно сообщение в IndexedDB.
 * НЕ вызывает refreshChatFromDb — это ответственность caller'а,
 * чтобы избежать гонки: N параллельных fire-and-forget читалок могут
 * затереть состояние более свежей версией с меньшим числом сообщений.
 */
async function ingestWire(
  get: Get,
  _set: Set,
  msg: WireMessage,
  contact: db.ContactRecord,
  keys: SessionKeys,
  peer: string,
): Promise<void> {
  let plaintext: string;
  try {
    plaintext = decryptText(
      {
        ephemeralPub: msg.ephemeralPub,
        nonce: msg.nonce,
        ciphertext: msg.ciphertext,
        signature: msg.signature,
      },
      keys.x25519Priv,
      contact.ed25519Pub,
    );
  } catch {
    // Не удалось расшифровать как входящее — вероятно, это наше исходящее
    // (зашифровано для собеседника). Обновим лишь статус delivered/read.
    if (msg.read) await db.updateMessageStatus(msg.id, 'read');
    else if (msg.delivered) await db.updateMessageStatus(msg.id, 'delivered');
    return;
  }

  const record: db.MessageRecord = {
    serverId: msg.id,
    chatId: msg.chatId,
    direction: 'in',
    plaintext,
    createdAt: msg.createdAt,
    status: 'delivered',
  };
  await db.appendMessage(record);

  // Если диалог открыт — отметить прочитанным.
  if (get().activeChatId === msg.chatId) {
    wsRead(msg.id);
  }
  void peer;
}

function refreshChatFromDb(set: Set, chatId: string): void {
  void db.getMessages(chatId).then((rows) => {
    set((s) => ({ messages: { ...s.messages, [chatId]: rows } }));
  });
}

/** Подтверждение прочтения нашего исходящего сообщения. */
async function handleReadAck(_get: Get, set: Set, messageId: string): Promise<void> {
  await db.updateMessageStatus(messageId, 'read');
  // Найти чат сообщения и обновить состояние.
  const all = useStore.getState().messages;
  for (const [chatId, list] of Object.entries(all)) {
    if (list.some((m) => m.serverId === messageId)) {
      refreshChatFromDb(set, chatId);
      break;
    }
  }
}

/** Догрузить новые сообщения чата с сервера (после открытия/переподключения). */
async function syncChat(get: Get, set: Set, chatId: string): Promise<void> {
  const { session } = get();
  if (!session) return;
  const peer = chatPeer(get, chatId);
  if (!peer) return;
  const contact = await ensureContact(get, set, peer);

  const after = await db.lastServerId(chatId);
  const remote = await api.getMessages(chatId, after);
  for (const msg of remote) {
    await ingestWire(get, set, msg, contact, session.keys, peer);
  }
  refreshChatFromDb(set, chatId);
}

/** После восстановления соединения — догрузить недоставленное по всем чатам. */
async function resyncAll(get: Get, set: Set): Promise<void> {
  try {
    await get().loadChats();
    for (const chat of get().chats) {
      await syncChat(get, set, chat.chatId);
    }
  } catch (err) {
    console.error('resyncAll error:', err);
  }
}
