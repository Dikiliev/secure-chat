import { useStore } from '../store';

export default function Settings() {
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const setView = useStore((s) => s.setView);
  const session = useStore((s) => s.session);

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <header className="flex items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
        <button onClick={() => setView('list')} className="text-sm text-indigo-600">
          ← Назад
        </button>
        <h1 className="font-bold">Настройки</h1>
      </header>

      <div className="space-y-4 p-6">
        <div className="flex items-center justify-between rounded-xl bg-white p-4 dark:bg-slate-800">
          <div>
            <div className="font-medium">Тёмная тема</div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Текущая: {theme === 'dark' ? 'тёмная' : 'светлая'}
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            Переключить
          </button>
        </div>

        <div className="rounded-xl bg-white p-4 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <div>Аккаунт: <b className="text-slate-700 dark:text-slate-200">{session?.username}</b></div>
          <div className="mt-2">
            Приватные ключи хранятся в этом браузере в зашифрованном виде (Argon2id +
            secretbox) и никогда не передаются на сервер.
          </div>
        </div>
      </div>
    </div>
  );
}
