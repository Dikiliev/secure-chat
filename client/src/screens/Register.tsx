import { useState, type FormEvent } from 'react';
import { useStore } from '../store';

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
    <div className="flex h-full items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg dark:bg-slate-800"
      >
        <div className="text-center">
          <h1 className="text-2xl font-bold">🔒 SecureChat</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Регистрация. Ключи генерируются в браузере и не покидают его.
          </p>
        </div>

        <label className="block text-sm">
          Имя пользователя
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            required
          />
        </label>

        <label className="block text-sm">
          Пароль
          <input
            type="password"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <label className="block text-sm">
          Повтор пароля
          <input
            type="password"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </label>

        {hasAccount && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Внимание: на этом устройстве уже есть аккаунт. Новая регистрация перезапишет
            локальные ключи.
          </p>
        )}
        {(localError || error) && <p className="text-sm text-red-500">{localError || error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? 'Создание…' : 'Зарегистрироваться'}
        </button>

        <button
          type="button"
          onClick={() => setView('login')}
          className="w-full text-sm text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Уже есть аккаунт? Войти
        </button>
      </form>
    </div>
  );
}
