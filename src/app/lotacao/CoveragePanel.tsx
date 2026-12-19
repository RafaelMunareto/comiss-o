import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChartColumn,
  Check,
  Copy,
  Download,
  FileUp,
  Info,
  Plus,
  Minus,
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
import { useSimulationTxt } from './useSimulationTxt';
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
          <b>{covered}</b> de {interested} alunos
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

function OfferEditor({
  result,
  offers,
  area,
  edit,
  detail,
  clear,
  example,
  isExample,
  selectArea,
}: {
  result: Simulation;
  offers: Plan;
  area: number;
  edit: (p: Plan) => void;
  detail: (id: number) => void;
  clear: () => void;
  example: () => void;
  isExample: boolean;
  selectArea: (area: string) => void;
}) {
  const [editGeneral, setEditGeneral] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyOffers, setOnlyOffers] = useState(false);
  const units = result.destinations
    .filter((u) => normalize(label(u)).includes(normalize(search)) && (!onlyOffers || u.available > 0))
    .sort((a, b) => b.interested - a.interested || a.city.localeCompare(b.city, 'pt-BR'));
  const max = Math.max(1, ...result.destinations.map((u) => u.interested));
  const hasPlan = areaSeats(offers, area) > 0;
  const general = area === shared;
  if (general && !editGeneral) {
    const sharedSeats = result.available - result.areas.reduce((sum, a) => sum + a.reserved, 0);
    return (
      <section className="lt-card cv-totals">
        <div className="cv-heading">
          <h2>
            <ChartColumn />
            Resultado por área
          </h2>
          <button onClick={() => setEditGeneral(true)}>
            Editar vagas gerais
            <ArrowRight size={14} />
          </button>
        </div>
        <p>
          {sharedSeats > 0 &&
            'As áreas compartilham ' +
              sharedSeats +
              (sharedSeats === 1 ? ' vaga geral. ' : ' vagas gerais. ')}
          Selecione uma área para ajustar as vagas exclusivas.
        </p>
        {isExample && <p className="cv-warning">Este cenário inclui vagas de exemplo.</p>}
        {result.excludedSeats > 0 && <p>Vagas preservadas fora desta simulação · {result.excludedSeats}.</p>}
        <div className="cv-totals-list">
          {[...result.areas]
            .sort((a, b) => b.reserved - a.reserved || b.covered - a.covered)
            .map((a) => (
              <button key={a.id} onClick={() => selectArea(a.name)}>
                <span>
                  <b>{a.name}</b>
                  <small>
                    {a.reserved} {a.reserved === 1 ? 'vaga exclusiva' : 'vagas exclusivas'}
                  </small>
                </span>
                <span>
                  <b>{percent(a.covered, a.interested)}</b>
                  <small>
                    {a.covered} de {a.interested} atendidos
                  </small>
                </span>
                <ArrowRight size={15} />
              </button>
            ))}
        </div>
      </section>
    );
  }
  return (
    <section className="lt-card cv-editor" aria-label="Informar vagas por unidade">
      <div className="cv-heading">
        <h2>
          {general ? (
            'Vagas gerais'
          ) : (
            <>
              <span className="cv-number">2</span>Distribua as vagas
            </>
          )}
        </h2>
        {hasPlan ? (
          <button onClick={clear}>
            <RotateCcw size={14} />
            Zerar vagas
          </button>
        ) : (
          !Object.keys(offers).length && (
            <button disabled={!result.eligible} onClick={example}>
              <Sparkles size={14} />
              Testar exemplo
            </button>
          )
        )}
      </div>
      {general && (
        <button className="cv-back" onClick={() => setEditGeneral(false)}>
          Voltar ao resultado geral
        </button>
      )}
      <p>
        {general
          ? 'Estas vagas podem ser ocupadas por alunos de qualquer área.'
          : 'Digite as vagas desta área ou use + e −. O resultado muda na hora.'}
      </p>
      {!general && result.destinations.some((u) => u.available > u.reserved) && (
        <p className="cv-warning">
          Esta simulação inclui todas as vagas gerais disponíveis para a área. Veja o resultado geral para
          considerar a disputa entre as áreas.
        </p>
      )}
      {isExample && <p className="cv-warning">Este cenário inclui vagas de exemplo.</p>}
      {result.excludedSeats > 0 && (
        <p className="cv-warning">Vagas preservadas fora desta simulação · {result.excludedSeats}.</p>
      )}
      <div className="cv-search">
        <label className="lt-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Buscar cidade, UF ou unidade"
            aria-label="Buscar oferta"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button className="lt-btn" aria-pressed={onlyOffers} onClick={() => setOnlyOffers(!onlyOffers)}>
          Só com vagas
        </button>
      </div>
      <div className="cv-unit-list" key={search + onlyOffers + area}>
        <div className="cv-row cv-head">
          <span>Unidade</span>
          <span>Interessados</span>
          <span>{general ? 'Vagas gerais' : 'Vagas da área'}</span>
          <span>Atendidos</span>
        </div>
        {units.map((u) => {
          const value = offers[slotKey(u.id, area)] ?? 0;
          const change = (n: number) => edit(setSeats(offers, u.id, area, n));
          const name = label(u);
          const extra = u.available - value;
          return (
            <div key={u.id} className={'cv-row' + (u.available ? ' cv-filled' : '')}>
              <div className="cv-place">
                <button aria-label={'Vagas por área em ' + name} onClick={() => detail(u.id)}>
                  {u.city}/{u.uf} <small>{u.type}</small>
                </button>
                {general || extra ? (
                  <button
                    className="cv-area-link"
                    aria-label={'Detalhar vagas em ' + name}
                    onClick={() => detail(u.id)}
                  >
                    {extra
                      ? '+' + extra + (general ? ' por área' : extra === 1 ? ' geral' : ' gerais')
                      : 'Editar por área'}
                  </button>
                ) : (
                  <span className="cv-area-link">
                    {u.firstDemand} em 1ª · {u.secondDemand} em 2ª
                  </span>
                )}
              </div>
              <div className="cv-demand">
                {u.interested}
                <span>{u.interested === 1 ? ' interessado' : ' interessados'}</span>
                <div aria-hidden>
                  <i style={{ width: (100 * u.interested) / max + '%' }} />
                </div>
              </div>
              <div className="cv-stepper">
                <button
                  disabled={!value}
                  aria-label={'Retirar vaga em ' + name}
                  onClick={() => change(value - 1)}
                >
                  <Minus size={16} />
                </button>
                <SeatInput
                  title={(general ? 'Vagas gerais em ' : 'Vagas da área em ') + name}
                  value={value}
                  onChange={change}
                />
                <button
                  disabled={value >= 99999}
                  aria-label={'Adicionar vaga em ' + name}
                  onClick={() => change(value + 1)}
                >
                  <Plus size={16} />
                </button>
              </div>
              <div className="cv-assigned">
                <b>{u.covered}</b>
                <span>{u.covered === 1 ? ' atendido' : ' atendidos'}</span>
              </div>
            </div>
          );
        })}
        {!units.length && (
          <p className="cv-empty">
            {onlyOffers
              ? 'Nenhuma unidade com vagas nesta busca. Desmarque “Só com vagas” para ver as demais.'
              : 'Nenhuma unidade encontrada. Confira a busca e os filtros.'}
          </p>
        )}
      </div>
      <p className="cv-footnote">Um aluno pode indicar duas unidades, mas ocupa uma única vaga.</p>
    </section>
  );
}

function UnitTable({ result }: { result: Simulation }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [byArea, setByArea] = useState(false);
  const units = result.destinations
    .filter(
      (u) =>
        normalize(label(u)).includes(normalize(search)) &&
        (!filter ||
          (filter === 'offers' && u.available > 0) ||
          (filter === 'idle' && u.available > u.covered) ||
          (filter === 'gap' && u.suggested > 0) ||
          (filter === 'interest' && u.interested > 0)),
    )
    .sort((a, b) => b.interested - a.interested || a.city.localeCompare(b.city, 'pt-BR'));
  return (
    <section className="cv-units">
      <div className="lt-card-head">
        <h2>
          <ChartColumn />
          Resultado detalhado
        </h2>
        <div className="lt-segment small">
          <button aria-pressed={!byArea} onClick={() => setByArea(false)}>
            Por unidade
          </button>
          <button aria-pressed={byArea} onClick={() => setByArea(true)}>
            Por área
          </button>
        </div>
      </div>
      {byArea ? (
        <>
          <p>
            As vagas gerais são compartilhadas. A coluna “Reservadas” mostra apenas a oferta exclusiva de cada
            área.
          </p>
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
        </>
      ) : (
        <>
          <div className="cv-filter">
            <p>
              <b className="cv-mint">
                {result.covered} de {result.interested} atendidos (
                {percent(result.covered, result.interested)})
              </b>{' '}
              · {result.available} vagas.
            </p>
            <label className="lt-search">
              <Search size={15} />
              <input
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
          </div>
          <div className="cv-table">
            <table>
              <thead>
                <tr>
                  <th>Unidade</th>
                  <th>Gerais</th>
                  <th>Por área</th>
                  <th>Oferta</th>
                  <th>Interessados</th>
                  <th>1ª atendida</th>
                  <th>2ª atendida</th>
                  <th>Atendidos</th>
                  <th>Cobertura local</th>
                  <th>Ociosas</th>
                  <th>Sugestão</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id}>
                    <td>{label(u)}</td>
                    <td>{u.available - u.reserved}</td>
                    <td>{u.reserved}</td>
                    <td>
                      <b>{u.available}</b>
                    </td>
                    <td>{u.interested}</td>
                    <td>{u.first}</td>
                    <td>{u.second}</td>
                    <td>{u.covered}</td>
                    <td className="cv-mint">{percent(u.covered, u.interested)}</td>
                    <td>{u.available - u.covered}</td>
                    <td className="lt-gold">{u.suggested ? '+' + u.suggested : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!units.length && <p className="lt-empty">Nenhuma unidade corresponde à busca.</p>}
          <p>
            {units.length} unidades · A cobertura local divide os atendidos nesta unidade pelos que a
            indicaram. Uma pessoa pode aparecer na procura de duas unidades, mas só ocupa uma vaga.
          </p>
        </>
      )}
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
      <p>Os números mostram quantos alunos de cada área indicaram pelo menos uma unidade.</p>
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
  const txt = useSimulationTxt(
    base,
    filters,
    active,
    names[index],
    allowSecond,
    picking ? undefined : result,
  );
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
      requestAnimationFrame(() =>
        document.querySelector('.cv-workspace')?.scrollIntoView({ block: 'nearest' }),
      );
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
      <div className="cv-workspace">
        <OfferEditor
          key={index + '/' + area}
          result={result}
          offers={active.offers}
          area={area}
          edit={edit}
          detail={setUnit}
          clear={clearArea}
          example={example}
          isExample={active.example}
          selectArea={selectArea}
        />
        <aside className="cv-results">
          <Summary result={result} />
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
          {txt}
        </aside>
        <div className="cv-mobile-total" aria-live="polite">
          <div>
            <b>
              {result.covered} de {result.interested} atendidos
            </b>
            <span>
              {result.available} {result.available === 1 ? 'vaga' : 'vagas'} · {result.unused} sobrando
            </span>
          </div>
          <strong>{percent(result.covered, result.interested)}</strong>
          <button onClick={() => document.querySelector('.cv-overview')?.scrollIntoView({ block: 'start' })}>
            Detalhes <ChevronDown size={14} />
          </button>
        </div>
      </div>
      <details className="lt-card cv-drawer">
        <summary>
          <ChartColumn size={18} />
          Ver resultado por unidade e área
          <ChevronDown size={16} />
        </summary>
        <UnitTable result={result} />
      </details>
      <details className="lt-card cv-drawer">
        <summary>
          <FileUp size={18} />
          Importar vagas e baixar planilhas
          <ChevronDown size={16} />
        </summary>
        <p>
          Baixe o quadro de vagas para preencher ou guardar o cenário {names[index]}. Importe esse CSV para
          reabrir a simulação.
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
            Exportar resultado
          </button>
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
          opção. Cada resposta representa um aluno e cada vaga atende no máximo um aluno. Uma unidade repetida
          vale como 1ª opção.
        </p>
        <p>
          Área, sub judice, CFP e final de fila definem quem participa. A cobertura usa como base todos os
          alunos do grupo que informaram alguma preferência. Região, UF, unidade e tipo de escolha limitam as
          vagas e os destinos aceitos. O filtro de área disponibiliza todas as vagas gerais para o grupo
          selecionado.
        </p>
        <p>
          A sugestão acrescenta uma vaga por aluno ainda sem atendimento no primeiro destino permitido que ele
          indicou. Não há preferência de classificação ou regra de desempate individual. Diferentes
          distribuições podem alcançar a mesma cobertura.
        </p>
        <p>
          A realocação desloca somente vagas ociosas para destinos com alunos sem atendimento, sem mudar a
          área de reserva. O CSV de vagas inclui todas as unidades e áreas do cenário, mesmo fora dos filtros.
          A exportação do resultado segue os filtros do painel. A busca da tabela serve apenas para localizar
          linhas.
        </p>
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
