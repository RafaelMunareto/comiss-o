import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
  randomUUID,
} from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import {
  brasiliaDetails,
  choiceStore,
  educationDetails,
  educationSummary,
  findChoices,
  importState,
  localDirectory,
  preferenceDetails,
  saveChoices,
  searchDirectory,
  searchTerms,
  validRegistration,
  visibleRows,
} from './_utils/lotacaoChoices.js';

const lifetime = 8 * 60 * 60;
const cookieName = 'pf_lotacao_v1';
const signature = (value) =>
  createHmac('sha256', process.env.LOTACAO_DATA_KEY)
    .update(process.env.LOTACAO_PASS)
    .update('\0')
    .update(value)
    .digest('base64url');
const equal = (a, b) => timingSafeEqual(Buffer.from(signature(a)), Buffer.from(signature(b)));

function sessionRemaining(req) {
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
function rateLimited(req, ok, purpose, limit = 10) {
  const ip = purpose + '/' + (req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local');
  const now = Date.now();
  const last = attempts.get(ip);
  if (last && last.until > now && last.count >= limit) return true;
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
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => [...JSON.parse(key), count]);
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
  if (!['GET', 'DELETE', 'POST', 'PUT', 'PATCH'].includes(req.method)) return fail(405, 'Método inválido.');
  if (req.headers['sec-fetch-site'] === 'cross-site') return fail(403, 'Origem inválida.');
  if (req.method === 'DELETE') {
    setCookie(req, res, true);
    return res.status(204).end();
  }
  const { LOTACAO_PASS, LOTACAO_BASE, LOTACAO_UPDATE_KEY } = process.env;
  if (!LOTACAO_PASS || !LOTACAO_BASE || !process.env.LOTACAO_DATA_KEY)
    return fail(503, 'O painel ainda não foi configurado.');
  const login = req.method === 'POST';
  const importing = req.method === 'PUT';
  const student = req.method === 'PATCH';
  const validFor = login || importing ? lifetime * 1000 : sessionRemaining(req);
  if (!validFor) return fail(401, 'Entre para acessar o painel.');
  if (req.method !== 'GET' && !req.headers['content-type']?.startsWith('application/json'))
    return fail(415, 'Formato inválido.');
  const limitMessage = 'Muitas tentativas. Aguarde um minuto.';
  if (login || importing) {
    const secret = importing ? LOTACAO_UPDATE_KEY : LOTACAO_PASS;
    const ok = !!secret && typeof req.body?.password === 'string' && equal(req.body.password, secret);
    if (rateLimited(req, ok, req.method)) return fail(429, limitMessage);
    if (!ok) return fail(401, importing ? 'Chave de atualização incorreta.' : 'Senha incorreta.');
  }
  const searching = student && req.body?.action === 'search';
  const education = student && req.body?.action === 'education';
  const brasilia = student && req.body?.action === 'brasilia';
  const preferences = student && req.body?.action === 'preferences';
  const terms = searching ? searchTerms(req.body.query) : [];
  if (searching || education || brasilia || preferences) {
    if (searching && !terms.length) return fail(400, 'Digite pelo menos três letras ou números.');
    if (rateLimited(req, false, 'directory', 90)) return fail(429, limitMessage);
  } else if (student) {
    const { action, registration } = req.body ?? {};
    if (!['find', 'save'].includes(action)) return fail(400, 'Ação inválida.');
    if (rateLimited(req, false, 'student', 30)) return fail(429, limitMessage);
    if (!validRegistration(registration)) return fail(400, 'A inscrição deve ter oito dígitos.');
  }
  try {
    const base = JSON.parse(gunzipSync(Buffer.from(LOTACAO_BASE, 'base64')).toString());
    const catalog = { areas: base.areas, units: base.units };
    const local = !!localDirectory();
    const configured = local || !!(process.env.MONGODB_URI && LOTACAO_UPDATE_KEY);
    const conflict = 'Os dados mudaram. Consulte a inscrição novamente antes de salvar.';
    if (importing || student) {
      if (!configured) return fail(503, 'Serviço de edição indisponível.');
      const store = await choiceStore();
      const record = await store.read();
      const state = record ? openSnapshot(record.payload) : null;
      if (importing) {
        let next;
        try {
          aggregate(req.body.rows, catalog);
          next = importState(
            req.body.rows,
            req.body.registrations,
            state,
            req.body.roster,
            catalog,
            req.body.form,
          );
          aggregate(visibleRows(next), catalog);
        } catch {
          return fail(400, 'Confira as inscrições, as áreas e os destinos do formulário.');
        }
        if (!(await store.save(record, seal(next), true)))
          return fail(409, 'Os dados mudaram. Repita a importação.');
        return res.status(200).json({ ok: true });
      }
      if (!state) return fail(503, 'A comissão ainda precisa importar as inscrições.');
      if (searching) return res.status(200).json(await searchDirectory(state, terms));
      if (education) return res.status(200).json(await educationDetails(state, catalog));
      if (brasilia) return res.status(200).json(await brasiliaDetails(state, catalog));
      if (preferences) return res.status(200).json(await preferenceDetails(state, catalog, req.body.filters));
      const found = findChoices(state, req.body.registration, catalog);
      if (!found)
        return fail(
          404,
          'Inscrição não encontrada entre os peritos ou nas respostas. Confira o número ou procure a comissão.',
        );
      if (req.body.action === 'find') return res.status(200).json(found);
      if (req.body.action === 'save') {
        const status = saveChoices(state, req.body, catalog);
        if (status === 'conflict') return fail(409, conflict);
        if (status === 'units')
          return fail(400, 'Escolha a primeira unidade e, se desejar, uma segunda diferente.');
        if (status === 'profile') return fail(400, 'Confira sua área e as respostas do cadastro.');
        if (status === 'requiredDegree')
          return fail(400, 'Informe pelo menos uma formação acadêmica para a Área 22.');
        if (status === 'degrees')
          return fail(400, 'Confira a área e os nomes das formações. Informe cada curso apenas uma vez.');
        aggregate(visibleRows(state), catalog);
        if (!(await store.save(record, seal(state), false))) return fail(409, conflict);
      }
      return res.status(200).json(findChoices(state, req.body.registration, catalog));
    }
    let result = {
      ...catalog,
      snapshot: base.snapshot,
      rows: aggregate(base.rows, catalog),
      source: 'archive',
    };
    if (configured) {
      try {
        const store = await choiceStore();
        const record = await store.read();
        if (record) {
          const state = openSnapshot(record.payload);
          result = {
            ...catalog,
            snapshot: state.snapshot,
            rows: aggregate(visibleRows(state), catalog),
            source: 'import',
            form: state.form,
            editable: true,
            education: educationSummary(state, catalog),
            hasEdits: Object.keys(state.edits).length > 0 || Object.keys(state.degrees ?? {}).length > 0,
            local,
          };
        } else if (!local) {
          const collection = await snapshots();
          const saved = await collection.findOne({}, { sort: { _id: -1 }, maxTimeMS: 4000 });
          if (saved) result = openSnapshot(saved.payload);
        }
      } catch {
        result.fallback = true;
      }
    }
    if (login) setCookie(req, res, false);
    return res.status(200).json({ ...result, validFor, exportUrl: process.env.LOTACAO_EXPORT_URL });
  } catch {
    return fail(
      503,
      importing || student
        ? 'Não foi possível concluir. Confira os dados e tente novamente.'
        : 'Não foi possível abrir os dados.',
    );
  }
}
