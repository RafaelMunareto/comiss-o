import assert from 'node:assert/strict';
import test from 'node:test';
import { excelPercent, excelSheet } from '../src/app/lotacao/excel.ts';
import { coverageByArea, coverageByUnit, coverageWorkbook } from '../src/app/lotacao/coverageExcel.ts';
import { redistribute, simulate } from '../src/app/lotacao/coverage.ts';
import { emptyFilters } from '../src/app/lotacao/model.ts';

test('Excel mantém identificadores e entradas do usuário como texto e percentuais como números', () => {
  const rows = Array.from({ length: 21 }, () => ['=1+1', '00123456', 3, excelPercent(2, 3)]);
  const sheet = excelSheet({ name: 'Alunos', headers: ['Nome', 'Inscrição', 'Vagas', 'Cobertura'], rows });
  assert.equal(sheet.data.length, 22);
  assert.deepEqual(sheet.autoFilter, { from: { row: 1, column: 1 }, to: { row: 22, column: 4 } });
  assert.equal(sheet.stickyRowsCount, 1);
  const [name, registration, seats, pct] = sheet.data[1];
  assert.equal(name.type, String);
  assert.equal(name.value, '=1+1');
  assert.equal(registration.type, String);
  assert.equal(registration.value, '00123456');
  assert.equal(seats.type, Number);
  assert.equal(pct.type, Number);
  assert.equal(pct.value, 2 / 3);
  assert.equal(pct.format, '0.0%');
  assert.equal(excelPercent(0, 0), '—');
});

test('Excel de cobertura mantém o recorte por unidade e separa vagas gerais e da área', () => {
  const base = {
    units: ['Brasília/DF — INC', 'Goiânia/GO — SETEC'],
    areas: ['Área 12 - Medicina Legal', 'Área 19 - Genética Forense'],
    rows: [
      [0, 'Sim', 'Não', 'Não', 0, 1, 3],
      [1, 'Não', 'Não', 'Não', 0, 1, 2],
    ],
  };
  const offers = { '0/0': 1, '0/-1': 1, '1/0': 1 };
  const selected = simulate(base, { ...emptyFilters, area: base.areas[0] }, offers, true);
  const units = coverageByUnit([selected.destinations[0]], base.areas[0]);
  assert.equal(units.rows.length, 1);
  assert.equal(units.rows[0].length, units.headers.length);
  assert.deepEqual(units.rows[0], [
    'Brasília/DF · INC',
    base.areas[0],
    1,
    1,
    2,
    3,
    2,
    0,
    2,
    { percentage: 2 / 3 },
    0,
    0,
  ]);
  const general = simulate(base, emptyFilters, offers, true);
  const all = coverageByUnit(general.destinations, '');
  assert.equal(all.rows[1].length, all.headers.length);
  const areas = coverageByArea(general);
  assert.deepEqual(areas.rows[0], [base.areas[0], 3, 2, 2, 1, 3, { percentage: 1 }, 0]);
  assert.deepEqual(areas.rows[1], [base.areas[1], 0, 0, 0, 0, 0, '—', 0]);
});

test('Excel do cenário identifica os filtros e separa o resultado da oferta completa', () => {
  const base = {
    snapshot: '20/12/2026',
    units: ['Brasília/DF — INC', 'Goiânia/GO — SETEC'],
    areas: ['Área 12 - Medicina Legal'],
    rows: [[0, 'Sim', 'Não', 'Não', 0, 1, 4]],
  };
  const scenario = { example: true, offers: { '0/0': 2, '1/-1': 3 } };
  const filters = { ...emptyFilters, uf: 'DF', cfp: ['Sim'] };
  const result = simulate(base, filters, scenario.offers, false);
  const { moves } = redistribute(scenario.offers, result);
  const sheets = coverageWorkbook(base, filters, false, 'B', scenario, result, moves);
  const [summary, units, areas, plan] = sheets;
  assert.equal(sheets.length, 5);
  for (const { rows, headers } of sheets) assert.ok(rows.every((row) => row.length === headers.length));
  const values = Object.fromEntries(summary.headers.map((key, i) => [key, summary.rows[0][i]]));
  assert.equal(values.Cenário, 'B (exemplo)');
  assert.equal(values.CFP, 'Sim');
  assert.equal(values.UF, 'DF');
  assert.equal(values.Vagas, 2);
  assert.deepEqual(values.Cobertura, { percentage: 0.5 });
  assert.equal(units.rows.length, 1);
  assert.equal(areas.rows.length, 1);
  assert.equal(plan.rows.length, 2);
  assert.equal(plan.rows[1][1], 3);
});
