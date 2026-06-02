import 'dotenv/config';

/** Конфигурация сервера из переменных окружения с разумными значениями по умолчанию. */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://securechat:securechat@localhost:5432/securechat',
  /** Срок жизни токена сессии — 24 часа (раздел 8 ТЗ). */
  tokenTtlMs: 24 * 60 * 60 * 1000,
  /** Лимит запросов на /api/login: не более 20/мин на IP (раздел 8 ТЗ). */
  loginRateLimit: 20,
  /** Путь к TLS-сертификату и ключу (self-signed для локального прогона). */
  tlsCertPath: process.env.TLS_CERT_PATH ?? '',
  tlsKeyPath: process.env.TLS_KEY_PATH ?? '',
  /** CORS origin клиента (Vite dev-сервер). */
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
};
