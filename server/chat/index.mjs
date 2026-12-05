import http from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createCoachChatHandler } from '../../supabase/functions/_shared/coachChatRequest.ts';
import { CHAT_LIMITS } from '../../supabase/functions/_shared/coachChat.ts';
import { generateVertex } from './vertex.mjs';
import { createPostgresChatStore } from './postgres.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
try { process.loadEnvFile(resolve(root, '.env.chat.local')); } catch { /* Environment may be supplied by process manager. */ }
if (!process.env.CHAT_DATABASE_URL) throw new Error('Set CHAT_DATABASE_URL in the ignored .env.chat.local server file.');
const pool = new pg.Pool({ connectionString: process.env.CHAT_DATABASE_URL, max: 4, statement_timeout: 10000 });
const supabaseUrl = process.env.CHAT_AUTH_URL;
const publishableKey = process.env.CHAT_AUTH_PUBLISHABLE_KEY;
if (!supabaseUrl?.startsWith('https://') || !publishableKey) throw new Error('Configure the existing Supabase Auth endpoint.');
const query = (text, args) => pool.query(text, args);
const handler = createCoachChatHandler({
  ...createPostgresChatStore(pool),
  configured: () => !!process.env.VERTEX_API_KEY && !!process.env.VERTEX_CHAT_MODEL,
  verify: async authorization => {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { Authorization: authorization, apikey: publishableKey }, signal: AbortSignal.timeout(10000) });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error('Auth unavailable.');
    const user = await response.json();
    if (typeof user.id !== 'string' || !/^[a-f0-9-]{36}$/.test(user.id)) return null;
    await query('INSERT INTO auth.users(id) VALUES($1) ON CONFLICT DO NOTHING', [user.id]);
    return user.id;
  },
  generate: generateVertex,
});

const server = http.createServer(async (incoming, outgoing) => {
  if (incoming.method === 'GET' && incoming.url === '/health') { outgoing.writeHead(200, { 'Content-Type': 'application/json' }); outgoing.end(JSON.stringify({ status: 'ok', database: 'local-postgres', provider: 'vertex', localTest: true })); return; }
  if (incoming.url !== '/coach-chat') { outgoing.writeHead(404); outgoing.end(); return; }
  const chunks = []; let size = 0; const controller = new AbortController();
  incoming.on('aborted', () => controller.abort()); outgoing.on('close', () => { if (!outgoing.writableEnded) controller.abort(); });
  try {
    for await (const chunk of incoming) { size += chunk.length; if (size > CHAT_LIMITS.bodyBytes) { outgoing.writeHead(413); outgoing.end(); return; } chunks.push(chunk); }
    const request = new Request('http://127.0.0.1/coach-chat', { method: incoming.method, headers: incoming.headers, ...(incoming.method === 'POST' ? { body: Buffer.concat(chunks) } : {}), signal: controller.signal });
    const response = await handler(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers)); outgoing.end(await response.text());
  } catch { if (!outgoing.headersSent) outgoing.writeHead(500, { 'Content-Type': 'application/json' }); outgoing.end(JSON.stringify({ code: 'local_server_error', message: 'Local chat server is unavailable.' })); }
});
const port = Number(process.env.CHAT_PORT ?? 8787);
server.listen(port, '127.0.0.1', () => console.log(`Torto local Chat listening on 127.0.0.1:${port}; Postgres storage, Vertex provider. No credentials logged.`));
process.on('SIGTERM', () => { server.close(); void pool.end(); });
