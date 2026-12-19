import type { Base, Filters } from './model.ts';
import { label, parsePlace, percent } from './model.ts';
import type { Scenario, Simulation } from './coverage.ts';
import { redistribute, shared, slotKey } from './coverage.ts';

export function simulationText(
  base: Base,
  filters: Filters,
  scenario: Scenario,
  name: string,
  second: boolean,
  result: Simulation,
  when = new Date(),
) {
  const { covered, interested, available, unassigned, unused, responses } = result;
  const stamp = when.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const people = (n: number) => n + ' de ' + interested + ' (' + percent(n, interested) + ')';
  const lines = [
    'DITEC | Simulação de cobertura de lotação',
    'Gerado em ' + stamp + ' (Brasília)',
    'Base de respostas de ' + base.snapshot,
    'Cenário ' + name + (scenario.example ? ' | Exemplo hipotético' : ' | Oferta simulada'),
    second ? '1ª e 2ª opções' : 'Somente 1ª opção',
    '',
    'FILTROS',
    'Área pericial | ' + (filters.area || 'Todas'),
    'Sub judice | ' + (filters.judicial || 'Todos'),
    'Participação no CFP | ' + (filters.cfp || 'Todas'),
    'Final de fila | ' + (filters.end || 'Todos'),
    'Região | ' + (filters.region || 'Todas'),
    'UF | ' + (filters.uf || 'Todas'),
    'Unidade | ' + (filters.type || 'Todas'),
    '',
    'COBERTURA DO INTERESSE',
    'Respostas no grupo | ' + responses,
    'Sem preferência | ' + (responses - interested),
    'Com preferência | ' + interested,
    'Atendidos | ' + people(covered),
    '1ª opção | ' + people(result.first),
    '2ª opção | ' + people(result.second),
    'Sem atendimento | ' + people(unassigned),
    'Apenas destinos fora do recorte | ' + result.outside,
    '',
    'OCUPAÇÃO DAS VAGAS',
    'Ofertadas no recorte | ' + available,
    'Ocupadas | ' + covered + ' (' + percent(covered, available) + ')',
    'Ociosas | ' + unused + ' (' + percent(unused, available) + ')',
    'Vagas fora dos filtros | ' + result.excludedSeats,
    '',
    'OFERTA COMPLETA DO CENÁRIO',
    'Unidade | Área | Vagas',
  ];
  base.units.forEach((unit, id) => {
    for (const area of [shared, ...base.areas.map((_, i) => i)]) {
      const seats = scenario.offers[slotKey(id, area)];
      if (seats) lines.push([label(parsePlace(unit, id)), base.areas[area] ?? 'Gerais', seats].join(' | '));
    }
  });
  lines.push(
    '',
    'RESULTADO POR ÁREA',
    'Área | Interessados | Reservadas | 1ª | 2ª | Atendidos | Cobertura | Sem atendimento',
  );
  for (const a of result.areas) {
    lines.push(
      [
        a.name,
        a.interested,
        a.reserved,
        a.first,
        a.second,
        a.covered,
        percent(a.covered, a.interested),
        a.interested - a.covered,
      ].join(' | '),
    );
  }
  lines.push(
    '',
    'RESULTADO POR UNIDADE',
    'Unidade | Vagas | Interessados | 1ª | 2ª | Atendidos | Cobertura local | Ociosas | Ocupação',
  );
  for (const u of result.destinations) {
    if (u.available || u.interested)
      lines.push(
        [
          label(u),
          u.available,
          u.interested,
          u.first,
          u.second,
          u.covered,
          percent(u.covered, u.interested),
          u.available - u.covered,
          percent(u.covered, u.available),
        ].join(' | '),
      );
  }
  const transfer = redistribute(scenario.offers, result);
  lines.push('', 'REMANEJAMENTO POSSÍVEL | ' + transfer.moved + ' vaga(s)', 'Origem | Destino | Área | Vagas');
  for (const m of transfer.moves) lines.push([m.from, m.to, m.area, m.n].join(' | '));
  lines.push('', 'VAGAS ADICIONAIS SUGERIDAS SEM REMANEJAMENTO | ' + result.suggested, 'Unidade | Área | Vagas');
  for (const u of result.destinations) {
    for (const a of result.areas) {
      const n = u.byArea[a.id].suggested;
      if (n) lines.push([label(u), a.name, n].join(' | '));
    }
  }
  lines.push(
    '',
    'Simulação por preferências declaradas, sem classificação individual.',
    'Cada aluno ocupa no máximo uma vaga, mesmo quando indica duas unidades.',
    '',
  );
  return lines.join('\n');
}
