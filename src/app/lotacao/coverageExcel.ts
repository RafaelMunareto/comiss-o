import { excelPercent, type ExcelTable } from './excel.ts';
import { label } from './model.ts';
import type { Base, Filters } from './model.ts';
import { planMatrix, reportFilters, type redistribute, type Scenario, type Simulation } from './coverage.ts';

export function coverageByArea(result: Simulation): ExcelTable {
  return {
    name: 'Por área',
    headers: [
      'Área pericial',
      'Interessados',
      'Reservadas',
      '1ª opção',
      '2ª opção',
      'Atendidos',
      'Cobertura',
      'Sem atendimento',
    ],
    rows: result.areas.map((a) => [
      a.name,
      a.interested,
      a.reserved,
      a.first,
      a.second,
      a.covered,
      excelPercent(a.covered, a.interested),
      a.interested - a.covered,
    ]),
  };
}

export function coverageByUnit(units: Simulation['destinations'], area: string): ExcelTable {
  return {
    name: 'Por unidade',
    headers: [
      'Unidade',
      ...(area ? ['Área pericial'] : []),
      'Vagas gerais',
      area ? 'Vagas da área' : 'Reservadas',
      'Oferta',
      'Interessados',
      '1ª atendida',
      '2ª atendida',
      'Atendidos',
      'Cobertura local',
      'Ociosas',
      'Sugestão',
    ],
    rows: units.map((u) => [
      label(u),
      ...(area ? [area] : []),
      u.available - u.reserved,
      u.reserved,
      u.available,
      u.interested,
      u.first,
      u.second,
      u.covered,
      excelPercent(u.covered, u.interested),
      u.available - u.covered,
      u.suggested,
    ]),
  };
}

export function coverageWorkbook(
  base: Base,
  filters: Filters,
  allowSecond: boolean,
  scenarioName: string,
  scenario: Scenario,
  result: Simulation,
  moves: ReturnType<typeof redistribute>['moves'],
): ExcelTable[] {
  const [headers, ...rows] = planMatrix(base, scenario.offers);
  const [filterHeaders, filterValues] = reportFilters(filters);
  return [
    {
      name: 'Resumo',
      headers: [
        'Cenário',
        'Base de respostas',
        'Critério',
        'Vagas',
        'Interessados',
        'Atendidos',
        'Cobertura',
        'Ociosas',
        ...filterHeaders,
      ],
      rows: [
        [
          scenarioName + (scenario.example ? ' (exemplo)' : ''),
          base.snapshot,
          allowSecond ? '1ª e 2ª opções' : 'Somente 1ª opção',
          result.available,
          result.interested,
          result.covered,
          excelPercent(result.covered, result.interested),
          result.unused,
          ...filterValues,
        ],
      ],
    },
    coverageByUnit(result.destinations, filters.area),
    coverageByArea(result),
    { name: 'Vagas do cenário', headers: headers.map(String), rows },
    {
      name: 'Remanejamentos',
      headers: ['Área', 'Origem', 'Destino', 'Vagas'],
      rows: moves.map((m) => [m.area, m.from, m.to, m.n]),
    },
  ];
}
