import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { config } from './config';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { chatsRouter } from './routes/chats';
import { AppError } from './services/auth';

/** Собирает Express-приложение (без запуска listen) — удобно для тестов. */
export function createApp() {
  const app = express();

  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '256kb' }));

  // Доверяем заголовку прокси для корректного rate-limit по IP в проде за TLS-прокси.
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/chats', chatsRouter);

  // Централизованный обработчик ошибок.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Необработанная ошибка:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  });

  return app;
}
