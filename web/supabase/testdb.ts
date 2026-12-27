/** Тест, локал туршилтад зориулсан Postgres (PGlite). Жинхэнэ migration, жинхэнэ эрхээр ажиллана. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import type { Db, Query } from './functions/minii_sankhuu_api/handler.ts';

export async function testDb() {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL('./migrations/minii_sankhuu_init.sql', import.meta.url), 'utf8'));
  const db: Db = (work) => pg.transaction(async (t) => {
    await t.exec('set local role minii_sankhuu_app');
    return work((async (text: string, params: unknown[] = []) => (await t.query(text, params)).rows) as Query);
  });
  return { pg, db };
}
