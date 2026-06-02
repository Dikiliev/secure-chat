import { query } from '../db';

export async function createSession(
  token: string,
  userId: string,
  expiresAt: Date,
): Promise<void> {
  await query(`INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`, [
    token,
    userId,
    expiresAt,
  ]);
}

/** Возвращает user_id, если токен существует и не истёк, иначе null. */
export async function findValidSession(token: string): Promise<string | null> {
  const { rows } = await query<{ user_id: string }>(
    `SELECT user_id FROM sessions WHERE token = $1 AND expires_at > now()`,
    [token],
  );
  return rows[0]?.user_id ?? null;
}

export async function deleteExpiredSessions(): Promise<void> {
  await query(`DELETE FROM sessions WHERE expires_at <= now()`);
}
