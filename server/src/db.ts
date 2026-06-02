import { Pool } from 'pg';
import { config } from './config';

/** Единый пул соединений PostgreSQL на процесс. */
export const pool = new Pool({ connectionString: config.databaseUrl });

export async function query<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<{ rows: T[]; rowCount: number }> {
  const res = await pool.query(text, params as never);
  return { rows: res.rows as T[], rowCount: res.rowCount ?? 0 };
}

export async function closePool(): Promise<void> {
  await pool.end();
}
