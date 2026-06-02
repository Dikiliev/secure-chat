import { useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { ShieldIcon, LockIcon } from '../components/Icons';

export default function Register() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const register = useStore((s) => s.register);
  const setView = useStore((s) => s.setView);
  const hasAccount = useStore((s) => s.hasAccount);
  const error = useStore((s) => s.error);
  const busy = useStore((s) => s.busy);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (password.length < 8) {
      setLocalError('Пароль должен быть не короче 8 символов');
      return;
    }
    if (password !== confirm) {
      setLocalError('Пароли не совпадают');
      return;
    }
    await register(username.trim(), password);
  }

  return (
    <div className="flex h-full items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_40%_at_50%_0%,rgba(99,102,241,0.1),transparent)] dark:bg-[radial-gradient(ellipse_80%_40%_at_50%_0%,rgba(99,102,241,0.07),transparent)]" />

      <div className="relative w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-200 dark:shadow-indigo-950">
            <ShieldIcon className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            SecureChat
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Создайте аккаунт
          </p>
        </div>

        <div className="rounded-2xl bg-white px-8 py-7 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Имя пользователя
              </label>
              <input
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-400"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                minLength={3}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Пароль
              </label>
              <input
                type="password"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Повтор пароля
              </label>
              <input
                type="password"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-400"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>

            {hasAccount && (
              <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
                На этом устройстве уже есть аккаунт. Новая регистрация перезапишет локальные ключи.
              </div>
            )}

            {(localError || error) && (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
                {localError || error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-50"
            >
              {busy ? 'Создание...' : 'Зарегистрироваться'}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <button
              type="button"
              onClick={() => setView('login')}
              className="text-sm text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Уже есть аккаунт? Войти
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
          <LockIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Ключи генерируются в браузере и никогда не передаются на сервер.</span>
        </div>
      </div>
    </div>
  );
}
