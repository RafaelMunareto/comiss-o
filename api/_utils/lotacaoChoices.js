import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const validRegistration = (value) => typeof value === 'string' && /^\d{8}$/.test(value);

function reference(id) {
  return createHmac('sha256', process.env.LOTACAO_DATA_KEY)
    .update('registration/' + id)
    .digest('hex');
}

function now() {
  return new Date()
    .toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      dateStyle: 'short',
      timeStyle: 'short',
    })
    .replace(',', '');
}

// Keep the latest panel choices separate so that importing a fresh CSV cannot undo them.
export function importState(rows, registrations, previous, roster, catalog, source) {
  if (!Array.isArray(registrations) || registrations.length !== rows.length) throw Error('registrations');
  const people = {};
  const anonymous = [];
  registrations.forEach((id, i) => {
    if (id === '') return anonymous.push(rows[i]);
    if (!validRegistration(id)) throw Error('registration');
    const key = reference(id);
    if (people[key]) throw Error('duplicate');
    const row = rows[i];
    people[key] = row[4] === row[5] && row[4] !== -1 ? [...row.slice(0, 5), -1] : row;
  });
  if (!Object.keys(people).length) throw Error('registrations');
  let areas = previous?.areas ?? {};
  if (roster !== undefined) {
    if (!Array.isArray(roster) || !roster.length || roster.length > 25000) throw Error('roster');
    areas = {};
    for (const [id, area] of roster) {
      if (!validRegistration(id) || !Number.isInteger(area) || area < 0 || area >= catalog.areas.length)
        throw Error('candidate');
      areas[reference(id)] = area;
    }
  }
  let form;
  if (source) {
    const { submissions, withChoices, joined } = source;
    const students = rows.length;
    const chosen = rows.filter((row) => row[4] >= 0 || row[5] >= 0).length;
    if (
      ![submissions, withChoices, joined].every((n) => Number.isSafeInteger(n) && n >= 0) ||
      withChoices < chosen ||
      joined > chosen ||
      submissions - withChoices < students - chosen + joined ||
      anonymous.length ||
      Object.entries(people).some(([key, row]) => areas[key] !== row[0])
    )
      throw Error('summary');
    form = { submissions, withChoices, joined, students, chosen };
  }
  return { people, anonymous, areas, edits: previous?.edits ?? {}, snapshot: now(), form };
}

function effectiveRow(state, key) {
  const row = state.people[key];
  const edit = state.edits[key];
  if (!edit) return row;
  return row ? [...row.slice(0, 4), ...edit.slice(4)] : edit;
}

export function visibleRows(state) {
  const ids = new Set([...Object.keys(state.people), ...Object.keys(state.edits)]);
  return [...state.anonymous, ...Array.from(ids, (key) => effectiveRow(state, key))];
}

export function findChoices(state, id) {
  const key = reference(id);
  const row = effectiveRow(state, key);
  const area = row?.[0] ?? state.areas[key];
  if (area === undefined) return null;
  const version = createHmac('sha256', process.env.LOTACAO_DATA_KEY)
    .update(JSON.stringify(['choice', key, area, row]))
    .digest('base64url');
  return { version, exists: !!row, area, first: row?.[4] ?? -1, second: row?.[5] ?? -1 };
}

export function saveChoices(state, body, catalog) {
  const { registration, first, second, profile, version } = body;
  const key = reference(registration);
  const current = effectiveRow(state, key);
  const found = findChoices(state, registration);
  if (!found || version !== found.version) return 'conflict';
  const validUnit = (v) => Number.isInteger(v) && v >= 0 && v < catalog.units.length;
  if (!validUnit(first) || (second !== -1 && !validUnit(second)) || first === second) return 'units';
  if (
    !current &&
    (!Array.isArray(profile) ||
      profile.length !== 3 ||
      !['Sim', 'Não', 'Estou na dúvida', 'Não informado'].includes(profile[0]) ||
      !profile.slice(1).every((v) => ['Sim', 'Não', 'Não informado'].includes(v)))
  )
    return 'profile';
  state.edits[key] = [...(current ? current.slice(0, 4) : [found.area, ...profile]), first, second];
  state.snapshot = now();
  return 'saved';
}

export function localDirectory() {
  return !process.env.VERCEL && process.env.LOTACAO_LOCAL_DIR;
}

// Single-process preview only. The local launcher never connects to the production database.
function localStore(directory) {
  const path = join(directory, 'choices.json');
  const read = () => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
  return {
    read,
    save(previous, payload) {
      if (read()?.version !== previous?.version) return false;
      const version = randomUUID();
      const tmp = path + '.' + version;
      writeFileSync(tmp, JSON.stringify({ version, payload }), { mode: 0o600, flag: 'wx' });
      renameSync(tmp, path);
      return true;
    },
  };
}

export async function choiceStore() {
  const directory = localDirectory();
  if (directory) return localStore(directory);
  const { getCollection } = await import('./mongo.js');
  const collection = await getCollection('lotacao_escolhas_v1');
  return {
    read: () => collection.findOne({ _id: 'active' }, { maxTimeMS: 4000 }),
    async save(previous, payload, importing) {
      const next = { version: randomUUID(), payload };
      if (!previous) {
        try {
          await collection.insertOne({ _id: 'active', ...next });
          return true;
        } catch (error) {
          if (error.code === 11000) return false;
          throw error;
        }
      }
      if (importing) {
        // Retain the sealed pre-import version for recovery.
        await collection.updateOne(
          { _id: previous.version },
          { $setOnInsert: { payload: previous.payload } },
          { upsert: true },
        );
      }
      const result = await collection.updateOne({ _id: 'active', version: previous.version }, { $set: next });
      return result.matchedCount === 1;
    },
  };
}

// Keep the public perito directory separate from the private answers.
let directory;
async function loadDirectory() {
  let records;
  if (localDirectory()) {
    const response = await fetch(
      'https://www.comissaoaprovadospf.com.br/api/candidates?cargo=perito_pf&pageSize=5000',
      {
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw Error('directory');
    const { data, total } = await response.json();
    if (!data?.length || data.length !== Number(total)) throw Error('directory');
    records = data;
  } else {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL);
    records = await sql.query('SELECT inscricao::text AS inscricao, nome FROM public.perito_pf');
  }
  return records
    .filter((r) => validRegistration(String(r.inscricao)) && typeof r.nome === 'string' && r.nome.trim())
    .map((r) => ({ registration: String(r.inscricao), name: r.nome.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.registration.localeCompare(b.registration));
}

function normalizeSearch(value) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function searchTerms(query) {
  if (typeof query !== 'string' || query.length > 120) return [];
  const text = normalizeSearch(query);
  const compact = text.replaceAll(' ', '');
  if (compact.length < 3) return [];
  return /^\d+$/.test(compact) ? [compact] : text.split(' ');
}

export async function searchDirectory(state, terms) {
  if (!directory || directory.expires <= Date.now()) {
    const entries = await loadDirectory();
    directory = { entries, expires: Date.now() + 5 * 60 * 1000 };
  }
  const matches = [];
  const seen = new Set();
  for (const { name, registration } of directory.entries) {
    const key = normalizeSearch(name);
    if (
      seen.has(registration) ||
      !terms.every((term) => (/^\d+$/.test(term) ? registration.includes(term) : key.includes(term)))
    )
      continue;
    const area = state.areas[reference(registration)];
    if (area === undefined) continue;
    if (matches.length === 8) return { matches, more: true };
    matches.push({ name, registration, area });
    seen.add(registration);
  }
  return { matches, more: false };
}
