import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { brasiliaDetails, findChoices, importState, saveChoices } from '../api/_utils/lotacaoChoices.js';
import {
  cityMarkers,
  districtStudents,
  filterStudents,
  groupCities,
  totals,
} from '../src/app/lotacao/brasilia.ts';

const catalog = {
  areas: [
    'Área 19 - Genética Forense',
    'Área 22 - Meio Ambiente',
    'Área 21 - Antropologia Forense',
    'Área 12 - Medicina Legal',
    'Área 20 - Engenharia Ambiental',
    'Área 120 - Outra',
  ],
  units: [
    'Brasília/DF — INC (Instituto Nacional de Criminalística)',
    'Goiânia/GO — SETEC',
    'Brasília/DF — SETEC',
    'Juazeiro/BA — NUTEC',
    'Juazeiro do Norte/CE — NUTEC',
  ],
};
const student = (area, name, first = -1, second = -1, cfp = 'Sim') => ({
  area,
  name,
  first,
  second,
  cfp,
  judicial: 'Não',
});

test('A consulta lê o último par de escolhas por pessoa, sem enviar inscrições e sem alterar a base', async (t) => {
  delete process.env.VERCEL;
  process.env.LOTACAO_LOCAL_DIR = 'test';
  process.env.LOTACAO_DATA_KEY = randomBytes(32).toString('base64');
  const roster = [3, 2, 1, 0, 4, 5, 3, 2].map((area, i) => [String(i + 1).padStart(8, '0'), area]);
  const records = roster.map(([inscricao], i) => ({ inscricao, nome: 'Exemplo ' + i }));
  records.push(records[0]);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ total: records.length, data: records }));
  const entries = roster
    .slice(0, 6)
    .map(([, area], i) => [area, i === 1 ? 'Não' : 'Sim', 'Não', 'Sim', -1, -1]);
  const state = importState(
    entries,
    roster.slice(0, 6).map(([id]) => id),
    undefined,
    roster,
    catalog,
  );
  function update(i, first, second) {
    const registration = roster[i][0];
    const { version } = findChoices(state, registration, catalog);
    assert.equal(
      saveChoices(state, { registration, version, first, second, profile: ['Sim', 'Não', 'Não'] }, catalog),
      'saved',
    );
  }
  update(0, 2, 1);
  update(0, 1, 0);
  update(6, 2, 3);
  const before = structuredClone(state);
  const result = await brasiliaDetails(state, catalog);
  assert.deepEqual(state, before);
  assert.doesNotMatch(JSON.stringify(result), /registration|inscri|\d{8}|degrees|version|Exemplo [257]/);
  const expected = [
    student(3, 'Exemplo 0', 1, 0),
    student(2, 'Exemplo 1', -1, -1, 'Não'),
    student(0, 'Exemplo 3'),
    student(4, 'Exemplo 4'),
    student(3, 'Exemplo 6', 2, 3),
  ];
  assert.deepEqual(result.students, expected);
  const key = Object.keys(state.people)[0];
  state.areas[key] = 1;
  const unmatched = await brasiliaDetails(state, catalog);
  assert.equal(unmatched.students[0].name, null);
  assert.equal(unmatched.students.length, expected.length);
});

test('Resumo por área e mapa combinam INC e SETEC, a tabela mantém quem recusou o CFP', () => {
  const students = districtStudents(catalog, [
    student(2, 'Teste C', 2, 0),
    student(3, 'Zeta', 1, 2, 'Estou na dúvida'),
    student(0, 'Teste B', 2, 1, 'Não'),
    student(0, 'Teste A', 0, 3),
    student(4, 'Sem escolha'),
    student(3, 'Ágata Exemplo', 0, 1),
    student(1, 'Área indevida', 2),
    student(5, 'Prefixo parecido', 2),
  ]);
  assert.deepEqual(
    students.map((s) => s.area.code),
    [12, 12, 19, 19, 20, 21],
  );
  assert.equal(students[0].name, 'Ágata Exemplo');
  assert.deepEqual(totals(students), { total: 5, capital: 3, outside: 1, empty: 1, secondOnly: 0 });
  assert.deepEqual(totals(filterStudents(students, '12', '', '')), {
    total: 2,
    capital: 1,
    outside: 1,
    empty: 0,
    secondOnly: 0,
  });
  const summarize = (students, mode) => groupCities(students, mode).map((c) => [c.label, c.students.length]);
  assert.deepEqual(summarize(students, 'first'), [
    ['Brasília/DF', 3],
    ['Goiânia/GO', 1],
  ]);
  assert.deepEqual(summarize(students, 'second'), [
    ['Brasília/DF', 2],
    ['Goiânia/GO', 1],
    ['Juazeiro/BA', 1],
  ]);
  const outside = filterStudents(students, '12', 'outside', 'ZETA');
  assert.deepEqual(summarize(outside, 'second'), [['Brasília/DF', 1]]);
  assert.equal(filterStudents(students, '', 'empty', '').length, 1);
  assert.equal(filterStudents(students, '12', 'capital', ' exEmplo agata ')[0].name, 'Ágata Exemplo');
  assert.equal(filterStudents(students, '19', 'outside', '').length, 0);
});

test('Uma opção secundária isolada não vira primeira opção nem resposta em branco', () => {
  const students = districtStudents(catalog, [student(4, 'Teste', -1, 0)]);
  assert.equal(totals(students).empty, 0);
  assert.equal(groupCities(students, 'first').length, 0);
  assert.equal(groupCities(students, 'second')[0].label, 'Brasília/DF');
});

test('Cidades próximas têm marcadores separados e os dois Juazeiros continuam distintos', () => {
  const students = districtStudents(
    catalog,
    catalog.units.map((_, i) => student(3, 'Teste', i)),
  );
  const cities = groupCities(students, 'first');
  assert.equal(cities.length, 4);
  for (const width of [270, 320, 560]) {
    const markers = cityMarkers(cities, width);
    assert.equal(markers.length, 4);
    for (const [i, a] of markers.entries()) {
      for (const b of markers.slice(i + 1)) assert.ok((Math.hypot(a.x - b.x, a.y - b.y) * width) / 640 >= 34);
    }
  }
});
