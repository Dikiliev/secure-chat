import type { Request, Response, NextFunction } from 'express';
import { findValidSession } from '../repositories/sessions';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/**
 * Проверка Bearer-токена на каждом защищённом запросе.
 * Токен валиден, только если существует в sessions и не истёк (24 ч).
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  const userId = await findValidSession(match[1]);
  if (!userId) {
    res.status(401).json({ error: 'Недействительный или истёкший токен' });
    return;
  }
  req.userId = userId;
  next();
}
