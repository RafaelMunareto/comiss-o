import { normalize, parsePlace } from './model.ts';
import type { Base, Row } from './model.ts';

export const fields = [
  'Área',
  'Participação no CFP',
  'Sub judice',
  'Final de fila',
  '1ª opção',
  '2ª opção',
  'Inscrição',
];
export function guessColumns(header: string[]) {
  const names = header.map(normalize);
  return [
    /\barea\b|especialidade/,
    /\bcfp\b|curso de formacao|intencao/,
    /sub\W*judice|judicial/,
    /(final|fim|fundo).*fila/,
    /primeir|\b1[ªaº°]?\W|opcao 1/,
    /segund|\b2[ªaº°]?\W|opcao 2/,
    /inscricao/,
  ].map((re) => names.findIndex((name) => re.test(name)));
}

// Google Forms can include quoted commas, line breaks and escaped quotes.
export function readCsv(text: string, minColumns = 6) {
  const firstLine = text.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, '');
  const sep = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const result: string[][] = [];
  let line: string[] = [],
    field = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === '\n' || c === '\r')) {
      line.push(field.trim());
      field = '';
      if (c !== sep) {
        if (line.some(Boolean)) result.push(line);
        line = [];
      }
    } else field += c;
  }
  if (quoted) throw Error('O CSV contém um campo sem fechamento.');
  line.push(field.trim());
  if (line.some(Boolean)) result.push(line);
  if (result.length < 2 || result[0].length < minColumns)
    throw Error('Use um arquivo CSV ou TSV com cabeçalho e pelo menos uma linha de dados.');
  return result;
}

export type Candidate = { inscricao: string | number; area: string | number; nome?: string };
const cleanName = (value: string) => normalize(value).replace(/\s+/g, ' ');
const cleanId = (value: string) => value.trim().replace(/[.\s-]/g, '');

function resolver(candidates: Candidate[], areas: string[]) {
  const roster = prepareRoster(candidates, areas);
  const byId = new Map(roster);
  const byName = new Map<string, string | null>();
  for (const [index, [id, area]] of roster.entries()) {
    const name = cleanName(candidates[index].nome ?? '');
    if (!name.includes(' ')) continue;
    const key = area + '/' + name;
    byName.set(key, byName.has(key) && byName.get(key) !== id ? null : id);
  }
  return (id: string, name: string, area: number) => {
    const fullNameMatch = byName.get(area + '/' + cleanName(name));
    if (byId.get(id) === area) {
      if (fullNameMatch && fullNameMatch !== id)
        throw Error('nome e inscrição apontam para alunos diferentes da mesma área');
      return id;
    }
    if (fullNameMatch) return fullNameMatch;
    throw Error('confira a inscrição, o nome completo e a área na lista de peritos');
  };
}

// Forms exports local time. Sort the fields without depending on the browser time zone.
function timestamp(text: string) {
  const digits = text
    .trim()
    .match(/^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!digits) throw Error('data de envio inválida');
  const [, d, m, y, hour = '0', minute = '0', second = '0'] = digits;
  const [day, month, year] = d.length === 4 ? [+y, +m, +d] : [+d, +m, +y];
  const date = new Date(Date.UTC(year, month - 1, day, +hour, +minute, +second));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    +hour > 23 ||
    +minute > 59 ||
    +second > 59
  )
    throw Error('data de envio inválida');
  return date.getTime();
}

export function joinResponses(
  data: string[][],
  columns: number[],
  base: Pick<Base, 'areas' | 'units'>,
  candidates?: Candidate[],
) {
  const selected = columns.filter((i) => i >= 0);
  if (selected.length !== fields.length || new Set(selected).size !== selected.length)
    throw Error('Associe cada pergunta a uma coluna diferente.');
  const places = base.units.map(parsePlace);
  function place(value: string) {
    if (
      !value ||
      /^(-|nenhum[ao]?|nao sei|sem preferencia|nao se aplica|indefinid[ao]|a definir|nao informado|nao tenho preferencia|nao desejo informar|prefiro nao informar|ainda nao decidi)[.!]?$/.test(
        value,
      )
    )
      return -1;
    const simplified = value
      .replace(/\(.*?\)/g, '')
      .replace(/[-–—,\/|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const matches = places.filter((p) => {
      const city = normalize(p.city);
      const uf = normalize(p.uf);
      const type = normalize(p.type);
      return [
        city,
        city + ' ' + uf,
        city + ' ' + uf + ' ' + type,
        type + ' ' + city + ' ' + uf,
        city + ' ' + type,
        type + ' ' + city,
      ].includes(simplified);
    });
    if (matches.length !== 1) throw Error('lotação desconhecida ou ambígua');
    return matches[0].id;
  }
  function option(value: string, cfp = false) {
    if (!value) return 'Não informado';
    if (/^sim\b/.test(value)) return 'Sim';
    if (cfp && /duvida|talvez|nao sei|indecis/.test(value)) return 'Estou na dúvida';
    if (/^nao\b/.test(value)) return 'Não';
    throw Error('resposta diferente de sim ou não');
  }
  const resolve = candidates && resolver(candidates, base.areas);
  const header = data[0].map(normalize);
  const nameCol = header.findIndex((v) => /^(?:nome(?: completo)?|seu nome completo)$/.test(v));
  const timeCol = header.findIndex((v) => /carimbo de data|timestamp|data (?:e hora )?de envio/.test(v));
  const ordered = data
    .slice(1)
    .map((values, index) => {
      const line = index + 2;
      try {
        const sent = timeCol < 0 ? line : timestamp(values[timeCol] ?? '');
        return { values, line, sent };
      } catch (error) {
        throw Error('Linha ' + line + ' — ' + (error as Error).message + '.');
      }
    })
    .sort((a, b) => a.sent - b.sent || a.line - b.line);
  // Keep one profile per person and the last non-empty pair of destinations.
  // Joining two lists of raw submissions would multiply rows for repeat senders.
  const profiles = new Map<string, { id: string; row: Row }>();
  const before = new Set<string>();
  const choices = new Map<string, [number, number]>();
  const correctedLines: number[] = [];
  let withChoices = 0;
  for (const { values, line } of ordered) {
    const [area, cfp, judicial, end, first, second] = columns.map((col) => normalize(values[col] ?? ''));
    const number = area.match(/^(?:area\s*|pcf[\s-]*)?0*(\d+)\b/)?.[1];
    const idx = base.areas.findIndex((a) =>
      number ? a.match(/\d+/)?.[0] === number : normalize(a).split(' - ')[1] === area,
    );
    try {
      if (idx < 0) throw Error('área desconhecida');
      const typed = cleanId(values[columns[6]] ?? '');
      const id = resolve ? resolve(typed, values[nameCol] ?? '', idx) : typed;
      if (id !== typed) correctedLines.push(line);
      const key = id ? 'id-' + id : 'line-' + line;
      const previous = profiles.get(key)?.row;
      const profile: Row = [
        idx,
        cfp ? option(cfp, true) : (previous?.[1] ?? 'Não informado'),
        judicial ? option(judicial) : (previous?.[2] ?? 'Não informado'),
        end ? option(end) : (previous?.[3] ?? 'Não informado'),
        -1,
        -1,
      ];
      profiles.set(key, { id: /^\d{8}$/.test(id) ? id : '', row: profile });
      const pair: [number, number] = [place(first), place(second)];
      if (pair.some((v) => v >= 0)) {
        withChoices++;
        if (pair[0] === pair[1]) pair[1] = -1;
        choices.set(key, pair);
      } else if (!choices.has(key)) before.add(key);
    } catch (error) {
      throw Error('Linha ' + line + ' — ' + (error as Error).message + '. Confira as colunas.');
    }
  }
  const rows: Row[] = [];
  const registrations: string[] = [];
  let joined = 0;
  for (const [key, { row, id }] of profiles) {
    const pair = choices.get(key);
    if (pair) [row[4], row[5]] = pair;
    rows.push(row);
    registrations.push(id);
    if (before.has(key) && pair) joined++;
  }
  return { rows, registrations, correctedLines, form: { submissions: ordered.length, withChoices, joined } };
}

export function prepareImport(...args: Parameters<typeof joinResponses>) {
  const { rows, registrations } = joinResponses(...args);
  return { rows, registrations };
}

export function importRows(...args: Parameters<typeof prepareImport>) {
  return prepareImport(...args).rows;
}

// Only send the enrollment number and area index from the site's perito list.
export function prepareRoster(candidates: Candidate[], areas: string[]) {
  const indices = new Map(areas.map((label, index) => [label.match(/\d+/)?.[0], index]));
  return candidates.map(({ inscricao, area }) => {
    const index = indices.get(String(area).match(/\d+/)?.[0]);
    if (index === undefined || !/^\d{8}$/.test(String(inscricao))) throw Error('Confira a lista de peritos.');
    return [String(inscricao), index] as const;
  });
}
