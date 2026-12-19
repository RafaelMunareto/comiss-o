import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
  randomUUID,
} from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const lifetime = 8 * 60 * 60;
const cookieName = 'pf_lotacao_v1';
const signature = (value) =>
  createHmac('sha256', process.env.LOTACAO_DATA_KEY)
    .update(process.env.LOTACAO_PASS)
    .update('\0')
    .update(value)
    .digest('base64url');
const equal = (a, b) => timingSafeEqual(Buffer.from(signature(a)), Buffer.from(signature(b)));

export function sessionRemaining(req) {
  const cookie = (req.headers.cookie ?? '').split(/;\s*/).find((v) => v.startsWith(cookieName + '='));
  if (!cookie) return 0;
  const [expires, id, mac] = cookie.slice(cookieName.length + 1).split('.');
  if (!id || !mac || !equal(mac, signature('session/' + expires + '/' + id))) return 0;
  return Math.max(0, Number(expires) - Date.now());
}

function setCookie(req, res, clear) {
  const expires = Date.now() + lifetime * 1000;
  const id = randomUUID();
  const value = clear ? '' : [expires, id, signature('session/' + expires + '/' + id)].join('.');
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    cookieName +
      '=' +
      value +
      '; HttpOnly; SameSite=Strict; Path=/api/lotacao; Max-Age=' +
      (clear ? 0 : lifetime) +
      secure,
  );
}

const attempts = new Map();
function rateLimited(req, ok) {
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local';
  const now = Date.now();
  const last = attempts.get(ip);
  if (last && last.until > now && last.count >= 10) return true;
  if (ok) attempts.delete(ip);
  else {
    if (attempts.size > 2000) attempts.delete(attempts.keys().next().value);
    const entry = last?.until > now ? last : { count: 0, until: now + 60000 };
    attempts.set(ip, { ...entry, count: entry.count + 1 });
  }
  return false;
}

// Only catalog indices and categorical counts can leave the server. No row IDs or form order.
export function aggregate(rows, catalog) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 25000) throw new Error('rows');
  const groups = new Map();
  const binary = ['Sim', 'Não', 'Não informado'];
  const keyIn = (n, items, min) => Number.isInteger(n) && n >= min && n < items.length;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 6) throw new Error('columns');
    const [area, cfp, judicial, end, first, second] = row;
    if (
      !keyIn(area, catalog.areas, 0) ||
      ![...binary, 'Estou na dúvida'].includes(cfp) ||
      !binary.includes(judicial) ||
      !binary.includes(end) ||
      !keyIn(first, catalog.units, -1) ||
      !keyIn(second, catalog.units, -1)
    )
      throw new Error('data');
    const key = JSON.stringify(row);
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, count]) => [...JSON.parse(key), count]);
}

function seal(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(process.env.LOTACAO_DATA_KEY, 'base64'), iv);
  const payload = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), payload]).toString('base64');
}

function openSnapshot(record) {
  const bytes = Buffer.from(record, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(process.env.LOTACAO_DATA_KEY, 'base64'),
    bytes.subarray(0, 12),
  );
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString());
}

async function snapshots() {
  const { getCollection } = await import('./_utils/mongo.js');
  return getCollection('lotacao_resumos_v1');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const fail = (status, error) => res.status(status).json({ error });
  if (!['GET', 'DELETE', 'POST', 'PUT'].includes(req.method)) return fail(405, 'Método inválido.');
  if (req.headers['sec-fetch-site'] === 'cross-site') return fail(403, 'Origem inválida.');
  if (req.method === 'DELETE') {
    setCookie(req, res, true);
    return res.status(204).end();
  }
  const { LOTACAO_PASS, LOTACAO_BASE, LOTACAO_UPDATE_KEY } = process.env;
  if (!LOTACAO_PASS || !LOTACAO_BASE || !process.env.LOTACAO_DATA_KEY)
    return fail(503, 'O painel ainda não foi configurado.');
  const validFor = req.method === 'GET' ? sessionRemaining(req) : lifetime * 1000;
  const write = req.method === 'PUT';
  if (req.method === 'POST' || write) {
    if (!req.headers['content-type']?.startsWith('application/json')) return fail(415, 'Formato inválido.');
    const secret = write ? LOTACAO_UPDATE_KEY : LOTACAO_PASS;
    const ok = !!secret && typeof req.body?.password === 'string' && equal(req.body.password, secret);
    if (rateLimited(req, ok)) return fail(429, 'Muitas tentativas. Aguarde um minuto.');
    if (!ok) return fail(401, write ? 'Chave de atualização incorreta.' : 'Senha incorreta.');
  } else if (!validFor) {
    return fail(401, 'Entre para acessar o painel.');
  }
  try {
    const base = JSON.parse(gunzipSync(Buffer.from(LOTACAO_BASE, 'base64')).toString());
    const catalog = { areas: base.areas, units: base.units };
    let result = { ...catalog, snapshot: base.snapshot, rows: aggregate(base.rows, catalog), source: 'archive' };
    if (write) {
      let rows;
      try {
        rows = aggregate(req.body.rows, catalog);
      } catch {
        return fail(400, 'Confira as áreas, os destinos e as respostas do formulário.');
      }
      const snapshot = new Date()
        .toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          dateStyle: 'short',
          timeStyle: 'short',
        })
        .replace(',', '');
      // Append only, to allow recovery of a previous import.
      const payload = seal({ ...catalog, snapshot, rows, source: 'import' });
      const collection = await snapshots();
      await collection.insertOne({ payload });
      return res.status(200).json({ ok: true });
    }
    if (process.env.MONGODB_URI && LOTACAO_UPDATE_KEY) {
      try {
        const collection = await snapshots();
        const saved = await collection.findOne({}, { sort: { _id: -1 }, maxTimeMS: 4000 });
        if (saved) result = openSnapshot(saved.payload);
      } catch {
        result.fallback = true;
      }
    }
    if (req.method === 'POST') setCookie(req, res, false);
    return res.status(200).json({ ...result, validFor, exportUrl: process.env.LOTACAO_EXPORT_URL });
  } catch {
    return fail(503, write ? 'Não foi possível salvar a nova base.' : 'Não foi possível abrir os dados.');
  }
}
