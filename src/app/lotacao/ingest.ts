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

export function prepareImport(data: string[][], columns: number[], base: Pick<Base, 'areas' | 'units'>) {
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
  const latest = new Map<string, number>();
  for (let i = 1; i < data.length; i++) {
    const id = data[i][columns[6]]?.trim();
    latest.set(id ? 'id-' + id : 'row-' + i, i);
  }
  const rows: Row[] = [];
  const registrations: string[] = [];
  for (const i of latest.values()) {
    const [area, cfp, judicial, end, first, second] = columns.map((col) => normalize(data[i][col] ?? ''));
    const number = area.match(/^(?:area\s*|pcf[\s-]*)?0*(\d+)\b/)?.[1];
    const idx = base.areas.findIndex((a) =>
      number ? a.match(/\d+/)?.[0] === number : normalize(a).split(' - ')[1] === area,
    );
    try {
      if (idx < 0) throw Error('área desconhecida');
      rows.push([idx, option(cfp, true), option(judicial), option(end), place(first), place(second)]);
      const id = data[i][columns[6]]?.trim();
      // Keep malformed answers in the totals without sending free text as an identifier.
      registrations.push(/^\d{8}$/.test(id) ? id : '');
    } catch (error) {
      throw Error('Resposta ' + i + ' — ' + (error as Error).message + '. Confira as colunas.');
    }
  }
  return { rows, registrations };
}

export function importRows(...args: Parameters<typeof prepareImport>) {
  return prepareImport(...args).rows;
}

// Only send the enrollment number and area index from the site's perito list.
export function prepareRoster(
  candidates: { inscricao: string | number; area: string | number }[],
  areas: string[],
) {
  const indices = new Map(areas.map((label, index) => [label.match(/\d+/)?.[0], index]));
  return candidates.map(({ inscricao, area }) => {
    const index = indices.get(String(area).match(/\d+/)?.[0]);
    if (index === undefined || !/^\d{8}$/.test(String(inscricao))) throw Error('Confira a lista de peritos.');
    return [String(inscricao), index] as const;
  });
}
