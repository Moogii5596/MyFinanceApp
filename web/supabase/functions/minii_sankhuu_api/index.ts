import postgres from 'npm:postgres@3.4.7';
import { handler, type Db } from './handler.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, idle_timeout: 20, prepare: false });
const db: Db = (work) => sql.begin(async (t) => {
  await t`set local role minii_sankhuu_app`;
  return work((text, params = []) => t.unsafe(text, params as never[]) as never);
}) as never;

Deno.serve(handler(db));
