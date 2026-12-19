import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  ChartColumn,
  Check,
  Copy,
  Download,
  FileUp,
  Info,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  UsersRound,
} from 'lucide-react';
import type { Base, Filters } from './model';
import { label, normalize, percent } from './model';
import { Dialog } from './Dialogs';
import {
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
function SeatInput({ title, value, onChange }: { title: string; value: number; onChange: (n: number) => void }) {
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

function Summary({ result, compare, other }: { result: Simulation; compare: Simulation; other: string }) {
  const { interested, covered, first, second, unassigned, available, unused, responses } = result;
  const change = covered - compare.covered;
  const breakdown = [
    { name: '1ª opção', value: first, color: '#5ad6bf' },
    { name: '2ª opção', value: second, color: '#f7ca65' },
    { name: 'Sem atendimento', value: unassigned, color: '#8593aa' },
  ];
  return (
    <section className="cv-overview" aria-live="polite" aria-label="Resultados da simulação">
      <div className="lt-card cv-covered">
        <div className="lt-card-head">
          <h2>
            <UsersRound />
            Cobertura do interesse
          </h2>
          <span>{interested} com preferência</span>
        </div>
        <div className="cv-hero">
          <strong>{percent(covered, interested)}</strong>
          <span>
            <b>{covered}</b> de <b>{interested}</b> atendidos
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
        <div className="cv-legend">
          {breakdown.map((b) => (
            <div key={b.name}>
              <span>
                <i style={{ background: b.color }} />
                {b.name}
              </span>
              <b>
                {b.value} <small>{percent(b.value, interested)}</small>
              </b>
            </div>
          ))}
        </div>
        <p>
          {responses} respostas no grupo · {responses - interested} sem preferência ficam fora do cálculo.
        </p>
        {result.eligible < interested && (
          <p>
            O total de interessados inclui {result.outside} com escolhas só fora dos destinos filtrados
            {interested - result.eligible - result.outside > 0 &&
              ' e ' + (interested - result.eligible - result.outside) + ' com apenas a 2ª opção no recorte'}
            .
          </p>
        )}
      </div>
      <div className="lt-card cv-occupied">
        <div className="lt-card-head">
          <h2>
            <BriefcaseBusiness />
            Ocupação das vagas
          </h2>
        </div>
        <div className="cv-fill">
          <div
            className="cv-donut"
            style={{
              background:
                'conic-gradient(#ffce60 ' + (available ? (100 * covered) / available : 0) + '%, #263443 0)',
            }}
          >
            <b>{percent(covered, available)}</b>
          </div>
          <div>
            <p>
              Ofertadas <b>{available}</b>
            </p>
            <p>
              Ocupadas <b>{covered}</b>
            </p>
            <p>
              Ociosas <b>{unused}</b>
            </p>
          </div>
        </div>
        <div className="cv-compare">
          <span>
            Cenário {other} · {compare.available} vagas
          </span>
          <b>
            {compare.covered} atendidos · {percent(compare.covered, compare.interested)}
          </b>
        </div>
        <p>
          {change === 0
            ? 'Mesma cobertura nos dois cenários.'
            : Math.abs(change) +
              ' atendimento' +
              (Math.abs(change) === 1 ? '' : 's') +
              (change > 0 ? ' a mais' : ' a menos') +
              ' que no cenário ' +
              other +
              '.'}
        </p>
      </div>
    </section>
  );
}

function UnitTable({
  result,
  offers,
  edit,
  detail,
}: {
  result: Simulation;
  offers: Plan;
  edit: (p: Plan) => void;
  detail: (n: number) => void;
}) {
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
    <section className="lt-card cv-units">
      <div className="lt-card-head">
        <h2>
          <ChartColumn />
          Oferta e procura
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
                {result.covered} de {result.interested} atendidos ({percent(result.covered, result.interested)})
              </b>{' '}
              · {result.available} vagas. Edite “Gerais” ou reserve vagas adicionais em “Por área”.
            </p>
            <label className="lt-search">
              <Search size={15} />
              <input
                placeholder="Cidade, UF ou unidade"
                aria-label="Buscar oferta"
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
                    <td>
                      <button onClick={() => detail(u.id)}>
                        {u.city}/{u.uf} <small>{u.type}</small>
                      </button>
                    </td>
                    <td>
                      <SeatInput
                        title={'Vagas gerais em ' + label(u)}
                        value={offers[slotKey(u.id, shared)] ?? 0}
                        onChange={(n) => edit(setSeats(offers, u.id, shared, n))}
                      />
                    </td>
                    <td>
                      <button
                        className="cv-reserve"
                        aria-label={'Vagas por área em ' + label(u)}
                        onClick={() => detail(u.id)}
                      >
                        {u.reserved || <Plus size={14} />} <span>Por área</span>
                      </button>
                    </td>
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
            {units.length} unidades · A cobertura local divide os atendidos nesta unidade pelos que a indicaram.
            Uma pessoa pode aparecer na procura de duas unidades, mas só ocupa uma vaga.
          </p>
        </>
      )}
    </section>
  );
}

type Props = { base: Base; filters: Filters; allowSecond: boolean; visible: boolean };
const blank = (): Scenario => ({ offers: {}, example: false });
export default function Coverage({ base, filters, allowSecond, visible }: Props) {
  const [plans, setPlans] = useState([blank(), blank()]);
  const [index, setIndex] = useState(0);
  const [unit, setUnit] = useState<number | null>(null);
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
  const txt = useSimulationTxt(base, filters, active, names[index], allowSecond, result);
  if (!visible) return null;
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
    setPlans(plans.map((p, i) => (i === target ? plan : p)));
    setIndex(target);
  }
  function edit(offers: Plan) {
    change({ offers, example: active.example });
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
  function example() {
    const offers = Object.fromEntries(
      result.destinations.filter((u) => u.interested > 0).map((u) => [slotKey(u.id, shared), 1]),
    );
    change({ offers, example: true }, index, true);
  }
  return (
    <>
      <section className="lt-card cv-toolbar">
        <div className="cv-controls">
          <div className="lt-segment small">
            {names.map((name, i) => (
              <button
                key={name}
                aria-pressed={index === i}
                onClick={() => {
                  setMessage('');
                  setIndex(i);
                }}
              >
                Cenário {name}
              </button>
            ))}
          </div>
          <button className="lt-btn" onClick={() => change(active, other, true)}>
            <Copy />
            Copiar para {names[other]}
          </button>
          <button
            className="lt-btn"
            onClick={() => change(blank(), index, true)}
            disabled={!Object.keys(active.offers).length}
          >
            <RotateCcw />
            Zerar
          </button>
          <div className="cv-space" />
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
        <p>
          Edite a oferta na tabela ou preencha o CSV de “Baixar vagas”. Guarde o CSV para reabrir o cenário depois.
        </p>
        {txt}
        {message && <p role="alert">{message}</p>}
        {result.excludedSeats > 0 && (
          <p>{result.excludedSeats} vagas fora dos filtros foram preservadas e não entram nesta simulação.</p>
        )}
      </section>
      {(!Object.keys(active.offers).length || active.example) && (
        <section className="cv-banner">
          <Sparkles size={20} />
          <div>
            {active.example ? (
              <>
                <b>Cenário baseado em exemplo</b>
                <p>Oferta hipotética para testar a cobertura. Você pode editar cada quantidade.</p>
              </>
            ) : (
              <>
                <b>Nenhuma oferta cadastrada no cenário {names[index]}</b>
                <p>Experimente uma vaga geral por unidade com interesse no recorte atual.</p>
              </>
            )}
          </div>
          <button className="lt-btn" disabled={!result.eligible} onClick={example}>
            {active.example ? 'Refazer exemplo' : 'Testar exemplo'}
            <ArrowRight />
          </button>
        </section>
      )}
      <Summary result={result} compare={results[other]} other={names[other]} />
      {transfer.moved > 0 && (
        <section className="cv-proposal lt-card">
          <div>
            <h3>Com o mesmo total de vagas</h3>
            <p>
              Se a DITEC puder mudar o destino de {transfer.moved}{' '}
              {transfer.moved === 1 ? 'vaga ociosa' : 'vagas ociosas'}, a cobertura sobe para{' '}
              {result.covered + transfer.moved} de {result.interested} (
              {percent(result.covered + transfer.moved, result.interested)}), mantendo as reservas por área.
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
        <section className="cv-proposal lt-card">
          <div>
            <h3>Com vagas adicionais</h3>
            <p>
              Mantendo as ofertas atuais e acrescentando {result.suggested}{' '}
              {result.suggested === 1 ? 'vaga' : 'vagas'} no total, seria possível atender {result.eligible} de{' '}
              {result.interested} interessados ({percent(result.eligible, result.interested)}). A coluna “Sugestão”
              mostra uma distribuição possível.
            </p>
          </div>
          <button
            className="lt-btn"
            onClick={() =>
              change({ offers: completePlan(active.offers, result), example: active.example }, other, true)
            }
          >
            Simular no cenário {names[other]}
            <ArrowRight />
          </button>
        </section>
      )}
      <UnitTable result={result} offers={active.offers} edit={edit} detail={setUnit} />
      <details className="lt-method">
        <summary>
          <Info size={15} />
          Como a cobertura é calculada?
        </summary>
        <p>
          A simulação procura atender o maior número de alunos e, em caso de empate, prioriza a primeira opção.
          Cada resposta representa um aluno e cada vaga atende no máximo um aluno. Uma unidade repetida vale como
          1ª opção.
        </p>
        <p>
          Área, sub judice, CFP e final de fila definem quem participa. A cobertura usa como base todos os alunos
          do grupo que informaram alguma preferência. Região, UF, unidade e tipo de escolha limitam as vagas e os
          destinos aceitos. O filtro de área disponibiliza todas as vagas gerais para o grupo selecionado.
        </p>
        <p>
          A sugestão acrescenta uma vaga por aluno ainda sem atendimento no primeiro destino permitido que ele
          indicou. Não há preferência de classificação ou regra de desempate individual. Diferentes distribuições
          podem alcançar a mesma cobertura.
        </p>
        <p>
          A realocação desloca somente vagas ociosas para destinos com alunos sem atendimento, sem mudar a área de
          reserva. O CSV de vagas inclui todas as unidades e áreas do cenário, mesmo fora dos filtros. A exportação
          do resultado segue os filtros do painel. A busca da tabela serve apenas para localizar linhas.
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
