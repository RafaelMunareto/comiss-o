
import crypto from 'crypto';
const USER = process.env.LOTACAO_USER || 'DTEC';
const PASS = process.env.LOTACAO_PASS || 'DTEC';
const SECRET = process.env.LOTACAO_SECRET || 'lotacao-dashboard-secret-troque-na-vercel';
function token() {
  return crypto.createHmac('sha256', SECRET).update(USER + ':' + PASS).digest('hex');
}
function isAuthed(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)lotacao_auth=([a-f0-9]+)/);
  if (!m) return false;
  const expected = token();
  return m[1].length === expected.length && crypto.timingSafeEqual(Buffer.from(m[1]), Buffer.from(expected));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', 'lotacao_auth=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const { user, pass } = body || {};
  if (user !== USER || pass !== PASS) return res.status(401).json({ error: 'Usuário ou senha inválidos' });
  res.setHeader('Set-Cookie', `lotacao_auth=${token()}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${12 * 3600}`);
  return res.status(200).json({ ok: true });
}
