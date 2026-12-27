/** Локал API: node supabase/dev-server.ts → http://localhost:8788 */
import { createServer } from 'node:http';
import { handler } from './functions/minii_sankhuu_api/handler.ts';
import { testDb } from './testdb.ts';
const handle = handler((await testDb()).db);
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const r = await handle(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined }));
  res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
}).listen(8788, () => console.log('http://localhost:8788'));
