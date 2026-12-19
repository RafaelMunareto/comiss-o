// Run with Node 24 or later: node --test tests/lotacao.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import handler, { aggregate } from '../api/lotacao.js';
import { emptyFilters, participationGroups, summarize } from '../src/app/lotacao/model.ts';
import { guessColumns, importRows, readCsv } from '../src/app/lotacao/ingest.ts';

const catalog = {
  areas: ['Área 1 - Contábil-Financeira', 'Área 3 - Informática Forense'],
  units: ['Brasília/DF — INC (Instituto Nacional de Criminalística)', 'Brasília/DF — SETEC', 'Belém/PA — SETEC'],
};
const raw = [
  [0, 'Sim', 'Não', 'Não', 0, 1],
  [0, 'Sim', 'Não', 'Não', 0, 1],
  [1, 'Sim', 'Sim', 'Não', 1, 0],
  [1, 'Sim', 'Sim', 'Não', 1, 1],
  [1, 'Sim', 'Não', 'Não', -1, -1],
  [1, 'Estou na dúvida', 'Não', 'Não', 2, -1],
];
const data = { ...catalog, rows: aggregate(raw, catalog) };
test('Agrupa respostas sem expor identificadores', () => {
  assert.equal(data.rows.length, 5);
  assert.throws(() => aggregate([[...raw[0], 'nome']], catalog));
  assert.throws(() => aggregate([[1, 'Sim', 'Sim', 'Não', 42, -1]], catalog));
});
test('CFP mostra as recusas à parte e mantém Talvez e Não informado no cálculo', () => {
  const base = {
    ...catalog,
    rows: [
      [0, 'Não', 'Não', 'Não', -1, -1, 2],
      [0, 'Estou na dúvida', 'Não', 'Não', 1, 2, 3],
      [0, 'Não informado', 'Não', 'Não', 0, -1, 1],
      [0, 'Sim', 'Não', 'Não', 0, -1, 6],
      [0, 'Estou na dúvida', 'Sim', 'Não', 0, 1, 7],
      [1, 'Não', 'Não', 'Não', 0, 2, 4],
    ],
  };
  const filters = { ...emptyFilters, area: catalog.areas[0], judicial: 'Não', cfp: ['Não'] };
  const groups = participationGroups(base, filters);
  assert.equal(groups.total, 10);
  assert.equal(groups.excluded, 2);
  assert.deepEqual(Object.fromEntries(groups.counts), {
    Sim: 6,
    'Estou na dúvida': 3,
    'Não informado': 1,
  });
  const no = summarize(base, filters, 'both');
  assert.deepEqual([no.responses, no.withChoice, no.matched], [0, 0, 0]);
  const maybe = summarize(base, { ...filters, cfp: ['Estou na dúvida'] }, 'both');
  assert.deepEqual([maybe.responses, maybe.withChoice, maybe.matched], [3, 3, 3]);
  const combined = summarize(base, { ...filters, cfp: ['Não', 'Estou na dúvida'] }, 'both');
  assert.deepEqual([combined.responses, combined.matched, combined.count], [3, 3, 6]);
  assert.equal(summarize(base, { ...filters, cfp: [] }, 'both').responses, 10);
  const all = participationGroups(base, emptyFilters);
  assert.deepEqual([all.total, all.excluded], [17, 6]);
  assert.equal(summarize(base, emptyFilters, 'both').total, all.total);
});
test('Uma recusa com duas lotações não afeta percentuais, destinos, pares ou coincidências', () => {
  const mixed = {
    ...data,
    rows: [...data.rows, [1, 'Não', 'Sim', 'Não', 0, 1, 3], [0, 'Não', 'Não', 'Não', -1, -1, 2]],
  };
  for (const mode of ['first', 'second', 'both']) {
    assert.deepEqual(summarize(mixed, emptyFilters, mode), summarize(data, emptyFilters, mode));
  }
});
test('Mantém ausências separadas e conta destinos repetidos uma vez', () => {
  const both = summarize(data, emptyFilters, 'both');
  assert.equal(both.responses, 6);
  assert.equal(both.matched, 5);
  assert.equal(both.count, 8);
  assert.equal(both.repeated, 1);
  assert.equal(both.cities[0].count, 7);
  assert.equal(both.possiblePairs, 10);
  assert.equal(both.coincident, 6);
  const filtered = summarize(
    data,
    { ...emptyFilters, area: catalog.areas[1], judicial: 'Sim', type: 'INC' },
    'both',
  );
  assert.equal(filtered.count, 1);
  assert.equal(filtered.matched, 1);
  assert.equal(filtered.responses, 2);
  assert.equal(filtered.possiblePairs, 0);
  assert.equal(summarize(data, { ...emptyFilters, uf: 'PA' }, 'second').count, 0);
});
test('Confere a coincidência com o cruzamento exaustivo de pares, inclusive em ordem inversa', () => {
  for (const choice of ['first', 'second', 'both']) {
    for (const uf of ['', 'DF', 'PA']) {
      const stats = summarize(data, { ...emptyFilters, uf }, choice);
      const places = raw.map(
        (r) =>
          new Set(
            r
              .slice(4)
              .filter(
                (id, i) =>
                  id >= 0 &&
                  (!uf || catalog.units[id].includes('/' + uf)) &&
                  (choice === 'both' || i === Number(choice === 'second')),
              ),
          ),
      );
      let result = 0;
      places.forEach((a, index) =>
        places.slice(index + 1).forEach((b) => {
          if ([...a].some((id) => b.has(id))) result++;
        }),
      );
      assert.equal(result, stats.coincident);
    }
  }
});
test('Importação processa aspas, quebras e última inscrição, descartando campos pessoais', () => {
  const csv = readCsv(
    'Inscrição,Área,CFP,Sub judice,Final de fila,1ª opção,2ª opção,Obs\r\n' +
      '7,Área 1,Sim,Não,Não,,,\r\n7,Área 3,Sim,Sim,Não,Brasília/DF — INC,Belém/PA — SETEC,"a, b\n""c"""\r\n',
  );
  assert.deepEqual(importRows(csv, guessColumns(csv[0]), catalog), [[1, 'Sim', 'Sim', 'Não', 0, 2]]);
  csv[2][5] = 'Brasília/DF';
  assert.throws(() => importRows(csv, guessColumns(csv[0]), catalog), /ambígua/);
});
test('API exige autenticação própria, limita a sessão e separa a permissão de atualização', async () => {
  const password = randomBytes(24).toString('base64');
  process.env.LOTACAO_BASE = gzipSync(JSON.stringify({ ...catalog, rows: raw })).toString('base64');
  process.env.LOTACAO_PASS = password;
  process.env.LOTACAO_DATA_KEY = randomBytes(32).toString('base64');
  delete process.env.MONGODB_URI;
  delete process.env.LOTACAO_UPDATE_KEY;
  async function call(method, body, cookie = '') {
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
    await handler({ method, body, headers: { 'content-type': 'application/json', cookie } }, res);
    return res;
  }
  assert.equal((await call('GET')).code, 401);
  assert.equal((await call('POST', { password: 'erro' })).code, 401);
  const login = await call('POST', { password });
  assert.equal(login.code, 200);
  const cookie = login.headers['Set-Cookie'];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Max-Age=28800/);
  assert.deepEqual((await call('GET', null, cookie)).data.rows, data.rows);
  assert.equal((await call('PUT', { password, rows: raw }, cookie)).code, 401);
  assert.equal((await call('DELETE')).code, 204);
});
