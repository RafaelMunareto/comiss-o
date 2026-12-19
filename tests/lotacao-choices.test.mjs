import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import handler from '../api/lotacao.js';
import { guessColumns, prepareImport, prepareRoster, readCsv } from '../src/app/lotacao/ingest.ts';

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
async function call(method, body, cookie = '', site = 'same-origin') {
  const req = {
    method,
    body,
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
