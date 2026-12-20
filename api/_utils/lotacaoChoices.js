import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const validRegistration = (value) => typeof value === 'string' && /^\d{8}$/.test(value);

// Suggestions only. Area 22 students can also enter a course that is not on this list.
const courses = [
  'Engenharia Ambiental',
  'Geologia',
  'Agronomia',
  'Ciências Ambientais',
  'Ciências Biológicas',
  'Ecologia',
  'Engenharia Civil',
  'Engenharia de Minas',
  'Engenharia de Pesca',
  'Engenharia Florestal',
  'Engenharia Química',
  'Engenharia Sanitária e Ambiental',
  'Geografia',
  'Gestão Ambiental',
  'Medicina Veterinária',
  'Oceanografia',
  'Química',
];
const educationArea = (catalog) => catalog.areas.findIndex((name) => /^Área\s+22\b/iu.test(name));

function parseDegrees(values) {
  if (!Array.isArray(values) || values.length > 12) return null;
  const unique = new Map();
  for (const value of values) {
    if (typeof value !== 'string' || value.length > 100) return null;
    const name = value.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!/^\p{L}[\p{L}\p{M} .,'’()/&-]{1,99}$/u.test(name)) return null;
    const key = normalizeSearch(name);
    if (!key || unique.has(key)) return null;
    unique.set(key, courses.find((course) => normalizeSearch(course) === key) ?? name);
  }
  return [...unique.values()];
}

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
  return {
    people,
    anonymous,
    areas,
    edits: previous?.edits ?? {},
    degrees: previous?.degrees ?? {},
    snapshot: now(),
    form,
  };
}

function effectiveRow(state, key) {
  const row = state.people[key];
  const edit = state.edits[key];
  if (!edit || (row && edit[4] < 0)) return row;
  return row ? [...row.slice(0, 4), ...edit.slice(4)] : edit;
}

export function visibleRows(state) {
  const ids = new Set([...Object.keys(state.people), ...Object.keys(state.edits)]);
  return [...state.anonymous, ...Array.from(ids, (key) => effectiveRow(state, key))];
}

// The general dashboard receives only course totals. Identified rows require a separate request.
function educationParticipants(state, area) {
  const participants = new Map();
  for (const key of new Set([...Object.keys(state.people), ...Object.keys(state.edits)])) {
    const row = effectiveRow(state, key);
    if (row[0] === area && row[1] !== 'Não') participants.set(key, row);
  }
  return participants;
}

export function educationSummary(state, catalog) {
  const area = educationArea(catalog);
  if (area < 0) return undefined;
  const counts = new Map();
  const participants = educationParticipants(state, area);
  let informed = 0;
  for (const key of participants.keys()) {
    const degrees = state.degrees?.[key];
    if (!degrees?.length) continue;
    informed++;
    const labels = new Set(degrees.map((v) => (courses.includes(v) ? v : 'Outras formações')));
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return {
    area,
    courses,
    total: participants.size,
    informed,
    counts: [...counts].sort((a, b) => b[1] - a[1]),
  };
}

export function findChoices(state, id, catalog) {
  const key = reference(id);
  const row = effectiveRow(state, key);
  const area = row?.[0] ?? state.areas[key];
  if (area === undefined) return null;
  const degrees = area === educationArea(catalog) ? (state.degrees?.[key] ?? []) : undefined;
  const version = createHmac('sha256', process.env.LOTACAO_DATA_KEY)
    .update(JSON.stringify(['choice', key, area, row, ...(degrees?.length ? [degrees] : [])]))
    .digest('base64url');
  const result = { version, exists: !!row, area, first: row?.[4] ?? -1, second: row?.[5] ?? -1 };
  if (degrees) result.degrees = degrees;
  return result;
}

export function saveChoices(state, body, catalog) {
  const { registration, first, second, profile, version } = body;
  const key = reference(registration);
  const current = effectiveRow(state, key);
  const found = findChoices(state, registration, catalog);
  if (!found || version !== found.version) return 'conflict';
  let degrees;
  if (body.degrees !== undefined) {
    if (!found.degrees) return 'degrees';
    degrees = parseDegrees(body.degrees);
    if (!degrees) return 'degrees';
  }
  if (found.degrees && !(degrees ?? found.degrees).length) return 'requiredDegree';
  const sameChoices = first === found.first && second === found.second;
  const onlyEducation = sameChoices && degrees && JSON.stringify(degrees) !== JSON.stringify(found.degrees);
  const validUnit = (v) => Number.isInteger(v) && v >= 0 && v < catalog.units.length;
  if (!onlyEducation && (!validUnit(first) || (second !== -1 && !validUnit(second)) || first === second))
    return 'units';
  if (
    !current &&
    (!Array.isArray(profile) ||
      profile.length !== 3 ||
      !['Sim', 'Não', 'Estou na dúvida', 'Não informado'].includes(profile[0]) ||
      !profile.slice(1).every((v) => ['Sim', 'Não', 'Não informado'].includes(v)))
  )
    return 'profile';
  if (degrees) (state.degrees ??= {})[key] = degrees;
  if (!current || !onlyEducation)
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

async function directoryEntries() {
  if (!directory || directory.expires <= Date.now()) {
    const entries = await loadDirectory();
    directory = { entries, expires: Date.now() + 5 * 60 * 1000 };
  }
  return directory.entries;
}

export async function educationDetails(state, catalog) {
  const area = educationArea(catalog);
  const pending = educationParticipants(state, area);
  const students = [];
  if (pending.size) {
    for (const { name, registration } of await directoryEntries()) {
      const key = reference(registration);
      const row = pending.get(key);
      if (!row || state.areas[key] !== area) continue;
      students.push({
        name,
        registration,
        first: row[4],
        second: row[5],
        degrees: state.degrees?.[key] ?? [],
      });
      pending.delete(key);
    }
  }
  return { students, unmatched: pending.size };
}

// Only panel participants belong here. The directory supplies names, never additional rows.
export async function brasiliaDetails(state, catalog) {
  const included = catalog.areas.map((area) => /^Área\s+(12|19|20|21)\b/iu.test(area));
  const students = [];
  const pending = new Map();
  function add([area, cfp, judicial, , first, second], key) {
    if (!included[area]) return;
    const student = { name: null, area, first, second, cfp, judicial };
    students.push(student);
    if (key && state.areas[key] === area) pending.set(key, student);
  }
  for (const key of new Set([...Object.keys(state.people), ...Object.keys(state.edits)])) {
    add(effectiveRow(state, key), key);
  }
  for (const row of state.anonymous) add(row);
  if (pending.size) {
    for (const { name, registration } of await directoryEntries()) {
      const key = reference(registration);
      const student = pending.get(key);
      if (!student) continue;
      student.name = name;
      pending.delete(key);
      if (!pending.size) break;
    }
  }
  return { students };
}

// Keep profile answers on the server and join only people who responded through the panel or Forms.
export async function preferenceDetails(state, catalog, filters = {}) {
  const { area, judicial, end, cfp } = filters ?? {};
  const matches = (row) =>
    row[1] !== 'Não' &&
    (!area || catalog.areas[row[0]] === area) &&
    (!judicial || row[2] === judicial) &&
    (!end || row[3] === end) &&
    (!cfp?.length || (Array.isArray(cfp) && cfp.includes(row[1])));
  const pending = new Map();
  for (const key of new Set([...Object.keys(state.people), ...Object.keys(state.edits)])) {
    const row = effectiveRow(state, key);
    if (matches(row)) pending.set(key, row);
  }
  const students = [];
  if (pending.size) {
    for (const { name, registration } of await directoryEntries()) {
      const key = reference(registration);
      const row = pending.get(key);
      if (!row || state.areas[key] !== row[0]) continue;
      students.push({ name, registration, area: row[0], first: row[4], second: row[5] });
      pending.delete(key);
      if (!pending.size) break;
    }
  }
  return { students, unmatched: pending.size + state.anonymous.filter(matches).length };
}

export async function searchDirectory(state, terms) {
  const matches = [];
  const seen = new Set();
  for (const { name, registration } of await directoryEntries()) {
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
