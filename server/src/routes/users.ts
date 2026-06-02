import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as authService from '../services/auth';

export const usersRouter = Router();

// Публичные ключи нужны для шифрования; требуют авторизации.
usersRouter.get('/:username/keys', requireAuth, async (req, res, next) => {
  try {
    const keys = await authService.getUserKeys(req.params.username);
    res.json(keys);
  } catch (err) {
    next(err);
  }
});
