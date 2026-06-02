import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pool, closePool } from './db';

/**
 * Применяет все SQL-миграции из каталога migrations/ по порядку имён.
 * Запуск: `npm run migrate`.
 */
async function migrate(): Promise<void> {
  const dir = join(__dirname, '..', 'migrations');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = readFileSync(join(dir, file), 'utf8');
    process.stdout.write(`Применяю миграцию ${file}... `);
    await pool.query(sql);
    process.stdout.write('готово\n');
  }
  console.log(`Применено миграций: ${files.length}`);
}

migrate()
  .then(() => closePool())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Ошибка миграции:', err);
    closePool().finally(() => process.exit(1));
  });
