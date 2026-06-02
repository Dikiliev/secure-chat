import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as chatService from '../services/chats';

export const chatsRouter = Router();

chatsRouter.use(requireAuth);

// POST /api/chats — идемпотентно создать/получить личный чат.
chatsRouter.post('/', async (req, res, next) => {
  try {
    const result = await chatService.getOrCreateChat(req.userId!, req.body?.peerUsername);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/chats — список чатов пользователя.
chatsRouter.get('/', async (req, res, next) => {
  try {
    const chats = await chatService.listChats(req.userId!);
    res.json(chats);
  } catch (err) {
    next(err);
  }
});

// GET /api/chats/:id/messages?after=<id> — история (зашифрованная).
chatsRouter.get('/:id/messages', async (req, res, next) => {
  try {
    const after = String(req.query.after ?? '0');
    const messages = await chatService.getMessages(req.params.id, req.userId!, after);
    res.json(messages);
  } catch (err) {
    next(err);
  }
});
