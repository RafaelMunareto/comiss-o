import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChartNoAxesColumn,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Download,
  ListOrdered,
  Search,
  Table2,
} from 'lucide-react';
import { colors, label, normalize, percent } from './model';
import type { Entry, Summary, Choice } from './model';
import ExcelButton from './ExcelButton';
import { excelPercent, type ExcelTable } from './excel';

export function Ranking({
  stats,
  onUnit,
  onState,
}: {
  stats: Summary;
  onUnit: (u: Entry) => void;
  onState: (uf: string) => void;
}) {
  const [byUf, setByUf] = useState(false);
  const list = byUf
    ? stats.states
    : stats.ranked.map((unit) => ({ name: unit.city + '/' + unit.uf, count: unit.count, unit }));
  const top = list.slice(0, 7);
  return (
    <section className="lt-card lt-ranking">
      <div className="lt-card-head">
        <h2>
          <ListOrdered />
          Mais procuradas
        </h2>
        <div className="lt-segment small">
          <button aria-pressed={!byUf} onClick={() => setByUf(false)}>
            Unidades
          </button>
          <button aria-pressed={byUf} onClick={() => setByUf(true)}>
            UFs
          </button>
        </div>
      </div>
      <div className="lt-bars">
        {top.map((item, i) => {
          const unit = 'unit' in item ? (item.unit as Entry) : null;
          return (
            <button
              className="lt-rank-row"
              key={unit?.id ?? item.name}
              onClick={() => (unit ? onUnit(unit) : onState(item.name))}
            >
              <span className="lt-index">{String(i + 1).padStart(2, '0')}</span>
              <span className="lt-bar-title">
                {item.name} {unit && <small>{unit.type}</small>}
              </span>
              <strong>{item.count}</strong>
              <span className="lt-pct">{percent(item.count, stats.count)}</span>
              <span className="lt-track">
                <i style={{ width: (100 * item.count) / list[0].count + '%' }} />
              </span>
            </button>
          );
        })}
      </div>
      <a href="#tabela-lotacao" className="lt-see">
        Ver todas as lotações <ArrowRight size={15} />
      </a>
    </section>
  );
}

export function Breakdown({
  stats,
  selectRegion,
  selectArea,
  onUnit,
}: {
  stats: Summary;
  selectRegion: (value: string) => void;
  selectArea: (value: string) => void;
  onUnit: (u: Entry) => void;
}) {
  let offset = 0;
  const complete = stats.pairs.reduce((n, p) => n + p.count, 0);
  const [expanded, setExpanded] = useState(false);
  const [allPairs, setAllPairs] = useState(false);
  const sorted = [...stats.areas].sort((a, b) => b.count - a.count || b.responses - a.responses);
  return (
    <div className="lt-split">
      <section className="lt-card lt-regions">
        <div className="lt-card-head">
          <h2>
            <ChartPie />
            Por região
          </h2>
        </div>
        <div className="lt-ring-area">
          <div className="lt-ring">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              {stats.regions.map((g) => {
                const part = (100 * g.count) / stats.count;
                const start = offset;
                offset += part;
                return (
                  <circle
                    key={g.name}
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    strokeWidth="12"
                    pathLength="100"
                    stroke={colors[g.name]}
                    strokeDasharray={Math.max(0.2, part - (part === 100 ? 0 : 0.6)) + ' 100'}
                    strokeDashoffset={-start}
                    transform="rotate(-90 50 50)"
                  />
                );
              })}
            </svg>
            <div>
              <b>{stats.count}</b>
              <small>indicações</small>
            </div>
          </div>
          <div className="lt-legend">
            {stats.regions.map((g) => (
              <button key={g.name} onClick={() => selectRegion(g.name)}>
                <span style={{ background: colors[g.name] }} />
                {g.name}
                <b>{g.count}</b>
                <small>{percent(g.count, stats.count)}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="lt-types">
          {stats.types.map((item) => (
            <span key={item.name}>
              {item.name} <b>{item.count}</b>
            </span>
          ))}
        </div>
      </section>
      <section className="lt-card lt-group">
        <div className="lt-card-head">
          <h2>
            <ChartNoAxesColumn />
            Áreas periciais
          </h2>
        </div>
        <p>Respostas com destino no recorte / total da área</p>
        {sorted.slice(0, expanded ? undefined : 5).map((g) => (
          <button className="lt-area-row" key={g.name} onClick={() => selectArea(g.name)}>
            <span>{g.name.replace('Área ', '').replace(' - ', ' · ')}</span>
            <b>
              {g.count} <small>/ {g.responses}</small>
            </b>
            <i className="lt-track">
              <i style={{ width: (100 * g.count) / g.responses + '%' }} />
            </i>
          </button>
        ))}
        {sorted.length > 5 && (
          <button className="lt-link" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Mostrar menos' : 'Ver todas as áreas'}
          </button>
        )}
      </section>
      <section className="lt-card lt-group">
        <div className="lt-card-head">
          <h2>
            <ArrowRight />
            Da 1ª para a 2ª opção
          </h2>
        </div>
        <p>{complete} respostas com as duas opções preenchidas</p>
        {stats.pairs.slice(0, allPairs ? undefined : 5).map((p) => (
          <button key={p.from.id + '-' + p.to.id} className="lt-pair" onClick={() => onUnit(p.from)}>
            <span>
              {p.from.city} <small>{p.from.type}</small>
            </span>
            <ArrowRight size={14} />
            <span>
              {p.to.city} <small>{p.to.type}</small>
            </span>
            <b>{p.count}</b>
          </button>
        ))}
        {stats.pairs.length > 5 && (
          <button className="lt-link" onClick={() => setAllPairs(!allPairs)}>
            {allPairs ? 'Mostrar menos' : 'Ver todas as combinações'}
          </button>
        )}
      </section>
    </div>
  );
}

type Sort = 'city' | 'uf' | 'type' | 'first' | 'second' | 'both' | 'count';
function destinationTable(
  entries: Entry[],
  total: number,
  mode: Choice,
  formatPercent = excelPercent,
): ExcelTable {
  const choice = { first: '1ª opção', second: '2ª opção', both: 'Ambas' }[mode];
  return {
    name: 'Lotações em detalhe',
    headers: [
      'Cidade',
      'UF',
      'Região',
      'Unidade',
      '1ª opção',
      '2ª opção',
      'Respostas únicas',
      'Indicações (' + choice + ')',
      'Participação (%)',
    ],
    rows: entries.map((u) => [
      u.city,
      u.uf,
      u.region,
      u.type,
      u.first,
      u.second,
      u.both,
      u.count,
      formatPercent(u.count, total),
    ]),
  };
}
function exportTable(entries: Entry[], total: number, mode: Choice) {
  const { headers, rows } = destinationTable(entries, total, mode, percent);
  const cells = [headers, ...rows];
  const csv = cells
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(';'))
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
  link.download = 'preferencias-lotacao-' + mode + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Destinations({
  stats,
  mode,
  onUnit,
}: {
  stats: Summary;
  mode: Choice;
  onUnit: (unit: Entry) => void;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('count');
  const [ascending, setAscending] = useState(false);
  const [page, setPage] = useState(0);
  const [zeros, setZeros] = useState(false);
  const list = (zeros ? stats.sorted : stats.ranked).filter((u) =>
    normalize(label(u)).includes(normalize(query)),
  );
  list.sort(
    (a, b) =>
      (ascending ? 1 : -1) *
      (typeof a[sort] === 'string'
        ? String(a[sort]).localeCompare(String(b[sort]), 'pt-BR')
        : Number(a[sort]) - Number(b[sort])),
  );
  const pages = Math.max(1, Math.ceil(list.length / 10));
  const columns: [Sort, string][] = [
    ['city', 'Cidade'],
    ['uf', 'UF'],
    ['type', 'Unidade'],
    ['first', '1ª opção'],
    ['second', '2ª opção'],
    ['both', 'Únicas'],
    ['count', 'Participação'],
  ];
  return (
    <section className="lt-card lt-table" id="tabela-lotacao">
      <div className="lt-card-head">
        <h2>
          <Table2 />
          Lotações em detalhe
        </h2>
        <div className="lt-row">
          <label className="lt-search">
            <Search size={16} />
            <input
              aria-label="Buscar lotação"
              placeholder="Cidade, UF ou unidade"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <ExcelButton
            filename={
              'lotacoes-em-detalhe-' +
              { first: 'primeira-opcao', second: 'segunda-opcao', both: 'ambas' }[mode]
            }
            disabled={!list.length}
            table={() => destinationTable(list, stats.count, mode)}
          />
          <button
            className="lt-btn"
            disabled={!list.length}
            onClick={() => exportTable(list, stats.count, mode)}
          >
            <Download />
            Exportar CSV
          </button>
        </div>
      </div>
      <div className="lt-table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map(([key, name]) => {
                const Icon = sort === key ? (ascending ? ArrowUp : ArrowDown) : ArrowUpDown;
                return (
                  <th key={key} aria-sort={sort === key ? (ascending ? 'ascending' : 'descending') : 'none'}>
                    <button
                      aria-label={'Ordenar por ' + name}
                      onClick={() => {
                        setAscending(sort === key ? !ascending : ['city', 'uf', 'type'].includes(key));
                        setSort(key);
                        setPage(0);
                      }}
                    >
                      {name}
                      <Icon size={13} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {list.slice(page * 10, page * 10 + 10).map((u) => (
              <tr key={u.id}>
                <td>
                  <button onClick={() => onUnit(u)}>
                    {u.city} <ArrowUpRight size={13} />
                  </button>
                </td>
                <td>{u.uf}</td>
                <td>{u.type}</td>
                <td className={mode === 'first' ? 'lt-gold' : ''}>{u.first}</td>
                <td className={mode === 'second' ? 'lt-gold' : ''}>{u.second}</td>
                <td className={mode === 'both' ? 'lt-gold' : ''}>{u.both}</td>
                <td>
                  <div className="lt-share">
                    <span className="lt-track">
                      <i style={{ width: percent(u.count, stats.count).replace(',', '.') }} />
                    </span>
                    {percent(u.count, stats.count)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <p className="lt-empty">Nenhum destino encontrado.</p>}
      <div className="lt-paging">
        <label>
          <input
            type="checkbox"
            checked={zeros}
            onChange={(e) => {
              setZeros(e.target.checked);
              setPage(0);
            }}
          />{' '}
          Incluir unidades sem indicação
        </label>
        <div className="lt-row">
          <span>
            {list.length} unidades · {page + 1} de {pages}
          </span>
          <button aria-label="Página anterior" disabled={!page} onClick={() => setPage(page - 1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Próxima página" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
}
