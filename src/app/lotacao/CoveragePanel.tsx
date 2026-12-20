import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChartColumn,
  Check,
  Copy,
  Download,
  FileUp,
  Info,
  Pencil,
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
  Search,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import type { Base, Filters } from './model';
import { label, normalize, percent } from './model';
import { Dialog } from './Dialogs';
import {
  areaSeats,
  clearAreaSeats,
  completePlan,
  redistribute,
  importMatrix,
  planMatrix,
  report,
  setSeats,
  shared,
  simulate,
  slotKey,
} from './coverage';
import type { Plan, Scenario, Simulation } from './coverage';
import ExcelButton from './ExcelButton';
import { coverageByArea, coverageByUnit, coverageWorkbook } from './coverageExcel';
import './coverage.css';

function saveCsv(name: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((cell) => '"' + String(cell).replaceAll('"', '""') + '"').join(';'))
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function SeatInput({
  title,
  value,
  onChange,
}: {
  title: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <input
      type="text"
      className="cv-seats"
      inputMode="numeric"
      autoComplete="off"
      aria-label={title}
      maxLength={5}
      placeholder="0"
      value={value || ''}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        if (/^\d{0,5}$/.test(e.target.value)) onChange(Number(e.target.value));
      }}
    />
  );
}
type Unit = Simulation['destinations'][number];
function UnitDialog({
  unit,
  base,
  filters,
  offers,
  onChange,
  close,
}: {
  unit: Unit;
  base: Base;
  filters: Filters;
  offers: Plan;
  onChange: (p: Plan) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(offers);
  function input(area: number, name: string) {
    return (
      <SeatInput
        title={name}
        value={draft[slotKey(unit.id, area)] ?? 0}
        onChange={(n) => setDraft(setSeats(draft, unit.id, area, n))}
      />
    );
  }
  const count = [shared, ...base.areas.map((_, i) => i)].reduce(
    (sum, area) => sum + (draft[slotKey(unit.id, area)] ?? 0),
    0,
  );
  return (
    <Dialog title={label(unit)} onClose={close}>
      <p>
        Vagas gerais aceitam qualquer área. As vagas por área são adicionais e exclusivas da especialidade
        indicada.
      </p>
      <div className="cv-area-line cv-any">
        <b>Vagas gerais</b>
        {input(shared, 'Gerais nesta unidade')}
      </div>
      <div className="cv-area-line cv-area-head">
        <span>Área pericial</span>
        <span>Interesses</span>
        <span>Vagas</span>
      </div>
      {base.areas.map((name, i) => (
        <div key={name} className="cv-area-line">
          <span>{name.replace('Área ', '').replace(' - ', ' · ')}</span>
          <span>{filters.area && filters.area !== name ? '—' : unit.byArea[i].interested}</span>
          {input(i, name)}
        </div>
      ))}
      {filters.area && (
        <p>As demais áreas estão fora do filtro. Alterações nas vagas delas ficam guardadas no cenário.</p>
      )}
      <div className="cv-dialog-actions">
        <strong>{count} vagas no total</strong>
        <ExcelButton
          filename="vagas-da-unidade"
          table={() => ({
            name: 'Vagas da unidade',
            headers: ['Unidade', 'Área pericial', 'Interessados', 'Vagas'],
            rows: [
              [label(unit), 'Gerais', '—', draft[slotKey(unit.id, shared)] ?? 0],
              ...base.areas.map((name, i) => [
                label(unit),
                name,
                filters.area && filters.area !== name ? '—' : unit.byArea[i].interested,
                draft[slotKey(unit.id, i)] ?? 0,
              ]),
            ],
          })}
        />
        <button
          className="lt-btn primary"
          onClick={() => {
            onChange(draft);
            close();
          }}
        >
          <Check />
          Aplicar
        </button>
      </div>
    </Dialog>
  );
}

function Summary({ result }: { result: Simulation }) {
  const { interested, covered, first, second, unassigned, available, unused, responses } = result;
  const breakdown = [
    { name: 'Na 1ª opção', value: first, color: '#61d6c6' },
    { name: 'Na 2ª opção', value: second, color: '#ffce60' },
    { name: 'Sem vaga nas opções', value: unassigned, color: '#75869d' },
  ];
  return (
    <section className="lt-card cv-overview" aria-live="polite" aria-label="Resultado da simulação">
      <h2>
        <UsersRound />
        Alunos atendidos
      </h2>
      <div className="cv-hero">
        <strong>{percent(covered, interested)}</strong>
        <span>
          <b>{covered}</b> de {interested} {interested === 1 ? 'aluno' : 'alunos'}
        </span>
      </div>
      <div className="cv-track" aria-hidden>
        {breakdown.map((b) => (
          <span
            key={b.name}
            style={{ background: b.color, width: (interested ? (100 * b.value) / interested : 0) + '%' }}
          />
        ))}
      </div>
      {interested === 0 ? (
        <p>Ninguém neste grupo informou uma preferência. Revise os filtros.</p>
      ) : (
        <div className="cv-breakdown">
          {breakdown.map((b) => (
            <div key={b.name}>
              <i style={{ background: b.color }} />
              {b.name}
              <b>{b.value}</b>
              <span>{percent(b.value, interested)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="cv-occupancy">
        <h3>Vagas</h3>
        <div>
          <span>Ofertadas</span>
          <b>{available}</b>
        </div>
        <div>
          <span>Ocupadas</span>
          <b>{covered}</b>
        </div>
        <div>
          <span>Sobrando</span>
          <b>{unused}</b>
        </div>
      </div>
      {available > 0 && <p>{percent(covered, available)} das vagas seriam ocupadas.</p>}
      <p>
        Respostas no grupo · {responses}. Sem preferência · {responses - interested}.
      </p>
      {result.eligible < interested && (
        <p>
          {interested - result.eligible} alunos só indicaram opções fora dos filtros e continuam no total de{' '}
          {interested}.
        </p>
      )}
    </section>
  );
}

function UnitTable({
  result,
  scenario,
  scenarioName,
  area,
  edit,
  detail,
  clear,
}: {
  result: Simulation;
  scenario: Scenario;
  scenarioName: string;
  area: number;
  edit: (p: Plan) => void;
  detail: (id: number) => void;
  clear: () => void;
}) {
  const { offers, example } = scenario;
  const general = area === shared;
  const mixed = result.destinations.some((u) => (general ? u.reserved > 0 : u.available > u.reserved));
  const [editing, setEditing] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [byArea, setByArea] = useState(false);
  const query = normalize(search);
  const units = result.destinations
    .filter(
      (u) =>
        normalize(label(u)).includes(query) &&
        // Keep the row in place while typing even if its offer or suggestion changes.
        (!filter ||
          u.id === editing ||
          (filter === 'offers' && u.available > 0) ||
          (filter === 'idle' && u.available > u.covered) ||
          (filter === 'gap' && u.suggested > 0) ||
          (filter === 'interest' && u.interested > 0)),
    )
    .sort((a, b) => b.interested - a.interested || a.city.localeCompare(b.city, 'pt-BR'));
  return (
    <section className="lt-card cv-units" aria-label="Simulação de vagas">
      <div className="lt-card-head">
        <h2>
          <ChartColumn />
          {byArea ? 'Resultado por área' : 'Vagas por unidade'}
        </h2>
        <div className="cv-actions">
          <ExcelButton
            filename={
              'cobertura-' + scenarioName + (example ? '-exemplo' : '') + (byArea ? '-areas' : '-unidades')
            }
            disabled={byArea ? !result.areas.length : !units.length}
            table={() =>
              byArea ? coverageByArea(result) : coverageByUnit(units, general ? '' : result.areas[0].name)
            }
          />
          {!byArea && (
            <button className="cv-clear" onClick={clear} disabled={!areaSeats(offers, area)}>
              <RotateCcw size={14} />
              {general ? 'Zerar vagas gerais' : 'Zerar vagas'}
            </button>
          )}
          {general && (
            <div className="lt-segment small">
              <button aria-pressed={!byArea} onClick={() => setByArea(false)}>
                Por unidade
              </button>
              <button aria-pressed={byArea} onClick={() => setByArea(true)}>
                Por área
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="cv-filter">
        <p role="status" aria-atomic="true">
          <b className="cv-mint">
            {result.interested ? (
              <>
                {result.covered} de {result.interested} atendidos (
                {percent(result.covered, result.interested)})
              </>
            ) : (
              'Sem interessados neste grupo'
            )}
          </b>{' '}
          · {result.available} {result.available === 1 ? 'vaga' : 'vagas'}
        </p>
        {!byArea && (
          <>
            <label className="lt-search">
              <Search size={15} />
              <input
                type="search"
                placeholder="Cidade, UF ou unidade"
                aria-label="Buscar no resultado"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select aria-label="Exibir unidades" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Todas as unidades</option>
              <option value="interest">Com interesse</option>
              <option value="offers">Com vagas</option>
              <option value="idle">Com vagas ociosas</option>
              <option value="gap">Com sugestão de vagas</option>
            </select>
          </>
        )}
      </div>
      {example && <p className="cv-warning">Este cenário inclui vagas de exemplo.</p>}
      {general && (
        <p>
          As vagas gerais podem ser ocupadas por alunos de qualquer área. As reservadas são exclusivas de cada
          área.
        </p>
      )}
      {!general && mixed && (
        <p className="cv-warning">
          O cálculo inclui todas as vagas gerais. Consulte “Resultado geral” para considerar a disputa entre
          as áreas.
        </p>
      )}
      {byArea ? (
        <div className="cv-table">
          <table>
            <thead>
              <tr>
                <th>Área pericial</th>
                <th>Interessados</th>
                <th>Reservadas</th>
                <th>1ª opção</th>
                <th>2ª opção</th>
                <th>Atendidos</th>
                <th>Cobertura</th>
                <th>Sem atendimento</th>
              </tr>
            </thead>
            <tbody>
              {result.areas.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{a.interested}</td>
                  <td>{a.reserved}</td>
                  <td>{a.first}</td>
                  <td>{a.second}</td>
                  <td>{a.covered}</td>
                  <td className="cv-mint">{percent(a.covered, a.interested)}</td>
                  <td>{a.interested - a.covered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="cv-table cv-distribution" key={search + '/' + filter}>
            <table aria-label="Vagas e cobertura por unidade">
              <thead>
                <tr>
                  <th>Unidade</th>
                  <th className="cv-quantity">
                    <Pencil size={12} aria-hidden />
                    {general ? 'Vagas gerais' : mixed ? 'Vagas da área' : 'Vagas'}
                  </th>
                  <th className="cv-compact">Atendidos</th>
                  {mixed && <th>{general ? 'Reservadas' : 'Gerais'}</th>}
                  {mixed && <th>Oferta</th>}
                  <th>Interessados</th>
                  <th>1ª atendida</th>
                  <th>2ª atendida</th>
                  <th className="cv-wide">Atendidos</th>
                  <th className="cv-wide">Cobertura local</th>
                  <th>Ociosas</th>
                  <th>Sugestão</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const name = label(u);
                  const value = offers[slotKey(u.id, area)] ?? 0;
                  const coverage = percent(u.covered, u.interested);
                  return (
                    <tr key={u.id} className={value ? 'cv-filled' : undefined}>
                      <td>
                        <button
                          className="cv-unit"
                          aria-label={'Detalhar vagas em ' + name}
                          onClick={() => detail(u.id)}
                        >
                          {name}
                        </button>
                      </td>
                      <td
                        className="cv-quantity"
                        onFocus={() => setEditing(u.id)}
                        onBlur={() => setEditing(null)}
                      >
                        <SeatInput
                          title={(general ? 'Vagas gerais em ' : 'Vagas da área em ') + name}
                          value={value}
                          onChange={(n) => edit(setSeats(offers, u.id, area, n))}
                        />
                      </td>
                      <td className="cv-compact">
                        {u.covered} de {u.interested}
                        <b className="cv-mint">{coverage}</b>
                      </td>
                      {mixed && <td>{u.available - value}</td>}
                      {mixed && (
                        <td>
                          <b>{u.available}</b>
                        </td>
                      )}
                      <td>{u.interested}</td>
                      <td>{u.first}</td>
                      <td>{u.second}</td>
                      <td className="cv-wide">
                        <b>{u.covered}</b>
                      </td>
                      <td className="cv-wide cv-mint">{coverage}</td>
                      <td>{u.available - u.covered}</td>
                      <td className="lt-gold">{u.suggested ? '+' + u.suggested : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!units.length && <p className="lt-empty">Nenhuma unidade corresponde à busca.</p>}
          <p>
            Cada aluno ocupa uma única vaga. A cobertura local considera os alunos que indicaram a unidade.
          </p>
        </>
      )}
      {result.excludedSeats > 0 && <p>Vagas preservadas fora desta simulação · {result.excludedSeats}</p>}
    </section>
  );
}

function AreaPicker({
  result,
  offers,
  select,
  name,
}: {
  result: Simulation;
  offers: Plan;
  select: (area: string) => void;
  name: string;
}) {
  const total = Object.values(offers).reduce((n, v) => n + v, 0);
  const header = 'Cenário ' + name;
  return (
    <section className="cv-picker">
      <div className="cv-heading">
        <h2>
          <span className="cv-number">1</span>Escolha a área pericial
        </h2>
        {total > 0 && (
          <span>
            {header} · {total} {total === 1 ? 'vaga distribuída' : 'vagas distribuídas'}
          </span>
        )}
      </div>
      <p>
        {result.responses === 0
          ? 'Nenhuma resposta reúne as condições escolhidas.'
          : result.interested === 0
            ? 'Nenhum aluno deste grupo informou uma lotação.'
            : `Alunos com preferência de lotação · ${result.interested} de ${result.responses}`}
      </p>
      <div className="cv-cards">
        {result.areas.map((a) => {
          const [code, subject] = a.name.split(' - ');
          const seats = areaSeats(offers, a.id);
          return (
            <button key={a.id} onClick={() => select(a.name)}>
              <span className="cv-code">
                {code}
                <ArrowRight size={16} />
              </span>
              <b>{subject || a.name}</b>
              <span className="cv-meta">
                <UsersRound size={14} />
                {a.interested} {a.interested === 1 ? 'interessado' : 'interessados'}
                {seats > 0 && (
                  <em>
                    {seats} {seats === 1 ? 'vaga' : 'vagas'}
                  </em>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <button className="lt-btn" onClick={() => select('')}>
        <ChartColumn />
        {total ? 'Ver resultado geral' : 'Ver todas as áreas'}
        <ArrowRight />
      </button>
    </section>
  );
}

type Props = {
  picking: boolean;
  selectArea: (area: string) => void;
  base: Base;
  filters: Filters;
  allowSecond: boolean;
  visible: boolean;
};
const blank = (): Scenario => ({ offers: {}, example: false });
export default function Coverage({ base, filters, allowSecond, visible, picking, selectArea }: Props) {
  const [plans, setPlans] = useState([blank(), blank()]);
  const [index, setIndex] = useState(0);
  const [unit, setUnit] = useState<number | null>(null);
  const [compare, setCompare] = useState(false);
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const names = ['A', 'B'];
  const active = plans[index],
    other = 1 - index;
  const results = useMemo(
    () => (visible ? plans.map((p) => simulate(base, filters, p.offers, allowSecond)) : []),
    [visible, plans, base, filters, allowSecond],
  );
  const result = results[index];
  if (!visible) return null;
  if (picking)
    return <AreaPicker result={result} offers={active.offers} select={selectArea} name={names[index]} />;
  const transfer = redistribute(active.offers, result);
  const detail = result.destinations.find((u) => u.id === unit);
  function change(plan: Scenario, target = index, confirm = false) {
    if (
      confirm &&
      Object.keys(plans[target].offers).length &&
      !window.confirm('Substituir todas as vagas do cenário ' + names[target] + '?')
    )
      return;
    setMessage('');
    if (target !== index) setCompare(true);
    setPlans(plans.map((p, i) => (i === target ? plan : p)));
    if (target !== index || confirm)
      requestAnimationFrame(() => document.querySelector('.cv-units')?.scrollIntoView({ block: 'start' }));
    setIndex(target);
  }
  function edit(offers: Plan) {
    change({ offers, example: active.example && Object.keys(offers).length > 0 });
  }
  async function upload(f?: File) {
    if (!f) return;
    try {
      if (f.size > 1000000) throw Error('O arquivo de vagas deve ter até 1 MB.');
      change({ offers: importMatrix(await f.text(), base), example: false }, index, true);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  const area = base.areas.indexOf(filters.area);
  function clearArea() {
    const offers = clearAreaSeats(active.offers, area);
    if (
      window.confirm(
        area === shared
          ? 'Zerar as vagas gerais? As vagas por área serão mantidas.'
          : 'Zerar apenas as vagas de ' + filters.area + '?',
      )
    )
      edit(offers);
  }
  function example() {
    const offers = Object.fromEntries(
      result.destinations.filter((u) => u.interested > 0).map((u) => [slotKey(u.id, area), 1]),
    );
    change({ offers, example: true });
  }
  return (
    <>
      {compare && (
        <div className="cv-scenarios">
          <div className="lt-segment small">
            {names.map((name, i) => (
              <button
                key={name}
                aria-pressed={index === i}
                onClick={() => {
                  setIndex(i);
                  setMessage('');
                }}
              >
                Cenário {name}
              </button>
            ))}
          </div>
          <p>Editando o cenário {names[index]}. O outro cenário fica guardado.</p>
          <button className="lt-btn" onClick={() => change(active, other, true)}>
            <Copy />
            Copiar para {names[other]}
          </button>
        </div>
      )}
      {!compare && index === 1 && <p>Você está editando o cenário B.</p>}
      <UnitTable
        key={index + '/' + area}
        result={result}
        scenario={active}
        scenarioName={names[index]}
        area={area}
        edit={edit}
        detail={setUnit}
        clear={clearArea}
      />
      <details className="cv-advanced">
        <summary>
          <SlidersHorizontal size={15} />
          Opções avançadas
          <ChevronDown size={15} />
        </summary>
        <div className="cv-workspace">
          <Summary result={result} />
          <div className="cv-results">
            {compare && (
              <section className="lt-card cv-comparison">
                <h2>Comparar cenários</h2>
                {results.map((r, i) => (
                  <div key={i}>
                    <span>
                      {names[i]} · {r.available} vagas
                    </span>
                    <b>
                      {r.covered} atendidos ({percent(r.covered, r.interested)})
                    </b>
                  </div>
                ))}
                <p>
                  {result.covered === results[other].covered
                    ? 'Os dois cenários atendem a mesma quantidade de alunos.'
                    : 'O cenário ' +
                      names[result.covered > results[other].covered ? index : other] +
                      ' atende mais ' +
                      Math.abs(result.covered - results[other].covered) +
                      (Math.abs(result.covered - results[other].covered) === 1 ? ' aluno.' : ' alunos.')}
                </p>
              </section>
            )}
            <button
              className="lt-btn cv-compare-toggle"
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
            >
              <Copy />
              {compare ? 'Fechar comparação · Editando ' + names[index] : 'Comparar com outro cenário'}
            </button>
            {!Object.keys(active.offers).length && (
              <button className="lt-btn" disabled={!result.eligible} onClick={example}>
                <Sparkles />
                Testar exemplo
              </button>
            )}
          </div>
        </div>
        <details className="lt-card cv-drawer">
          <summary>
            <FileUp size={18} />
            Importar vagas e baixar planilhas
            <ChevronDown size={16} />
          </summary>
          <p>
            Use “Baixar vagas” para obter o modelo CSV de importação. O Excel reúne o resultado e o quadro
            completo de vagas do cenário.
          </p>
          <div className="cv-controls">
            <button
              className="lt-btn"
              onClick={() => change(blank(), index, true)}
              disabled={!Object.keys(active.offers).length}
            >
              <RotateCcw />
              Zerar cenário inteiro
            </button>
            <button
              className="lt-btn"
              onClick={() => saveCsv('ofertas-' + names[index], planMatrix(base, active.offers))}
            >
              <Download />
              Baixar vagas
            </button>
            <input
              type="file"
              ref={file}
              accept=".csv,.tsv"
              hidden
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button className="lt-btn" onClick={() => file.current?.click()}>
              <FileUp />
              Importar vagas
            </button>
            <button
              className="lt-btn cv-export"
              onClick={() =>
                saveCsv('cobertura-' + names[index] + (active.example ? '-exemplo' : ''), [
                  ['Cenário ' + names[index], active.example ? 'Exemplo hipotético' : 'Simulação de oferta'],
                  ...report(result, filters, allowSecond, base),
                  [],
                  ['Remanejamento possível', 'Origem', 'Destino', 'Vagas'],
                  ...transfer.moves.map((m) => [m.area, m.from, m.to, m.n]),
                ])
              }
            >
              <Download />
              Resultado CSV
            </button>
            <ExcelButton
              filename={'simulacao-' + names[index] + (active.example ? '-exemplo' : '')}
              table={() =>
                coverageWorkbook(base, filters, allowSecond, names[index], active, result, transfer.moves)
              }
            />
          </div>

          {message && <p role="alert">{message}</p>}
        </details>
        {(transfer.moved > 0 || result.suggested > 0) && (
          <details className="lt-card cv-drawer">
            <summary>
              <Sparkles size={18} />
              Como atender mais alunos?
              <ChevronDown size={16} />
            </summary>
            {transfer.moved > 0 && (
              <section className="cv-proposal">
                <div>
                  <h3>Com o mesmo total de vagas</h3>
                  <p>
                    Se a DITEC puder mudar o destino de {transfer.moved}{' '}
                    {transfer.moved === 1 ? 'vaga ociosa' : 'vagas ociosas'}, a cobertura sobe para{' '}
                    {result.covered + transfer.moved} de {result.interested} (
                    {percent(result.covered + transfer.moved, result.interested)}), mantendo as reservas por
                    área.
                  </p>
                  <details>
                    <summary>Ver movimentações sugeridas</summary>
                    {transfer.moves.map((m, i) => (
                      <p key={i}>
                        {m.n} · {m.area} · {m.from} → {m.to}
                      </p>
                    ))}
                  </details>
                </div>
                <button
                  className="lt-btn"
                  onClick={() => change({ offers: transfer.offers, example: active.example }, other, true)}
                >
                  Realocar no cenário {names[other]} <ArrowRight />
                </button>
              </section>
            )}
            {result.suggested > 0 && (
              <section className="cv-proposal">
                <div>
                  <h3>Com vagas adicionais</h3>
                  <p>
                    Mantendo as ofertas atuais e acrescentando {result.suggested}{' '}
                    {result.suggested === 1 ? 'vaga' : 'vagas'} no total, seria possível atender{' '}
                    {result.eligible} de {result.interested} interessados (
                    {percent(result.eligible, result.interested)}). Veja uma distribuição possível na coluna
                    “Sugestão” do resultado por unidade.
                  </p>
                </div>
                <button
                  className="lt-btn"
                  onClick={() =>
                    change(
                      { offers: completePlan(active.offers, result), example: active.example },
                      other,
                      true,
                    )
                  }
                >
                  Simular no cenário {names[other]}
                  <ArrowRight />
                </button>
              </section>
            )}
          </details>
        )}
        <details className="lt-method">
          <summary>
            <Info size={15} />
            Como a cobertura é calculada?
          </summary>
          <p>
            A simulação procura atender o maior número de alunos e, em caso de empate, prioriza a primeira
            opção. Cada resposta representa um aluno e cada vaga atende no máximo um aluno. Uma unidade
            repetida vale como 1ª opção.
          </p>
          <p>
            Quem respondeu “Não” à participação no CFP fica fora da simulação. A cobertura considera os alunos
            do grupo filtrado que informaram alguma preferência. Região, UF, unidade e tipo de escolha limitam
            as vagas e os destinos aceitos. O filtro de área disponibiliza todas as vagas gerais para o grupo
            selecionado.
          </p>
          <p>
            A sugestão acrescenta uma vaga por aluno ainda sem atendimento no primeiro destino permitido que
            ele indicou. Não há preferência de classificação ou regra de desempate individual. Diferentes
            distribuições podem alcançar a mesma cobertura.
          </p>
          <p>
            A realocação desloca somente vagas ociosas para destinos com alunos sem atendimento, sem mudar a
            área de reserva. O Excel da tabela respeita a busca e os filtros. Em “Importar vagas e baixar
            planilhas”, os resultados seguem os filtros do painel e o quadro de vagas inclui todas as unidades
            e áreas do cenário.
          </p>
        </details>
      </details>
      {detail && (
        <UnitDialog
          base={base}
          unit={detail}
          offers={active.offers}
          filters={filters}
          onChange={edit}
          close={() => setUnit(null)}
        />
      )}
    </>
  );
}
