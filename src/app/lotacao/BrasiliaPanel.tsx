import { useEffect, useRef, useState } from 'react';
import {
  ClipboardList,
  Landmark,
  MapPin,
  MapPinOff,
  MapPinned,
  RotateCcw,
  Search,
  UsersRound,
} from 'lucide-react';
import {
  cityMarkers,
  districtAreas,
  districtStudents,
  filterStudents,
  groupCities,
  situations,
  totals,
  type BrasiliaStudent,
  type City,
  type Option,
  type Student,
} from './brasilia';
import { cfpLabel, type Base, type Place } from './model';
import paths from './states.json';
import ExcelButton from './ExcelButton';
import './brasilia.css';

const notice =
  'https://www.gov.br/pf/pt-br/acesso-a-informacao/servidores/concursos/edital/carreira-policial-2025/editais/edital-no-1_2025-dgp-pf.pdf/%40%40download/file#page=47';
const personName = (student: Student) => student.name ?? 'Nome indisponível';
const unitName = (unit?: Place) => (unit ? unit.city + '/' + unit.uf + ' — ' + unit.type : '—');
const people = (n: number) => n + (n === 1 ? ' pessoa' : ' pessoas');

function Overview({ students, areas }: { students: Student[]; areas: ReturnType<typeof districtAreas> }) {
  const stats = totals(students);
  const excluded = students.length - stats.total;
  const summary = areas.map((area) => {
    const group = students.filter((s) => s.area.code === area.code);
    const cities =
      groupCities(group, 'first')
        .filter((c) => !c.capital)
        .map((c) => c.label + (c.students.length > 1 ? ' (' + c.students.length + ')' : ''))
        .join(' · ') || '—';
    return { area, ...totals(group), cities };
  });
  const cards = [
    {
      name: 'Total nas quatro áreas',
      value: stats.total,
      description: 'Pessoas no cálculo',
      tone: 'gold',
      icon: UsersRound,
    },
    {
      name: 'Brasília',
      value: stats.capital,
      description: '1ª opção · INC ou SETEC',
      tone: 'mint',
      icon: Landmark,
    },
    {
      name: 'Fora de Brasília',
      value: stats.outside,
      description: '1ª opção em outra cidade',
      tone: 'df-alert',
      icon: MapPinned,
    },
    {
      name: 'Não preencheu',
      value: stats.empty,
      description: 'Sem nenhuma opção',
      tone: 'lilac',
      icon: MapPinOff,
    },
  ];
  return (
    <>
      <section className="lt-metrics df-metrics" aria-label="Totais das quatro áreas">
        {cards.map(({ name, value, description, tone, icon: Icon }) => (
          <div className={'lt-card lt-metric ' + tone} key={name}>
            <div>
              <h3>{name}</h3>
              <b>{value}</b>
              <p>{description}</p>
            </div>
            <span>
              <Icon />
            </span>
          </div>
        ))}
      </section>
      <section className="lt-card ed-panel df-summary" aria-labelledby="df-summary-title">
        <div className="lt-card-head">
          <h2 id="df-summary-title">
            <Landmark /> 1ª opção por área
          </h2>
          <p>
            O{' '}
            <a href={notice} target="_blank" rel="noreferrer">
              item 20.2.1 do Edital nº 1/2025
            </a>{' '}
            prevê vagas exclusivamente no Distrito Federal para estas áreas.
          </p>
          <ExcelButton
            filename="brasilia-resumo-por-area"
            table={() => ({
              name: '1ª opção por área',
              headers: [
                'Área',
                'Total',
                'Brasília',
                'Fora de Brasília',
                'Não preencheu',
                'Cidades fora de Brasília',
              ],
              rows: summary.map((r) => [r.area.name, r.total, r.capital, r.outside, r.empty, r.cities]),
            })}
          />
        </div>
        <table aria-label="Resumo das primeiras opções por área">
          <thead>
            <tr>
              <th>Área</th>
              <th>Total</th>
              <th>Brasília</th>
              <th>Fora de Brasília</th>
              <th>Não preencheu</th>
              <th>Cidades fora de Brasília</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((row) => (
              <tr key={row.area.code}>
                <th scope="row">{row.area.name}</th>
                <td data-label="Total">{row.total}</td>
                <td data-label="Brasília" className="df-capital">
                  {row.capital}
                </td>
                <td data-label="Fora de Brasília" className="df-outside">
                  {row.outside}
                </td>
                <td data-label="Não preencheu">{row.empty}</td>
                <td data-label="Cidades fora de Brasília">{row.cities}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Quem respondeu “Não” ao CFP aparece na lista de aprovados e fica fora dos totais e do mapa.
          {excluded > 0 && ' Fora do cálculo · ' + people(excluded) + '.'}
          {stats.secondOnly > 0 && ' Apenas a 2ª opção foi preenchida por ' + people(stats.secondOnly) + '.'}
        </p>
      </section>
    </>
  );
}

function CityMap({ cities }: { cities: City[] }) {
  const [selected, setSelected] = useState('');
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setWidth(entry.contentRect.width);
    });
    observer.observe(plot.current!);
    return () => observer.disconnect();
  }, []);
  const active = cities.find((city) => city.label === selected) ?? cities[0];
  const markers = cityMarkers(cities, width);
  return (
    <div className="df-map-grid">
      <div>
        <div ref={plot} className="df-plot" role="group" aria-label="Mapa de lotações do Brasil">
          <svg className="lt-country" viewBox="-35 -10 640 580" aria-hidden="true">
            {Object.entries(paths).map(([uf, path]) => (
              <path
                key={uf}
                d={path}
                fillRule="evenodd"
                fill="#233443"
                stroke="#0e1925"
                strokeWidth={1.25}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {markers.map(
              ({ city, x, y, cx, cy }) =>
                (x !== cx || y !== cy) && (
                  <g key={city.label} className={city.capital ? 'df-capital' : 'df-outside'}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={x}
                      y2={y}
                      stroke="currentColor"
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle cx={cx} cy={cy} r={3} fill="currentColor" />
                  </g>
                ),
            )}
          </svg>
          {markers.map(({ city, x, y }) => (
            <button
              key={city.label}
              className={'df-marker ' + (city.capital ? 'df-capital' : 'df-outside')}
              style={{ left: ((x + 35) / 640) * 100 + '%', top: ((y + 10) / 580) * 100 + '%' }}
              aria-pressed={active === city}
              aria-label={city.label + ' · ' + people(city.students.length)}
              aria-controls="df-city-list"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setSelected(city.label);
              }}
              onFocus={() => setSelected(city.label)}
              onClick={() => {
                setSelected(city.label);
                if (window.matchMedia('(max-width: 820px)').matches) {
                  requestAnimationFrame(() =>
                    document.querySelector('#df-city-list li')?.scrollIntoView({ block: 'nearest' }),
                  );
                }
              }}
            >
              {city.students.length}
            </button>
          ))}
        </div>
        <div className="lt-map-legend df-legend">
          <span>
            <i className="df-capital" />
            Brasília
          </span>
          <span>
            <i className="df-outside" />
            Fora de Brasília
          </span>
          <small>IBGE</small>
        </div>
        {markers.length < cities.length && <p>Cidades sem coordenadas estão disponíveis na lista.</p>}
      </div>
      <aside className="df-city">
        <label htmlFor="df-city-picker">Toque ou passe o mouse no mapa, ou escolha a cidade</label>
        <select id="df-city-picker" value={active.label} onChange={(e) => setSelected(e.target.value)}>
          {cities.map((c) => (
            <option key={c.label} value={c.label}>
              {c.label} · {people(c.students.length)}
            </option>
          ))}
        </select>
        <div id="df-city-list">
          <h3 aria-live="polite" aria-atomic="true">
            {active.label} <span>{people(active.students.length)}</span>
          </h3>
          <ul key={active.label} tabIndex={0} aria-label={'Aprovados que escolheram ' + active.label}>
            {active.students.map((student, i) => (
              <li key={i}>
                {personName(student)}
                <span>Área {student.area.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function StudentsTable({ students }: { students: Student[] }) {
  return (
    <section className="lt-card ed-panel df-people" aria-labelledby="df-people-title">
      <div className="lt-card-head">
        <h2 id="df-people-title">
          <UsersRound /> Aprovados por área
        </h2>
        <p role="status">{people(students.length)}</p>
        <ExcelButton
          filename="brasilia-aprovados"
          disabled={!students.length}
          table={() => ({
            name: 'Aprovados por área',
            headers: [
              'Nome',
              'Área',
              '1ª opção de lotação',
              '2ª opção de lotação',
              'Situação',
              'Intenção CFP',
              'Sub judice',
            ],
            rows: students.map((s) => [
              personName(s),
              s.area.name,
              unitName(s.first),
              unitName(s.second),
              situations[s.situation],
              cfpLabel(s.cfp),
              s.judicial,
            ]),
          })}
        />
      </div>
      <table aria-label="Aprovados e preferências de lotação">
        <thead>
          <tr>
            <th>Nome</th>
            <th>Área</th>
            <th>1ª opção de lotação</th>
            <th>2ª opção de lotação</th>
            <th>Situação</th>
            <th>Intenção CFP</th>
            <th>Sub judice</th>
          </tr>
        </thead>
        <tbody>
          {students.map((s, i) => (
            <tr key={i}>
              <th scope="row">{personName(s)}</th>
              <td data-label="Área">{s.area.name}</td>
              <td data-label="1ª opção de lotação">{unitName(s.first)}</td>
              <td data-label="2ª opção de lotação">{unitName(s.second)}</td>
              <td data-label="Situação">
                <span className={'df-badge df-' + s.situation}>{situations[s.situation]}</span>
              </td>
              <td data-label="Intenção CFP">
                {cfpLabel(s.cfp)}
                {!s.included && <small>Fora do cálculo</small>}
              </td>
              <td data-label="Sub judice">{s.judicial}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!students.length && <p className="lt-empty">Nenhuma pessoa encontrada com esses filtros.</p>}
    </section>
  );
}

function Results({ base, data }: { base: Base; data: BrasiliaStudent[] }) {
  const [area, setArea] = useState('');
  const [situation, setSituation] = useState('');
  const [query, setQuery] = useState('');
  const [option, setOption] = useState<Option>('first');
  const areas = districtAreas(base.areas);
  const students = districtStudents(base, data);
  const filtered = filterStudents(students, area, situation, query);
  const cities = groupCities(filtered, option);
  const count = cities.reduce((sum, city) => sum + city.students.length, 0);
  function clear() {
    setArea('');
    setSituation('');
    setQuery('');
  }
  return (
    <>
      <Overview students={students} areas={areas} />
      <section className="lt-card df-map" aria-labelledby="df-map-title">
        <div className="lt-card-head">
          <h2 id="df-map-title">
            <MapPin /> Preferências por cidade
          </h2>
          <div className="lt-segment" role="group" aria-label="Opção exibida no mapa">
            <button aria-pressed={option === 'first'} onClick={() => setOption('first')}>
              1ª opção
            </button>
            <button aria-pressed={option === 'second'} onClick={() => setOption('second')}>
              2ª opção
            </button>
          </div>
        </div>
        <p>
          {people(count)} em {cities.length} {cities.length === 1 ? 'cidade' : 'cidades'}. A situação é sempre
          definida pela 1ª opção.
        </p>
        {cities.length ? (
          <CityMap cities={cities} />
        ) : (
          <p className="lt-empty" role="status">
            Nenhuma {option === 'first' ? '1ª' : '2ª'} opção para mostrar com esses filtros.
          </p>
        )}
      </section>
      <section className="lt-card ed-panel df-filters" aria-labelledby="df-filters-title">
        <div className="lt-card-head">
          <h2 id="df-filters-title">
            <ClipboardList /> Filtrar mapa e tabela
          </h2>
          <button disabled={!area && !situation && !query} onClick={clear}>
            <RotateCcw size={14} /> Limpar filtros
          </button>
        </div>
        <div className="ed-controls">
          <select aria-label="Área" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Todas as áreas</option>
            {areas.map((a) => (
              <option key={a.code} value={a.code}>
                {a.name}
              </option>
            ))}
          </select>
          <select aria-label="Situação" value={situation} onChange={(e) => setSituation(e.target.value)}>
            <option value="">Todas as situações</option>
            {Object.entries(situations).map(
              ([key, name]) =>
                (key !== 'secondOnly' || students.some((s) => s.situation === key)) && (
                  <option value={key} key={key}>
                    {name}
                  </option>
                ),
            )}
          </select>
          <label className="lt-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Buscar por nome"
              aria-label="Buscar por nome"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
      </section>
      <StudentsTable students={filtered} />
    </>
  );
}

export default function BrasiliaPanel({ base }: { base: Base }) {
  const [students, setStudents] = useState<BrasiliaStudent[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/lotacao', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'brasilia' }),
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) setError(result.error || 'Não foi possível consultar as lotações.');
        else setStudents(result.students);
      } catch {
        if (!controller.signal.aborted) setError('Confira sua conexão e tente novamente.');
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  if (error)
    return (
      <section className="lt-card lt-empty">
        <p role="alert">{error}</p>
        <button
          className="lt-btn"
          onClick={() => {
            setError('');
            setAttempt(attempt + 1);
          }}
        >
          Tentar novamente
        </button>
      </section>
    );
  if (!students) return <p role="status">Consultando as lotações das quatro áreas…</p>;
  return <Results base={base} data={students} />;
}
