export type Choice = 'first' | 'second' | 'both';
export type Row = [number, string, string, string, number, number];
export type Base = {
  snapshot: string;
  areas: string[];
  units: string[];
  rows: [...Row, number][];
  source: 'archive' | 'import';
  fallback?: boolean;
  editable?: boolean;
  local?: boolean;
  hasEdits?: boolean;
  education?: {
    area: number;
    courses: string[];
    total: number;
    informed: number;
    counts: [string, number][];
  };
  exportUrl?: string;
  form?: { submissions: number; withChoices: number; joined: number; students: number; chosen: number };
};
export type Place = { id: number; city: string; uf: string; type: string; region: string };
export type Entry = Place & { first: number; second: number; both: number; count: number };
export type Group = { name: string; count: number };
export const regions: Record<string, string[]> = {
  'Centro-Oeste': ['DF', 'GO', 'MT', 'MS'],
  Sudeste: ['ES', 'MG', 'RJ', 'SP'],
  Nordeste: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
  Sul: ['PR', 'RS', 'SC'],
  Norte: ['AC', 'AM', 'AP', 'PA', 'RO', 'RR', 'TO'],
};
export const colors: Record<string, string> = {
  'Centro-Oeste': '#ffcc55',
  Sudeste: '#5ad6ca',
  Nordeste: '#72adff',
  Sul: '#b8a2ff',
  Norte: '#ff926f',
};
export const emptyFilters = {
  area: '',
  judicial: '',
  cfp: [] as string[],
  end: '',
  region: '',
  uf: '',
  type: '',
};
export type Filters = typeof emptyFilters;
export const cfpLabel = (value: string) => (value === 'Estou na dúvida' ? 'Talvez' : value);
export const percent = (count: number, total: number) =>
  total ? ((100 * count) / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—';
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
export const label = (u: Place) => u.city + '/' + u.uf + ' · ' + u.type;
export function parsePlace(unit: string, id: number): Place {
  const match = unit.match(/^(.+?)\s*\/\s*([A-Z]{2})\s*[-–—]\s*(\w+)/);
  if (!match) throw Error('Lotação inválida.');
  const [, city, uf, type] = match;
  const region = Object.keys(regions).find((name) => regions[name].includes(uf))!;
  return { id, city: city.trim(), uf, type, region };
}
// Only an explicit refusal to attend the CFP excludes a student from allocation.
export const countsForAllocation = (cfp: string) => cfp !== 'Não';

function matchesGroup(base: Base, filters: Filters, row: Base['rows'][number]) {
  const [area, , judicial, end] = row;
  return (
    (!filters.area || filters.area === base.areas[area]) &&
    (!filters.judicial || filters.judicial === judicial) &&
    (!filters.end || filters.end === end)
  );
}
export function profileMatches(base: Base, filters: Filters, row: Base['rows'][number]) {
  const cfp = row[1];
  return (
    countsForAllocation(cfp) &&
    (!filters.cfp.length || filters.cfp.includes(cfp)) &&
    matchesGroup(base, filters, row)
  );
}
export function participationGroups(base: Base, filters: Filters) {
  const counts = new Map(['Sim', 'Estou na dúvida'].map((value) => [value, 0]));
  let total = 0;
  let excluded = 0;
  for (const row of base.rows) {
    const value = row[1];
    const n = matchesGroup(base, filters, row) ? row[6] : 0;
    if (!countsForAllocation(value)) {
      excluded += n;
      continue;
    }
    total += n;
    counts.set(value, (counts.get(value) ?? 0) + n);
  }
  return { total, counts, excluded };
}
export function inDestination(u: Place, filters: Filters) {
  return (
    (!filters.region || filters.region === u.region) &&
    (!filters.uf || filters.uf === u.uf) &&
    (!filters.type || filters.type === u.type)
  );
}

export function summarize(base: Base, filters: Filters, mode: Choice) {
  const units = base.units.map((name, id) => ({
    ...parsePlace(name, id),
    first: 0,
    second: 0,
    both: 0,
    count: 0,
  }));
  const inScope = (u: Place) => inDestination(u, filters);
  const scoped = units.filter(inScope);
  const areas = base.areas.map((name) => ({ name, count: 0, responses: 0 }));
  const overlapping = new Map<string, number>();
  const pairs = new Map<string, { from: Entry; to: Entry; count: number }>();
  let total = 0,
    responses = 0,
    withChoice = 0,
    matched = 0,
    repeated = 0,
    judicialCount = 0;
  for (const row of base.rows) {
    const [area, cfp, judicial, , a, b, n] = row;
    if (countsForAllocation(cfp)) total += n;
    if (!profileMatches(base, filters, row)) continue;
    responses += n;
    areas[area].responses += n;
    if (judicial === 'Sim') judicialCount += n;
    if (a >= 0 || b >= 0) withChoice += n;
    const first = units[a],
      second = units[b];
    const hasFirst = first && inScope(first);
    const hasSecond = second && inScope(second);
    if (hasFirst) {
      first.first += n;
      first.both += n;
    }
    if (hasSecond) {
      second.second += n;
      if (first !== second) second.both += n;
      else repeated += n;
    }
    if ((mode !== 'second' && hasFirst) || (mode !== 'first' && hasSecond)) {
      matched += n;
      areas[area].count += n;
      if (mode === 'both' && hasFirst && hasSecond && a !== b) {
        const setKey = [Math.min(a, b), Math.max(a, b)].join('/');
        overlapping.set(setKey, (overlapping.get(setKey) ?? 0) + n);
      }
      if (first && second) {
        const key = a + '/' + b;
        const pair = pairs.get(key) ?? { from: first, to: second, count: 0 };
        pair.count += n;
        pairs.set(key, pair);
      }
    }
  }
  for (const entry of scoped) entry.count = entry[mode];
  const sorted = scoped.sort((a, b) => b.count - a.count || label(a).localeCompare(label(b), 'pt-BR'));
  const ranked = sorted.filter((u) => u.count > 0);
  const count = ranked.reduce((sum, u) => sum + u.count, 0);
  const top3 = ranked.slice(0, 3).reduce((sum, u) => sum + u.count, 0);
  // Unordered pairs of distinct responses sharing at least one destination.
  // Two identical sets of two choices contribute twice, so subtract the overlap.
  const combinations = (n: number) => (n * (n - 1)) / 2;
  const possiblePairs = combinations(matched);
  const coincident =
    ranked.reduce((s, u) => s + combinations(u.count), 0) -
    Array.from(overlapping.values()).reduce((s, n) => s + combinations(n), 0);
  function groupBy(field: 'region' | 'uf' | 'type' | 'city') {
    const sums = new Map<string, number>();
    for (const u of ranked) sums.set(u[field], (sums.get(u[field]) ?? 0) + u.count);
    return Array.from(sums, ([name, count]) => ({ name, count })).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'),
    );
  }
  return {
    total,
    units,
    sorted,
    ranked,
    count,
    matched,
    withChoice,
    responses,
    top3,
    repeated,
    judicialCount,
    possiblePairs,
    coincident,
    areas: areas.filter((a) => a.responses),
    pairs: [...pairs.values()].sort((a, b) => b.count - a.count),
    regions: groupBy('region'),
    cities: groupBy('city'),
    states: groupBy('uf'),
    types: groupBy('type'),
  };
}
export type Summary = ReturnType<typeof summarize>;
