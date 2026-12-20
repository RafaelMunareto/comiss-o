import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import handler from '../api/lotacao.js';
import {
  guessColumns,
  joinResponses,
  prepareImport,
  prepareRoster,
  readCsv,
} from '../src/app/lotacao/ingest.ts';

const catalog = {
  areas: ['Área 1 - Exemplo', 'Área 2 - Outra'],
  units: ['Belém/PA — SETEC', 'Brasília/DF — INC', 'Aracaju/SE — SETEC'],
};
const rows = [
  [0, 'Sim', 'Sim', 'Não', 0, 1],
  [1, 'Não', 'Não', 'Sim', -1, -1],
  [0, 'Sim', 'Não', 'Não', 1, 2],
];
const registrations = ['01234567', '12345678', ''];
const roster = [
  ['01234567', 0],
  ['12345678', 1],
  ['23456789', 1],
];
const password = randomBytes(24).toString('hex');
const update = randomBytes(24).toString('hex');
const data = { password: update, rows, registrations, roster };
const env = {
  LOTACAO_BASE: gzipSync(JSON.stringify({ ...catalog, rows })).toString('base64'),
  LOTACAO_PASS: password,
  LOTACAO_DATA_KEY: randomBytes(32).toString('base64'),
  LOTACAO_UPDATE_KEY: update,
};
// Give each fixture its own client so rate limits are scoped to a single test.
let clientId = 0;
async function call(method, body, cookie = '', site = 'same-origin') {
  const req = {
    method,
    body,
    socket: { remoteAddress: '192.0.2.' + clientId },
    headers: { 'content-type': 'application/json', 'sec-fetch-site': site, cookie },
  };
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.code = n;
      return this;
    },
    json(obj) {
      this.data = obj;
    },
    end() {},
  };
  await handler(req, res);
  return res;
}
async function setup(t) {
  clientId++;
  const dir = mkdtempSync(join(tmpdir(), 'lotacao-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  Object.assign(process.env, env, { LOTACAO_LOCAL_DIR: dir });
  delete process.env.MONGODB_URI;
  delete process.env.VERCEL;
  const login = await call('POST', { password });
  const cookie = login.headers['Set-Cookie'].split(';')[0];
  assert.equal((await call('PUT', data)).code, 200);
  return {
    dir,
    cookie,
    get: async () => (await call('GET', null, cookie)).data,
    find: (registration) => call('PATCH', { action: 'find', registration }, cookie),
    save: (registration, version, first, second, profile) =>
      call('PATCH', { action: 'save', registration, version, first, second, profile }, cookie),
  };
}

test('Importação preserva os zeros da inscrição, usa a última resposta e exclui nomes', () => {
  const csv = readCsv(
    'Inscrição,Nome,Área,CFP,Sub judice,Final de fila,1ª opção,2ª opção\n01234567,A,Área 1,Sim,Não,Não,,\n01234567,B,Área 1,Sim,Sim,Não,Belém/PA,Brasília/DF\nincorreta,C,Área 2,Não,Não,Sim,,',
  );
  const result = prepareImport(csv, guessColumns(csv[0]), catalog);
  assert.deepEqual(result, { rows: rows.slice(0, 2), registrations: ['01234567', ''] });
  assert.deepEqual(prepareRoster([{ inscricao: '01234567', area: '1', nome: 'A' }], catalog.areas), [
    roster[0],
  ]);
  assert.throws(() => prepareImport(csv, [2, 3, 4, 5, 6, 7, -1], catalog));
});
test('Só uma sessão válida consulta, sem dados pessoais ou respostas de perfil no retorno', async (t) => {
  const { get, find, dir, cookie } = await setup(t);
  const lookup = { action: 'find', registration: registrations[0] };
  const detail = { action: 'education' };
  assert.equal((await call('PATCH', detail)).code, 401);
  assert.equal((await call('PATCH', detail, cookie, 'cross-site')).code, 403);
  assert.deepEqual((await call('PATCH', detail, cookie)).data, { students: [], unmatched: 0 });
  const district = { action: 'brasilia' };
  assert.equal((await call('PATCH', district)).code, 401);
  assert.equal((await call('PATCH', district, cookie, 'cross-site')).code, 403);
  const before = readFileSync(join(dir, 'choices.json'), 'utf8');
  const response = await call('PATCH', district, cookie);
  assert.deepEqual(response.data, { students: [] });
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.equal(readFileSync(join(dir, 'choices.json'), 'utf8'), before);
  assert.equal((await call('PATCH', lookup)).code, 401);
  assert.equal((await call('PATCH', lookup, cookie, 'cross-site')).code, 403);
  assert.equal((await find('12345')).code, 400);
  assert.equal((await find('22222222')).code, 404);
  assert.equal((await call('PUT', { ...data, password })).code, 401);
  assert.equal((await call('PUT', { ...data, registrations: ['01234567', '01234567', ''] })).code, 400);
  const answer = await find(registrations[0]);
  assert.deepEqual(Object.keys(answer.data).sort(), ['area', 'exists', 'first', 'second', 'version']);
  const dashboard = await get();
  assert.ok(dashboard.editable);
  assert.doesNotMatch(JSON.stringify(dashboard), /01234567|people|edits|anonymous|roster|version/);
  assert.doesNotMatch(readFileSync(join(dir, 'choices.json'), 'utf8'), /01234567|people|Não|Sim/);
  process.env.LOTACAO_PASS = 'rotated';
  assert.equal((await find(registrations[0])).code, 401);
});
test('Altera sem duplicar, rejeita edições desatualizadas, mantém o perfil e as escolhas após reimportação', async (t) => {
  const { get, find, save } = await setup(t);
  const id = registrations[0];
  const { version } = (await find(id)).data;
  assert.equal((await save(id, version, 1, 1)).code, 400);
  assert.equal((await save(id, version, 4, 2)).code, 400);
  assert.equal((await save(id, version, -1, 2)).code, 400);
  assert.equal((await save(registrations[1], version, 1, 2)).code, 409);
  assert.equal((await save(id, version, 2, -1, ['Não', 'Não', 'Sim'])).code, 200);
  assert.equal((await save(id, version, 1, 0)).code, 409);
  assert.equal((await call('PUT', data)).code, 200);
  const summary = await get();
  assert.equal(
    summary.rows.reduce((n, r) => n + r[6], 0),
    3,
  );
  assert.ok(summary.rows.some((r) => r.join() === [0, 'Sim', 'Sim', 'Não', 2, -1, 1].join()));
  assert.equal((await find(id)).data.first, 2);
});
test('Preenche quem estava sem opções e inclui uma resposta para quem não participou do Forms', async (t) => {
  const { get, find, save } = await setup(t);
  const old = registrations[1];
  const blank = (await find(old)).data;
  assert.equal(blank.exists, true);
  assert.equal(blank.first, -1);
  assert.equal((await save(old, blank.version, 1, -1)).code, 200);
  const id = roster[2][0];
  const { data: newEntry } = await find(id);
  assert.equal(newEntry.exists, false);
  assert.equal(newEntry.area, 1);
  assert.equal((await save(id, newEntry.version, 1, -1)).code, 400);
  const profile = ['Sim', 'Não', 'Não informado'];
  const results = await Promise.all([
    save(id, newEntry.version, 0, 1, profile),
    save(id, newEntry.version, 2, 1, profile),
  ]);
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 409]);
  const saved = (await find(id)).data;
  assert.equal(saved.exists, true);
  assert.equal(
    (await get()).rows.reduce((n, r) => n + r[6], 0),
    4,
  );
  assert.equal(
    (
      await call('PUT', {
        ...data,
        registrations: [...registrations, id],
        rows: [...rows, [1, 'Sim', 'Não', 'Não', 1, 0]],
      })
    ).code,
    200,
  );
  assert.equal(
    (await get()).rows.reduce((n, r) => n + r[6], 0),
    4,
  );
  assert.equal((await find(id)).data.first, saved.first);
});

test('Cadastro pelo site mantém área, perfil e só o último par mesmo fora da planilha reimportada', async (t) => {
  const { find, save, get } = await setup(t);
  const [registration, area] = roster[2];
  const { version } = (await find(registration)).data;
  const profile = ['Estou na dúvida', 'Sim', 'Não'];
  assert.equal((await save(registration, version, 0, 2, profile.slice(0, 2))).code, 400);
  const created = await save(registration, version, 0, 2, profile);
  assert.equal(created.code, 200);
  assert.equal(created.data.exists, true);
  assert.equal((await save(registration, created.data.version, 1, -1)).code, 200);
  assert.equal((await call('PUT', data)).code, 200);
  const dashboard = await get();
  assert.deepEqual(
    dashboard.rows.filter((row) => row[1] === profile[0]),
    [[area, ...profile, 1, -1, 1]],
  );
  assert.equal(
    dashboard.rows.reduce((n, row) => n + row[6], 0),
    rows.length + 1,
  );
  assert.ok(!JSON.stringify(dashboard).includes(registration));
});

const people = [
  { inscricao: '01234567', area: 1, nome: 'Maria Teste' },
  { inscricao: '12345678', area: 2, nome: 'João Exemplo' },
  { inscricao: '23456789', area: 2, nome: 'Outra Pessoa' },
];
const combine = (entries, roster = people) => {
  const data = readCsv(
    'Carimbo de data/hora;Inscrição;Nome completo;Área;CFP;Sub judice;Final de fila;1ª opção;2ª opção\n' +
      entries.join('\n'),
  );
  return joinResponses(data, guessColumns(data[0]), catalog, roster);
};
test('Cruza pela inscrição oficial, preserva quem só respondeu uma versão e não junta duas pessoas com o mesmo número incorreto', () => {
  const merged = combine([
    '14/12/2026 09:10:00;12345678;Maria Teste;Área 1;Sim;Sim;Não;;',
    '14/12/2026 09:11:00;12345678;João Exemplo;Área 2;Não;Não;Sim;;',
    '15/12/2026 09:12:00;01.234.567;Maria Teste;Área 1;;;;Belém/PA;Brasília/DF',
    '16/12/2026 09:12:00;23456;Outra Pessoa;Área 2;Sim;Não;Não;Aracaju/SE;Aracaju/SE',
  ]);
  assert.deepEqual(
    merged.registrations,
    roster.map((x) => x[0]),
  );
  assert.deepEqual(merged.rows, [rows[0], rows[1], [1, 'Sim', 'Não', 'Não', 2, -1]]);
  assert.deepEqual(merged.form, { submissions: 4, withChoices: 2, joined: 1 });
  assert.deepEqual(merged.correctedLines, [2, 5]);
  assert.doesNotMatch(JSON.stringify(merged), /Maria|João|Teste|Pessoa/);
});
test('O par mais recente substitui todas as escolhas anteriores, sem recuperar uma segunda antiga', () => {
  const entries = [
    '20/12/2026 09:00:00;01234567;Maria Teste;Área 1;Sim;Sim;Não;;',
    '19/12/2026 08:45:00;01234567;Maria Teste;Área 1;Sim;Sim;Não;Aracaju/SE;',
    '18/12/2026 10:50:00;01234567;Maria Teste;Área 1;Sim;Sim;Não;Belém/PA;Brasília/DF',
    '17/12/2026 09:15:00;01234567;Maria Teste;Área 1;Sim;Sim;Não;Brasília/DF;Belém/PA',
  ];
  const merged = combine(entries);
  assert.deepEqual(merged.rows, [[0, 'Sim', 'Sim', 'Não', 2, -1]]);
  assert.deepEqual(merged.form, { submissions: 4, withChoices: 3, joined: 0 });
  assert.deepEqual(combine(entries.reverse()).rows, merged.rows);
});
test('Identifica ambiguidades e não troca inscrição por semelhança de nome', () => {
  const line = '14/12/2026 09:10:00;9999;Joao Exemplo;Área 2;Sim;Sim;Não;;';
  assert.deepEqual(combine([line]).registrations, ['12345678']);
  assert.throws(
    () => combine([line], [...people, { inscricao: '99990000', area: 2, nome: 'João Exemplo' }]),
    /Linha 2/,
  );
  assert.throws(() => combine([line.replace('9999', '23456789')]), /alunos diferentes/);
  assert.throws(() => combine([line.replace('Joao Exemplo', 'Joao Exempl')]), /Linha 2/);
  assert.throws(() => combine([line.replace('14/12', '32/12')]), /data de envio/);
});
test('Relatório separa envios de alunos e não acumula as escolhas editadas no site', async (t) => {
  const { get, find, save } = await setup(t);
  const upload = {
    ...data,
    registrations: roster.map((x) => x[0]),
    rows: [rows[0], rows[1], [1, 'Sim', 'Não', 'Não', 2, 2]],
    form: { submissions: 6, withChoices: 3, joined: 2 },
  };
  assert.equal((await call('PUT', upload)).code, 200);
  const expected = { submissions: 6, withChoices: 3, joined: 2, chosen: 2, students: 3 };
  assert.deepEqual((await get()).form, expected);
  assert.equal((await find('23456789')).data.second, -1);
  const original = (await find('01234567')).data;
  const change = await save('01234567', original.version, 1, 2);
  assert.equal(change.code, 200);
  assert.equal((await save('01234567', change.data.version, 2, -1)).code, 200);
  assert.equal((await call('PUT', upload)).code, 200);
  const updated = await get();
  assert.equal(
    updated.rows.reduce((n, r) => n + r[6], 0),
    3,
  );
  assert.deepEqual(updated.form, expected);
  assert.ok(updated.rows.some((r) => r.join() === [0, 'Sim', 'Sim', 'Não', 2, -1, 1].join()));
  assert.equal((await call('PUT', { ...upload, form: { ...upload.form, joined: 3 } })).code, 400);
});

test('Seletor exige sessão, pesquisa nomes sem acento e retorna só nome, inscrição e área', async (t) => {
  const { cookie } = await setup(t);
  const search = (query) => call('PATCH', { action: 'search', query }, cookie);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    const candidates = [
      ...people,
      { ...people[0], subjudice: 'privado' },
      { nome: 'Maria Inativa', inscricao: '99999999', area: 1 },
    ];
    return { ok: true, json: async () => ({ total: candidates.length, data: candidates }) };
  });
  assert.equal((await call('PATCH', { action: 'search', query: 'Maria' })).code, 401);
  for (const term of ['', 'ma', '--  ', 'a'.repeat(121), 42, null])
    assert.equal((await search(term)).code, 400);
  assert.equal(calls, 0);
  const result = await search('  JOAO   exe ');
  assert.equal(result.code, 200);
  assert.deepEqual(result.data, {
    more: false,
    matches: [{ name: 'João Exemplo', registration: '12345678', area: 1 }],
  });
  assert.equal((await search('Maria')).data.matches.length, 1);
  assert.deepEqual((await search('01.234-567')).data.matches, [
    { name: 'Maria Teste', registration: '01234567', area: 0 },
  ]);
  assert.equal((await search('678')).data.matches.length, 2);
  assert.equal((await search('pessoa')).data.matches[0].registration, roster[2][0]);
  assert.deepEqual((await search('desconhecido')).data, { matches: [], more: false });
  assert.equal(calls, 1);
});

test('Nomes e inscrições só aparecem na consulta autenticada e respeitam as escolhas vigentes e os filtros', async (t) => {
  const { cookie, get, find, save, dir } = await setup(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [...people, people[0]], total: 4 }));
  const request = (filters = {}) => call('PATCH', { action: 'preferences', filters }, cookie);
  const query = { action: 'preferences' };
  assert.equal((await call('PATCH', query)).code, 401);
  assert.equal((await call('PATCH', query, cookie, 'cross-site')).code, 403);
  assert.doesNotMatch(JSON.stringify(await get()), /registration|Maria|01234567/);
  const first = { name: people[0].nome, registration: people[0].inscricao, area: 0, first: 0, second: 1 };
  const initial = await request();
  assert.equal(initial.code, 200);
  assert.equal(initial.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(initial.data, { students: [first], unmatched: 1 });
  assert.equal((await request({ cfp: ['Não'] })).data.students.length, 0);
  assert.deepEqual((await request({ area: catalog.areas[1] })).data, { students: [], unmatched: 0 });
  const edit = await find(first.registration);
  assert.equal((await save(first.registration, edit.data.version, 2, -1)).code, 200);
  const site = people[2];
  const fresh = await find(site.inscricao);
  assert.equal(
    (await save(site.inscricao, fresh.data.version, 1, 2, ['Estou na dúvida', 'Não', 'Sim'])).code,
    200,
  );
  const before = readFileSync(join(dir, 'choices.json'), 'utf8');
  const second = { name: site.nome, registration: site.inscricao, area: 1, first: 1, second: 2 };
  assert.deepEqual((await request()).data.students, [{ ...first, first: 2, second: -1 }, second]);
  assert.deepEqual((await request({ judicial: 'Não', cfp: ['Estou na dúvida'], end: 'Sim' })).data, {
    students: [second],
    unmatched: 0,
  });
  assert.equal(readFileSync(join(dir, 'choices.json'), 'utf8'), before);
});
