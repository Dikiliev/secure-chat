import { useState, type FormEvent } from 'react';
import { useStore } from '../store';

export default function ChatList() {
  const chats = useStore((s) => s.chats);
  const connected = useStore((s) => s.connected);
  const presence = useStore((s) => s.presence);
  const session = useStore((s) => s.session);
  const openChat = useStore((s) => s.openChat);
  const setView = useStore((s) => s.setView);
  const logout = useStore((s) => s.logout);
  const error = useStore((s) => s.error);

  const [peer, setPeer] = useState('');

  async function onNewChat(e: FormEvent) {
    e.preventDefault();
    const name = peer.trim();
    if (!name) return;
    setPeer('');
    await openChat(name);
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      {/* Шапка */}
      <header className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-700">
        <div>
          <h1 className="text-lg font-bold">🔒 SecureChat</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {session?.username} ·{' '}
            <span className={connected ? 'text-green-500' : 'text-red-500'}>
              {connected ? 'на связи' : 'нет соединения'}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setView('settings')}
            className="rounded-lg px-3 py-1 text-sm hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            ⚙ Настройки
          </button>
          <button
            onClick={logout}
            className="rounded-lg px-3 py-1 text-sm text-red-500 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            Выйти
          </button>
        </div>
      </header>

      {/* Новый чат */}
      <form onSubmit={onNewChat} className="flex gap-2 p-4">
        <input
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
          placeholder="Имя пользователя для нового чата"
          value={peer}
          onChange={(e) => setPeer(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700"
        >
          Начать
        </button>
      </form>

      {error && <p className="px-4 text-sm text-red-500">{error}</p>}

      {/* Список чатов */}
      <ul className="flex-1 overflow-y-auto px-2">
        {chats.length === 0 && (
          <li className="p-4 text-center text-sm text-slate-400">
            Чатов пока нет. Введите имя собеседника выше.
          </li>
        )}
        {chats.map((c) => (
          <li key={c.chatId}>
            <button
              onClick={() => void openChat(c.peerUsername, c.chatId)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                {c.peerUsername[0]?.toUpperCase()}
              </span>
              <span className="flex-1">
                <span className="font-medium">{c.peerUsername}</span>
                <span className="ml-2 text-xs text-slate-400">
                  {presence[c.peerUsername] ? '● онлайн' : '○ офлайн'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
