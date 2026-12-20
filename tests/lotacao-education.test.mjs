import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  educationDetails,
  educationSummary,
  findChoices,
  importState,
  saveChoices,
  visibleRows,
} from '../api/_utils/lotacaoChoices.js';

process.env.LOTACAO_DATA_KEY = randomBytes(32).toString('base64');
const catalog = { areas: ['Área 2 - Outra', 'Área 22 - Meio Ambiente'], units: ['A', 'B'] };
const ids = ['00000001', '00000002', '00000003', '00000004', '00000005'];
const roster = ids.map((id, i) => [id, i === 0 ? 0 : 1]);
const rows = [
  [0, 'Sim', 'Não', 'Não', 1, 0],
  [1, 'Sim', 'Sim', 'Não', 0, 1],
  [1, 'Estou na dúvida', 'Não', 'Não', -1, -1],
  [1, 'Não', 'Não', 'Não', 1, -1],
];
function load(previous, entries = rows) {
  return importState(entries, ids.slice(0, entries.length), previous, roster, catalog);
}
const find = (state, i) => findChoices(state, ids[i], catalog);
function save(state, i, changes) {
  const { version, first, second } = find(state, i);
  return saveChoices(state, { registration: ids[i], version, first, second, ...changes }, catalog);
}

test('Apenas a Área 22 aceita formações e os dados antigos continuam editáveis', () => {
  const state = load();
  delete state.degrees;
  assert.equal(find(state, 0).degrees, undefined);
  assert.equal(save(state, 0, { degrees: ['Geologia'], area: 1 }), 'degrees');
  assert.deepEqual(find(state, 1).degrees, []);
  for (const degrees of ['Geologia', [' '], ['Geologia', 'geologia'], [null], ['X'.repeat(101)], ['<html>']])
    assert.equal(save(state, 1, { degrees }), 'degrees');
  const original = find(state, 1);
  assert.equal(save(state, 1, { first: 1, second: -1 }), 'requiredDegree');
  assert.equal(save(state, 1, { degrees: ['Engenharia Ambiental', 'Geologia'] }), 'saved');
  assert.deepEqual(visibleRows(state), rows);
  assert.equal(save(state, 1, { version: original.version, degrees: [] }), 'conflict');
  assert.equal(save(state, 1, { first: 1, second: 0 }), 'saved');
  const imported = load(state);
  assert.deepEqual(find(imported, 1).degrees, ['Engenharia Ambiental', 'Geologia']);
  assert.deepEqual(visibleRows(imported)[1], [1, 'Sim', 'Sim', 'Não', 1, 0]);
  assert.equal(save(imported, 1, { degrees: [] }), 'requiredDegree');
  assert.deepEqual(find(imported, 1).degrees, ['Engenharia Ambiental', 'Geologia']);
});

test('Formação sem lotação não substitui escolhas futuras nem duplica o aluno', () => {
  const state = load();
  assert.equal(save(state, 2, { degrees: ['Geologia'] }), 'saved');
  assert.equal(save(state, 4, { degrees: ['Geologia'] }), 'profile');
  const profile = ['Sim', 'Não', 'Não'];
  assert.equal(save(state, 4, { profile, degrees: [] }), 'requiredDegree');
  assert.equal(save(state, 4, { first: 1, profile }), 'requiredDegree');
  assert.equal(save(state, 4, { profile, degrees: ['Geologia'] }), 'saved');
  assert.equal(visibleRows(state).length, 5);
  const imported = load(state, [
    ...rows.slice(0, 2),
    [1, 'Sim', 'Não', 'Não', 0, -1],
    rows[3],
    [1, ...profile, 1, 0],
  ]);
  assert.equal(visibleRows(imported).length, 5);
  assert.equal(find(imported, 2).first, 0);
  assert.equal(find(imported, 4).first, 1);
  assert.deepEqual(find(imported, 4).degrees, ['Geologia']);
  assert.equal(save(imported, 4, { first: -1, second: -1, degrees: ['Ecologia'] }), 'units');
});

test('A aba identifica só os participantes da Área 22 e preserva as pendências sem expor o perfil', async (t) => {
  delete process.env.VERCEL;
  process.env.LOTACAO_LOCAL_DIR = 'test';
  const candidates = ids.map((inscricao, i) => ({ inscricao, nome: 'Teste ' + i, email: 'privado' }));
  candidates.push(candidates[1]);
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ total: candidates.length, data: candidates }),
  );
  const state = load();
  assert.equal(save(state, 1, { degrees: ['Geologia', 'Curso livre'] }), 'saved');
  const { students, unmatched } = await educationDetails(state, catalog);
  assert.equal(unmatched, 0);
  assert.deepEqual(students, [
    { name: 'Teste 1', registration: ids[1], first: 0, second: 1, degrees: ['Geologia', 'Curso livre'] },
    { name: 'Teste 2', registration: ids[2], first: -1, second: -1, degrees: [] },
  ]);
  assert.equal(
    save(state, 4, { profile: ['Sim', 'Sim', 'Não'], first: 0, degrees: ['Engenharia Ambiental'] }),
    'saved',
  );
  assert.equal((await educationDetails(state, catalog)).students.length, 3);
});

test('Resumo conta cada aluno uma vez, exclui recusas ao CFP e agrupa cursos livres', () => {
  const state = load();
  assert.equal(save(state, 1, { degrees: ['geologia', 'Teste Livre', 'Outro Curso'] }), 'saved');
  assert.equal(save(state, 2, { degrees: ['Geologia'] }), 'saved');
  assert.equal(save(state, 3, { degrees: ['Ecologia'] }), 'saved');
  const result = educationSummary(state, catalog);
  assert.deepEqual([result.area, result.total, result.informed], [1, 2, 2]);
  assert.deepEqual(result.counts, [
    ['Geologia', 2],
    ['Outras formações', 1],
  ]);
  assert.doesNotMatch(JSON.stringify(result), /Teste Livre|Outro Curso|00000001/);
  assert.equal(find(state, 1).degrees[1], 'Teste Livre');
  assert.deepEqual(visibleRows(state), rows);
});
