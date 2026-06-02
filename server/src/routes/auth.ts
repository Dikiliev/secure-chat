import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config';
import * as authService from '../services/auth';
import { AppError } from '../services/auth';

export const authRouter = Router();

// Не более 20 запросов/мин на IP для /login (раздел 8 ТЗ).
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.loginRateLimit,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много попыток входа, попробуйте позже' },
});

authRouter.post('/register', async (req, res, next) => {
  try {
    await authService.register(req.body);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const token = await authService.login(req.body?.username, req.body?.password);
    res.json({ token });
  } catch (err) {
    next(err);
  }
});

export { AppError };
