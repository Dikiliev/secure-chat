import { useState, type FormEvent } from 'react';
import { useStore } from '../store';

export default function Login() {
  const [username, setUsername] = useState(
    () => localStorage.getItem('sc-username') ?? '',
  );
  const [password, setPassword] = useState('');
  const login = useStore((s) => s.login);
  const setView = useStore((s) => s.setView);
  const error = useStore((s) => s.error);
  const busy = useStore((s) => s.busy);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login(username.trim(), password);
    } catch {
      /* ошибка уже в состоянии */
    }
  }

  return (
    <div className="flex h-full items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg dark:bg-slate-800"
      >
        <div className="text-center">
          <h1 className="text-2xl font-bold">🔒 SecureChat</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Вход в защищённый чат</p>
        </div>

        <label className="block text-sm">
          Имя пользователя
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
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
            autoComplete="current-password"
            required
          />
        </label>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? 'Вход…' : 'Войти'}
        </button>

        <button
          type="button"
          onClick={() => setView('register')}
          className="w-full text-sm text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Нет аккаунта? Зарегистрироваться
        </button>
      </form>
    </div>
  );
}
