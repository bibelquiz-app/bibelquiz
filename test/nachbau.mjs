// npm start: App lokal mit nachgebautem Supabase ausprobieren. Die Daten verschwinden beim Beenden.
// Links aus E-Mails stehen im Fenster. NUR zum Entwickeln, ohne jede Sicherheit.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { openDatabase } from './datenbank.mjs';

const port = Number(process.env.PORT ?? 3000);
const base = `http://localhost:${port}`;
const docs = new URL('../docs/', import.meta.url).pathname;
const { query, addUser, rpc, samples } = await openDatabase();
const accounts = new Map(); // email → { id, password, confirmed }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const userJson = (a) => ({ id: a.id, aud: 'authenticated', role: 'authenticated', email: a.email, identities: [{ id: a.id }], app_metadata: {}, user_metadata: {} });
const session = (a) => ({ access_token: `${b64({ alg: 'none' })}.${b64({ sub: a.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: a.id, user: userJson(a) });
const mail = (a, type, back) => { const s = session(a); console.log(`E-Mail an ${a.email} (${type}): ${base}/link?${new URLSearchParams({ email: a.email, to: `${back}#${new URLSearchParams({ access_token: s.access_token, expires_in: 3600, expires_at: s.expires_at, refresh_token: s.refresh_token, token_type: 'bearer', type })}` })}`); };
const err = (status, code) => { throw Object.assign(new Error(code), { status, body: { code: status, error_code: code, msg: code } }); };
async function add(email, password, name, confirmed) {
  const a = { email, password, confirmed, id: await addUser(email, name) };
  accounts.set(email, a);
  return a;
}
for (const n of ['Admin', 'Anna', 'Ben']) await add(`${n.toLowerCase()}@example.org`, 'demo-1234', n, true);
await query(`select quiz.make_admin('Admin')`);
await query(`insert into friendships select a.id, b.id, true from players a, players b where a.name = 'Anna' and b.name = 'Ben'`);
await samples();

async function route(req, url, body) {
  const sub = (() => { try { return JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub; } catch { return null; } })();
  const me = [...accounts.values()].find((a) => a.id === sub);
  const back = url.searchParams.get('redirect_to');
  const p = url.pathname;
  if (p.startsWith('/rest/v1/rpc/')) {
    const r = await rpc(sub, p.slice(13), body);
    if (p.endsWith('delete_account')) accounts.delete(me.email);
    return r;
  }
  if (p === '/auth/v1/signup') {
    if (accounts.has(body.email)) return { ...userJson({ email: body.email, id: 'x' }), identities: [] };
    const a = await add(body.email, body.password, body.data.name, false);
    mail(a, 'signup', back);
    return userJson(a);
  }
  if (p === '/auth/v1/token') {
    if (body.refresh_token) return session([...accounts.values()].find((a) => a.id === body.refresh_token) ?? err(400, 'refresh_token_not_found'));
    const a = accounts.get(body.email);
    if (a?.password !== body.password) err(400, 'invalid_credentials');
    if (!a.confirmed) err(400, 'email_not_confirmed');
    return session(a);
  }
  if (p === '/auth/v1/recover') { if (accounts.has(body.email)) mail(accounts.get(body.email), 'recovery', back); return {}; }
  if (p === '/auth/v1/resend') { mail(accounts.get(body.email), 'signup', back); return {}; }
  if (p === '/auth/v1/logout') return {};
  if (p === '/auth/v1/user') {
    if (!me) err(403, 'bad_jwt');
    if (body?.password) me.password = body.password;
    return userJson(me);
  }
  return err(404, 'not_found');
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const json = (status, v) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v ?? null)); };
  try {
    if (/^\/(rest|auth)\//.test(url.pathname)) {
      let text = '';
      for await (const c of req) text += c;
      return json(200, await route(req, url, text ? JSON.parse(text) : {}));
    }
    if (url.pathname === '/link') { accounts.get(url.searchParams.get('email')).confirmed = true; res.writeHead(302, { location: url.searchParams.get('to') }); return res.end(); }
    if (url.pathname === '/') { res.writeHead(302, { location: '/bibelquiz/' }); return res.end(); }
    // Unterordner wie bei GitHub Pages
    const file = path.join(docs, url.pathname.replace(/^\/bibelquiz\//, '/').replace(/\/$/, '/index.html'));
    if (!url.pathname.startsWith('/bibelquiz/') || !file.startsWith(docs) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    let data = fs.readFileSync(file);
    if (/(config\.js|index\.html)$/.test(file)) data = data.toString().replace(/https:\/\/\w+\.supabase\.co/g, base);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    return res.end(data);
  } catch (e) {
    if (!e.body && e.code !== 'P0001') console.error(e.message);
    return json(e.status ?? 400, e.body ?? { code: e.code, message: e.message, hint: e.hint ?? null, details: null });
  }
}).listen(port, () => console.log(`Bibelquiz läuft auf ${base}/bibelquiz/ – admin@, anna@ und ben@example.org, Passwort demo-1234`));
