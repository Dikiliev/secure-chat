import { query } from '../db';

export interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  ed25519_pub: Buffer;
  x25519_pub: Buffer;
}

export async function createUser(
  username: string,
  passwordHash: string,
  ed25519Pub: Buffer,
  x25519Pub: Buffer,
): Promise<string> {
  const { rows } = await query<{ id: string }>(
    `INSERT INTO users (username, password_hash, ed25519_pub, x25519_pub)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [username, passwordHash, ed25519Pub, x25519Pub],
  );
  return rows[0].id;
}

export async function findByUsername(username: string): Promise<UserRow | null> {
  const { rows } = await query<UserRow>(`SELECT * FROM users WHERE username = $1`, [username]);
  return rows[0] ?? null;
}

export async function getKeys(
  username: string,
): Promise<{ ed25519_pub: Buffer; x25519_pub: Buffer } | null> {
  const { rows } = await query<{ ed25519_pub: Buffer; x25519_pub: Buffer }>(
    `SELECT ed25519_pub, x25519_pub FROM users WHERE username = $1`,
    [username],
  );
  return rows[0] ?? null;
}

export async function updateLastSeen(userId: string): Promise<void> {
  await query(`UPDATE users SET last_seen = now() WHERE id = $1`, [userId]);
}
