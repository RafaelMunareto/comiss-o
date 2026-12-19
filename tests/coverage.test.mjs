import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyFilters } from '../src/app/lotacao/model.ts';
import {
  simulate,
  areaSeats,
  clearAreaSeats,
  setSeats,
  redistribute,
  completePlan,
  shared,
  slotKey,
  planMatrix,
  importMatrix,
  report,
} from '../src/app/lotacao/coverage.ts';

const catalog = {
  units: ['Brasília/DF — INC', 'Belém/PA — SETEC', 'Macapá/AP — SETEC'],
  areas: ['Área 1 - A', 'Área 2 - B'],
  snapshot: 'hoje',
};
const row = (area, first, second, n = 1, judicial = 'Não') => [area, 'Sim', judicial, 'Não', first, second, n];
const run = (rows, offers, second = true, filters = {}) =>
  simulate({ ...catalog, rows }, { ...emptyFilters, ...filters }, offers, second);

test('A simulação e o relatório respeitam os grupos de participação no CFP', () => {
  const rows = [
    row(0, 0, -1, 5),
    [0, 'Não', 'Não', 'Não', -1, -1, 2],
    [0, 'Não', 'Não', 'Não', 2, 1, 3],
    [0, 'Estou na dúvida', 'Não', 'Não', 0, 1, 4],
  ];
  const offers = { '0/0': 2, '1/0': 1 };
  const no = run(rows, offers, true, { cfp: ['Não'] });
  assert.deepEqual([no.responses, no.interested, no.unused], [0, 0, 3]);
  const filters = { ...emptyFilters, cfp: ['Sim', 'Estou na dúvida'] };
  const combined = run(rows, offers, true, filters);
  assert.deepEqual([combined.responses, combined.interested, combined.covered], [9, 9, 3]);
  assert.equal(report(combined, filters, true, catalog)[3][2], 'Sim + Talvez');
  assert.equal(run(rows, offers, true, { cfp: ['Estou na dúvida'] }).interested, 4);
  const all = run(rows, { ...offers, '2/0': 3 });
  assert.deepEqual([all.responses, all.interested, all.covered, all.unused], [9, 9, 3, 3]);
  assert.equal(all.destinations[2].interested, 0);
  assert.equal(all.suggested, 6);
  assert.equal(report(all, emptyFilters, true, catalog)[3][2], 'Todos exceto “Não”');
  assert.equal(report(all, emptyFilters, true, catalog)[6][0], 9);
});

test('Redistribui uma primeira escolha quando a segunda libera lugar para quem não tem alternativa', () => {
  const rows = [row(0, 0, 1), row(0, 0, -1)];
  const offers = { '0/-1': 1, '1/-1': 1 };
  const r = run(rows, offers);
  assert.deepEqual([r.covered, r.first, r.second, r.unused], [2, 1, 1, 0]);
  assert.equal(run(rows, offers, false).covered, 1);
});
test('Preserva primeiras opções em empate, não duplica alunos e identifica ausência de preferência', () => {
  const rows = [row(0, 0, 1, 2), row(0, 1, 0), row(1, 1, 1), row(1, -1, -1, 5)];
  const result = run(rows, { '0/-1': 2, '1/-1': 3 });
  assert.deepEqual(
    [result.responses, result.interested, result.first, result.second, result.unused],
    [9, 4, 4, 0, 1],
  );
  assert.equal(result.destinations[1].interested, 4);
  assert.equal(run([row(1, -1, -1)], {}).interested, 0);
});
test('Combina vagas gerais e reservadas sem transferir saldos de uma área para outra', () => {
  const rows = [row(1, 0, -1, 3), row(0, 0, -1, 2)];
  const r = run(rows, { '0/0': 5, '0/-1': 1 });
  assert.deepEqual([r.available, r.covered, r.unassigned, r.unused, r.suggested], [6, 3, 2, 3, 2]);
  assert.deepEqual(
    r.areas.map((a) => a.covered),
    [2, 1],
  );
  const filled = completePlan({ '0/0': 5, '0/-1': 1 }, r);
  assert.equal(filled['0/1'], 2);
  assert.equal(run(rows, filled).covered, 5);
});
test('Distribui por área, consolida as vagas e zera somente a especialidade selecionada', () => {
  const rows = [row(0, 0, 1, 3), row(1, 0, -1, 2)];
  let plan = setSeats({}, 0, 0, 2);
  plan = setSeats(plan, 1, 0, 1);
  plan = setSeats(plan, 0, 1, 2);
  assert.equal(areaSeats(plan, 0), 3);
  assert.equal(areaSeats(plan, 1), 2);
  assert.equal(run(rows, plan).covered, 5);
  const filtered = run(rows, plan, true, { area: catalog.areas[0] });
  assert.deepEqual([filtered.covered, filtered.available, filtered.excludedSeats], [3, 3, 2]);
  const cleared = clearAreaSeats(setSeats(plan, 0, shared, 1), 0);
  assert.equal(areaSeats(cleared, 0), 0);
  assert.equal(areaSeats(cleared, 1), 2);
  assert.equal(areaSeats(cleared, shared), 1);
  assert.equal(run(rows, cleared).covered, 3);
  assert.equal(areaSeats(plan, 0), 3);
});

test('O filtro de destinos não elimina alunos do denominador, o de perfil restringe a população', () => {
  const rows = [row(0, 0, 1), row(0, 0, 0, 3), row(1, 0, 1), row(0, 1, 0, 5, 'Sim')];
  const offers = { '0/-1': 4, '1/1': 1, '1/0': 2 };
  const r = run(rows, offers, true, { area: catalog.areas[0], judicial: 'Não', uf: 'PA' });
  assert.deepEqual(
    [r.interested, r.outside, r.covered, r.second, r.unassigned, r.available, r.excludedSeats],
    [4, 3, 1, 1, 3, 2, 5],
  );
  assert.equal(run(rows, offers, false, { area: catalog.areas[0], judicial: 'Não', uf: 'PA' }).covered, 0);
  assert.ok(report(r, emptyFilters, true, catalog).length > 8);
});
test('Importação confere os nomes, preserva áreas e rejeita duplicidades, frações e vagas negativas', () => {
  const plan = { '1/0': 7, '0/-1': 2, '0/1': 3 };
  const csv = planMatrix(catalog, plan)
    .map((r) => r.join(';'))
    .join('\r\n');
  assert.deepEqual(importMatrix('\ufeff' + csv, catalog), plan);
  for (const value of ['-1', '0.3', 'erro'])
    assert.throws(() => importMatrix(csv.replace(';7;', ';' + value + ';'), catalog));
  assert.throws(() => importMatrix(csv + '\n' + csv.split('\n')[1], catalog));
  assert.throws(() => importMatrix(csv.replace('Brasília', 'desconhecida'), catalog));
});

// Enumerate assignments for small synthetic cases independently of the flow solver.
function exhaustive(rows, offers, second) {
  let best = [0, 0];
  function next(index, covered, first) {
    if (index === rows.length) {
      if (covered > best[0] || (covered === best[0] && first > best[1])) best = [covered, first];
      return;
    }
    const [area, , , , a, b] = rows[index];
    next(index + 1, covered, first);
    for (const unit of new Set(second ? [a, b] : [a])) {
      if (unit < 0) continue;
      for (const key of [slotKey(unit, shared), slotKey(unit, area)]) {
        if (!offers[key]) continue;
        offers[key]--;
        next(index + 1, covered + 1, first + Number(unit === a));
        offers[key]++;
      }
    }
  }
  next(0, 0, 0);
  return best;
}
test('Confere cobertura máxima, desempate e sugestão em 200 cenários pequenos', () => {
  let seed = 3;
  const random = (n) => {
    seed = (seed * 16807) % 2147483647;
    return seed % n;
  };
  for (let i = 0; i < 200; i++) {
    const rows = Array.from({ length: 5 }, () => row(random(2), random(4) - 1, random(4) - 1));
    const offers = {};
    for (let j = 0; j < 5; j++) offers[slotKey(random(3), random(3) - 1)] = random(2) + 1;
    const second = !!random(2);
    const result = run(rows, offers, second);
    assert.deepEqual([result.covered, result.first], exhaustive(rows, { ...offers }, second));
    assert.equal(run(rows, completePlan(offers, result), second).covered, result.eligible);
    const transfer = redistribute(offers, result);
    const adjusted = run(rows, transfer.offers, second);
    assert.equal(adjusted.covered, result.covered + transfer.moved);
    assert.equal(adjusted.available, result.available);
    assert.equal(result.covered + result.unused, result.available);
    assert.equal(result.first + result.second, result.covered);
  }
});

test('Remanejamento preserva o total e mantém as especialidades das vagas ociosas', () => {
  const rows = [row(0, 1, 1, 3), row(1, 2, 2, 3)];
  const offers = { '0/0': 4, '0/-1': 1, '2/1': 1 };
  const result = run(rows, offers);
  const next = redistribute(offers, result);
  assert.equal(next.moved, 4);
  assert.deepEqual(next.offers, { '0/0': 1, '1/0': 3, '2/-1': 1, '2/1': 1 });
  const changed = run(rows, next.offers);
  assert.equal(changed.available, result.available);
  assert.equal(changed.covered, result.covered + next.moved);
});
