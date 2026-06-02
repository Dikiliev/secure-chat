import { useStore } from '../store';
import { ChevronLeftIcon, SunIcon, MoonIcon, ShieldIcon } from '../components/Icons';

export default function Settings() {
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const setView = useStore((s) => s.setView);
  const session = useStore((s) => s.session);

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col bg-white dark:bg-slate-900">
      <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <button
          onClick={() => setView('list')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Настройки</h1>
      </header>

      <div className="space-y-3 p-4">
        {/* Тема */}
        <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3.5 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-50">Тема оформления</div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Сейчас: {theme === 'dark' ? 'тёмная' : 'светлая'}
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 active:scale-95"
            title={theme === 'dark' ? 'Переключить на светлую' : 'Переключить на тёмную'}
          >
            {theme === 'dark' ? (
              <SunIcon className="h-4 w-4" />
            ) : (
              <MoonIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Аккаунт */}
        <div className="rounded-2xl bg-slate-50 px-4 py-3.5 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-900/40">
              <ShieldIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-50">
                {session?.username}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Текущий аккаунт</div>
            </div>
          </div>
        </div>

        {/* Безопасность */}
        <div className="rounded-2xl bg-slate-50 px-4 py-3.5 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            О безопасности
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Приватные ключи хранятся в этом браузере в зашифрованном виде (Argon2id + secretbox)
            и никогда не передаются на сервер.
          </p>
        </div>
      </div>
    </div>
  );
}
