/** Базовый URL сервера. Переопределяется через VITE_SERVER_URL при сборке. */
export const SERVER_URL =
  (import.meta.env.VITE_SERVER_URL as string | undefined) ?? 'http://localhost:3000';

export const API_URL = `${SERVER_URL}/api`;
