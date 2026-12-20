import {
  cfpLabel,
  countsForAllocation,
  inDestination,
  label,
  normalize,
  parsePlace,
  percent,
  profileMatches,
} from './model.ts';
import type { Base, Filters } from './model.ts';
import { readCsv } from './ingest.ts';

export const shared = -1;
export const slotKey = (unit: number, area: number) => unit + '/' + area;
export type Plan = Record<string, number>;
export type Scenario = { offers: Plan; example: boolean };
export function areaSeats(offers: Plan, area: number) {
  return Object.entries(offers).reduce((sum, [key, n]) => sum + (key.endsWith('/' + area) ? n : 0), 0);
}

export function clearAreaSeats(offers: Plan, area: number): Plan {
  return Object.fromEntries(Object.entries(offers).filter(([key]) => !key.endsWith('/' + area)));
}

export function setSeats(offers: Plan, unit: number, area: number, seats: number) {
  if (!Number.isInteger(seats) || seats < 0 || seats > 99999) throw Error('Quantidade inválida.');
  const updated = { ...offers };
  const key = slotKey(unit, area);
  if (seats) updated[key] = seats;
  else delete updated[key];
  return updated;
}

type Edge = { from: number; to: number; capacity: number; cost: number; reverse: number };

// Capacitated matching with residual edges. A reassignment can free a first
// choice for a person with no alternative. Each augmentation uses the least
// additional number of second choices, including the cost of undoing matches.
class Network {
  graph: Edge[][] = [[], []];
  source = 0;
  sink = 1;
  node() {
    return this.graph.push([]) - 1;
  }
  link(from: number, to: number, capacity: number, cost = 0) {
    const forward = { from, to, capacity, cost, reverse: this.graph[to].length };
    const back = { from: to, to: from, capacity: 0, cost: -cost, reverse: this.graph[from].length };
    this.graph[from].push(forward);
    this.graph[to].push(back);
    return forward;
  }
  used(edge: Edge) {
    return this.graph[edge.to][edge.reverse].capacity;
  }
  solve() {
    for (;;) {
      const distance = this.graph.map(() => Infinity);
      const previous: (Edge | undefined)[] = [];
      const queue = [this.source];
      const pending = new Set(queue);
      distance[this.source] = 0;
      for (let i = 0; i < queue.length; i++) {
        const node = queue[i];
        pending.delete(node);
        if (node === this.sink) continue;
        for (const edge of this.graph[node]) {
          const next = distance[node] + edge.cost;
          if (edge.capacity === 0 || distance[edge.to] <= next) continue;
          previous[edge.to] = edge;
          distance[edge.to] = next;
          if (!pending.has(edge.to)) {
            pending.add(edge.to);
            queue.push(edge.to);
          }
        }
      }
      if (!previous[this.sink]) return;
      const path: Edge[] = [];
      for (let v = this.sink; v !== this.source; v = previous[v]!.from) path.push(previous[v]!);
      const amount = Math.min(...path.map((e) => e.capacity));
      for (const edge of path) {
        edge.capacity -= amount;
        this.graph[edge.to][edge.reverse].capacity += amount;
      }
    }
  }
}

const totals = () => ({ interested: 0, first: 0, second: 0, covered: 0, suggested: 0 });
export function simulate(base: Base, filters: Filters, offers: Plan, allowSecond: boolean) {
  const network = new Network();
  const areas = base.areas.map((name, id) => ({ ...totals(), id, name, reserved: 0, responses: 0 }));
  const visibleAreas = areas.filter((a) => !filters.area || a.name === filters.area);
  const places = base.units.map((name, id) => ({
    ...parsePlace(name, id),
    ...totals(),
    available: 0,
    reserved: 0,
    firstDemand: 0,
    secondDemand: 0,
    byArea: areas.map(() => ({ ...totals(), reserved: 0 })),
  }));
  const destinations = places.filter((u) => inDestination(u, filters));
  const ids = new Set(destinations.map((u) => u.id));
  const slots = new Map<string, number>();
  const capacityEdges: { unit: number; area: number; edge: Edge }[] = [];
  let available = 0;
  for (const u of destinations) {
    for (const area of [shared, ...visibleAreas.map((a) => a.id)]) {
      const key = slotKey(u.id, area);
      const n = offers[key] ?? 0;
      if (!n) continue;
      const slot = network.node();
      slots.set(key, slot);
      capacityEdges.push({ unit: u.id, area, edge: network.link(slot, network.sink, n) });
      available += n;
      u.available += n;
      if (area !== shared) {
        u.reserved += n;
        areas[area].reserved += n;
        u.byArea[area].reserved += n;
      }
    }
  }
  const result = {
    ...totals(),
    available,
    responses: 0,
    outside: 0,
    idle: [] as { unit: number; area: number; n: number }[],
    eligible: 0,
    destinations,
    areas: visibleAreas,
    unassigned: 0,
    unused: 0,
    excludedSeats: Object.values(offers).reduce((a, b) => a + b, 0) - available,
  };
  const groups: {
    source: Edge;
    area: number;
    preferred: number;
    choices: { edge: Edge; unit: number; second: boolean }[];
  }[] = [];
  for (const row of base.rows) {
    if (!profileMatches(base, filters, row)) continue;
    const [area, , , , a, b, n] = row;
    result.responses += n;
    areas[area].responses += n;
    if (a < 0 && b < 0) continue;
    result.interested += n;
    areas[area].interested += n;
    const first = ids.has(a);
    const second = b !== a && ids.has(b);

    if (!first && !second) result.outside += n;
    if (!first && !(allowSecond && second)) continue;
    result.eligible += n;
    const node = network.node();
    const source = network.link(network.source, node, n);
    const choices: { edge: Edge; unit: number; second: boolean }[] = [];
    for (const [unit, isSecond] of [
      [a, false],
      [b, true],
    ] as const) {
      if (isSecond ? !allowSecond || !second : !first) continue;
      const dest = places[unit];
      dest.interested += n;
      dest.byArea[area].interested += n;
      if (isSecond) dest.secondDemand += n;
      else dest.firstDemand += n;
      for (const restriction of [area, shared]) {
        const slot = slots.get(slotKey(unit, restriction));
        if (slot !== undefined)
          choices.push({ edge: network.link(node, slot, n, isSecond ? 1 : 0), unit, second: isSecond });
      }
    }
    groups.push({ source, area, preferred: first ? a : b, choices });
  }
  network.solve();
  for (const group of groups) {
    const { area, preferred, source, choices } = group;
    for (const { edge, unit, second } of choices) {
      const n = network.used(edge);
      for (const item of [result, places[unit], areas[area], places[unit].byArea[area]]) {
        item[second ? 'second' : 'first'] += n;
        item.covered += n;
      }
    }
    // Count each unmet response once, at its highest admissible choice.
    for (const item of [result, places[preferred], areas[area], places[preferred].byArea[area]]) {
      item.suggested += source.capacity;
    }
  }
  for (const { unit, area, edge } of capacityEdges) {
    if (edge.capacity > 0) result.idle.push({ unit, area, n: edge.capacity });
  }
  result.unassigned = result.interested - result.covered;
  result.unused = available - result.covered;
  return result;
}
export type Simulation = ReturnType<typeof simulate>;

export function completePlan(offers: Plan, simulation: Simulation) {
  const next = { ...offers };
  for (const u of simulation.destinations) {
    for (const area of simulation.areas) {
      const key = slotKey(u.id, area.id);
      const extra = u.byArea[area.id].suggested;
      if (extra) next[key] = (next[key] ?? 0) + extra;
    }
  }
  return next;
}

// Move only unused seats. Try specialized seats before unrestricted ones
// and keep their original eligibility. No previously feasible match is lost.
export function redistribute(offers: Plan, simulation: Simulation) {
  const next = { ...offers };
  const moves: { from: string; to: string; area: string; n: number }[] = [];
  const needs = simulation.destinations
    .flatMap((u) =>
      simulation.areas.map((a) => ({
        unit: u,
        area: a,
        missing: u.byArea[a.id].suggested,
      })),
    )
    .filter((item) => item.missing)
    .sort((a, b) => b.missing - a.missing);
  let moved = 0;
  const idle = [...simulation.idle].sort((a, b) => Number(a.area === shared) - Number(b.area === shared));
  for (const seat of idle) {
    let left = seat.n;
    const from = slotKey(seat.unit, seat.area);
    for (const need of needs) {
      if (!left) break;
      if (!need.missing || (seat.area !== shared && need.area.id !== seat.area)) continue;
      const n = Math.min(need.missing, left);
      const to = slotKey(need.unit.id, seat.area);
      next[from] -= n;
      if (!next[from]) delete next[from];
      next[to] = (next[to] ?? 0) + n;
      need.missing -= n;
      left -= n;
      moved += n;
      const origin = simulation.destinations.find((u) => u.id === seat.unit)!;
      moves.push({
        from: label(origin),
        to: label(need.unit),
        area: seat.area === shared ? 'Geral' : need.area.name,
        n,
      });
    }
  }
  return { offers: next, moved, moves };
}

export const matrixHeaders = (base: Base) => ['Unidade', 'Gerais', ...base.areas];
export function planMatrix(base: Base, offers: Plan) {
  return [
    matrixHeaders(base),
    ...base.units.map((u, id) => [
      label(parsePlace(u, id)),
      ...[shared, ...base.areas.map((_, i) => i)].map((a) => offers[slotKey(id, a)] ?? 0),
    ]),
  ];
}

export function importMatrix(text: string, base: Base): Plan {
  const [header, ...rows] = readCsv(text, 2);
  const names = matrixHeaders(base).map(normalize);
  const cols = header.map((h) => names.indexOf(normalize(h)));
  if (cols[0] !== 0 || cols.includes(-1) || new Set(cols).size !== cols.length)
    throw Error('Confira as colunas do modelo. Use Unidade, Gerais e as áreas desejadas, sem repetições.');
  const labels = base.units.map((u, i) => normalize(label(parsePlace(u, i))));
  const plan: Plan = {};
  const seen = new Set<number>();
  rows.forEach((row, i) => {
    const unit = labels.indexOf(normalize(row[0]));
    if (unit < 0 || seen.has(unit) || row.length !== header.length)
      throw Error('Linha ' + (i + 2) + ' com unidade desconhecida, repetida ou número de colunas incorreto.');
    seen.add(unit);
    row.slice(1).forEach((cell, j) => {
      if (!/^\d{0,5}$/.test(cell)) throw Error('Informe vagas inteiras de 0 a 99999 na linha ' + (i + 2) + '.');
      if (Number(cell)) plan[slotKey(unit, cols[j + 1] - 2)] = Number(cell);
    });
  });
  return plan;
}

export function reportFilters(filters: Filters) {
  return [
    ['Área', 'Sub judice', 'CFP', 'Final de fila', 'Região', 'UF', 'Unidade'],
    [
      filters.area,
      filters.judicial,
      filters.cfp.length
        ? filters.cfp.filter(countsForAllocation).map(cfpLabel).join(' + ') || 'Nenhum grupo'
        : 'Todos exceto “Não”',
      filters.end,
      filters.region,
      filters.uf,
      filters.type,
    ].map((v) => v || 'Todos'),
  ];
}

export function report(result: Simulation, filters: Filters, second: boolean, base: Base) {
  const { interested, responses, first, covered, available, unused, unassigned } = result;
  return [
    ['Base de respostas', base.snapshot],
    ['Critério', second ? '1ª e 2ª opções' : 'Somente 1ª opção'],
    ...reportFilters(filters),
    [],
    [
      'Respostas',
      'Sem preferência',
      'Com preferência',
      'Atendidos',
      'Cobertura',
      '1ª opção',
      '2ª opção',
      '% na 1ª opção',
      '% na 2ª opção',
      'Sem atendimento',
      '% sem atendimento',
      'Somente fora do recorte de destinos',
      'Vagas',
      'Ociosas',
      'Ocupação',
    ],
    [
      responses,
      responses - interested,
      interested,
      covered,
      percent(covered, interested),
      first,
      result.second,
      percent(first, interested),
      percent(result.second, interested),
      unassigned,
      percent(unassigned, interested),
      result.outside,
      available,
      unused,
      percent(covered, available),
    ],
    [],
    [
      'Unidade',
      'Interesses',
      'Vagas',
      '1ª atendida',
      '2ª atendida',
      'Atendidos aqui',
      'Cobertura local',
      'Vagas ociosas',
      'Ocupação',
      'Adições sugeridas',
    ],
    ...result.destinations.map((u) => [
      label(u),
      u.interested,
      u.available,
      u.first,
      u.second,
      u.covered,
      percent(u.covered, u.interested),
      u.available - u.covered,
      percent(u.covered, u.available),
      u.suggested,
    ]),
    [],
    ['Área', 'Com preferência', '1ª atendida', '2ª atendida', 'Atendidos', 'Cobertura', 'Sem atendimento'],
    ...result.areas.map((a) => [
      a.name,
      a.interested,
      a.first,
      a.second,
      a.covered,
      percent(a.covered, a.interested),
      a.interested - a.covered,
    ]),
    [],
    ['Unidade', 'Área', 'Reservadas', 'Interesses', 'Atendidos aqui', 'Adições sugeridas'],
    ...result.destinations.flatMap((u) =>
      result.areas
        .filter((a) => u.byArea[a.id].interested || u.byArea[a.id].reserved)
        .map((a) => [
          label(u),
          a.name,
          u.byArea[a.id].reserved,
          u.byArea[a.id].interested,
          u.byArea[a.id].covered,
          u.byArea[a.id].suggested,
        ]),
    ),
  ];
}
