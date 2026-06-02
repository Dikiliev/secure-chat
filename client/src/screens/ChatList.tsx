import { useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { ShieldIcon, SettingsIcon, LogoutIcon, PlusIcon, MessageIcon } from '../components/Icons';

const AVATAR_COLORS = [
  'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
];

function avatarColor(name: string) {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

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
    <div className="mx-auto flex h-full max-w-2xl flex-col bg-white dark:bg-slate-900">
      {/* Шапка */}
      <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
            <ShieldIcon className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight text-slate-900 dark:text-slate-50">
              SecureChat
            </div>
            <div className="flex items-center gap-1.5 text-xs leading-tight">
              <span className="text-slate-500 dark:text-slate-400">{session?.username}</span>
              <span className="text-slate-200 dark:text-slate-700">·</span>
              <span className={connected ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500'}>
                {connected ? 'на связи' : 'нет соединения'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setView('settings')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Настройки"
          >
            <SettingsIcon className="h-4 w-4" />
          </button>
          <button
            onClick={logout}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-500 dark:text-slate-400 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            title="Выйти"
          >
            <LogoutIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Новый чат */}
      <form onSubmit={onNewChat} className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <input
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-400"
          placeholder="Начать чат с..."
          value={peer}
          onChange={(e) => setPeer(e.target.value)}
        />
        <button
          type="submit"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 active:scale-95"
          title="Начать чат"
        >
          <PlusIcon className="h-5 w-5" />
        </button>
      </form>

      {error && (
        <div className="mx-4 mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Список чатов */}
      <div className="flex-1 overflow-y-auto">
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
              <MessageIcon className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Нет активных чатов</p>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                Введите имя пользователя выше
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50 px-2 py-1 dark:divide-slate-800/50">
            {chats.map((c) => {
              const online = !!presence[c.peerUsername];
              const colors = avatarColor(c.peerUsername);
              return (
                <li key={c.chatId}>
                  <button
                    onClick={() => void openChat(c.peerUsername, c.chatId)}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="relative shrink-0">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ${colors}`}
                      >
                        {c.peerUsername[0]?.toUpperCase()}
                      </span>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {c.peerUsername}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        {online ? 'в сети' : 'не в сети'}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
