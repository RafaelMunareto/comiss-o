import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  LayoutDashboard,
  Building2,
  CopyCheck,
  ChartPie,
  ChevronDown,
  Info,
  LockKeyhole,
  LogOut,
  MapPinned,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  UsersRound,
  ListChecks,
  ClipboardPenLine,
  GraduationCap,
  Landmark,
} from 'lucide-react';
import type { Base, Choice, Entry, Filters } from './model';
import { cfpLabel, emptyFilters, participationGroups, percent, regions, summarize } from './model';
import { MapBrazil } from './MapBrazil';
import { Breakdown, Destinations, Ranking } from './Charts';
import { UnitDetails } from './Dialogs';
import paths from './states.json';
import './lotacao.css';
import Coverage from './CoveragePanel';
import MyChoices from './MyChoices';
import EducationPanel from './EducationPanel';
import BrasiliaPanel from './BrasiliaPanel';
import PreferenceStudents from './PreferenceStudents';

const educationTitle = 'Formação Acadêmica Área 22';
const brasiliaTitle = 'Lotações obrigatórias em Brasília — querem ir para outro lugar';

function currentTab() {
  if (window.location.hash === '#lotacoes-brasilia') return brasiliaTitle;
  if (window.location.hash === '#formacao-area-22') return educationTitle;
  if (window.location.hash === '#preencher') return 'Preencher pelo site';
  if (window.location.hash === '#minhas-escolhas') return 'Minhas escolhas';
  if (window.location.hash === '#cobertura') return 'Simulação de cobertura';
  return 'Preferências de lotação';
}

const choices = { first: '1ª opção', second: '2ª opção', both: 'Ambas' };
const binary = ['Sim', 'Não'];
const tones = ['gold', 'mint', 'blue', 'lilac'];
type SelectFilter = Exclude<keyof Filters, 'cfp'>;

function ParticipationFilter({
  base,
  filters,
  onChange,
}: {
  base: Base;
  filters: Filters;
  onChange: (values: string[]) => void;
}) {
  const { total, counts, excluded } = participationGroups(base, filters);
  const selected = filters.cfp;
  function toggle(value: string) {
    const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];
    onChange(next.length === counts.size ? [] : next);
  }
  return (
    <section className="lt-cfp" aria-labelledby="cfp-title">
      <div>
        <h2 id="cfp-title">Pretende participar do próximo CFP?</h2>
        <p id="cfp-hint">
          {excluded === 1 ? '1 resposta' : `${excluded} respostas`} “Não” fora do cálculo de lotação.
        </p>
      </div>
      <div role="group" aria-labelledby="cfp-title" aria-describedby="cfp-hint">
        <button aria-pressed={!selected.length} onClick={() => onChange([])}>
          Todos <b>{total}</b>
        </button>
        {Array.from(counts, ([value, count]) => (
          <button
            key={value}
            title={value}
            aria-pressed={selected.includes(value)}
            onClick={() => toggle(value)}
          >
            {cfpLabel(value)} <b>{count}</b>
          </button>
        ))}
      </div>
    </section>
  );
}

function Dashboard({ base, refresh }: { base: Base; refresh: () => Promise<void> }) {
  const [tab, setTab] = useState(currentTab);
  const simulation = tab === 'Simulação de cobertura';
  const creating = tab === 'Preencher pelo site';
  const editing = creating || tab === 'Minhas escolhas';
  const education = tab === educationTitle;
  const brasilia = tab === brasiliaTitle;
  const preferences = !simulation && !editing && !education && !brasilia;
  const [allowSecond, setAllowSecond] = useState(true);
  useEffect(() => {
    const sync = () => setTab(currentTab());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [mode, setMode] = useState<Choice>('first');
  const [detail, setDetail] = useState<Entry | null>(null);
  const [more, setMore] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [simulationArea, setSimulationArea] = useState<string | null>(null);
  const showParticipation =
    preferences || (simulation && (simulationArea === null || showFilters || filters.cfp.length > 0));
  const simFilters = useMemo(() => ({ ...filters, area: simulationArea ?? '' }), [filters, simulationArea]);
  function selectArea(area: string | null) {
    setSimulationArea(area);
    setShowFilters(false);
    if (area === null) window.scrollTo({ top: 0 });
    else requestAnimationFrame(() => document.querySelector('.cv-navigation')?.scrollIntoView());
  }
  const stats = useMemo(() => summarize(base, filters, mode), [base, filters, mode]);
  const { responses, matched, ranked, count, top3, withChoice, states } = stats;
  const reset = () => {
    setMore(false);
    setShowFilters(false);
    setFilters(emptyFilters);
    setMode('first');
    setAllowSecond(true);
  };
  const active = Object.values(filters).filter((v) => v.length > 0).length;
  function clearFilters() {
    if (!simulation) return reset();
    setFilters({ ...emptyFilters, area: filters.area });
    setAllowSecond(true);
    setShowFilters(false);
  }
  const extraFilters = Object.entries(filters).filter(([key, v]) => key !== 'area' && key !== 'cfp' && v);
  const change = (key: SelectFilter, value: string) => {
    const next = { ...filters, [key]: value };
    if (key === 'region') next.uf = '';
    if (key === 'uf' && value && next.region && !regions[next.region].includes(value)) next.region = '';
    setFilters(next);
  };
  const key = JSON.stringify([filters, mode, base.snapshot]);
  const hasLocation = !!(filters.type || filters.uf || filters.region);
  const groups = [
    {
      name: 'Alunos no cálculo',
      amount: responses,
      sub: responses - withChoice + ' sem lotação informada',
      icon: UsersRound,
    },
    {
      name: 'Com preferência',
      amount: matched,
      sub: percent(matched, responses) + ' dos alunos do grupo',
      icon: MapPin,
    },
    {
      name: 'Unidades indicadas',
      amount: ranked.length,
      sub: `${stats.cities.length} ${stats.cities.length === 1 ? 'cidade' : 'cidades'} em ${states.length} ${states.length === 1 ? 'UF' : 'UFs'}`,
      icon: Building2,
    },
    {
      name: 'Top 3 unidades',
      amount: percent(top3, count),
      sub: top3 + ' de ' + count + (count === 1 ? ' indicação' : ' indicações'),
      icon: ChartPie,
    },
  ];
  function select(field: SelectFilter, name: string, all: string, options: string[]) {
    const list = [...options];
    const ix = field === 'judicial' ? 2 : field === 'end' ? 3 : null;
    if (ix && base.rows.some((r) => r[ix] === 'Não informado')) list.push('Não informado');
    return (
      <label key={field} className={'lt-select' + (filters[field] ? ' active' : '')}>
        {name}
        <span>
          <select aria-label={name} value={filters[field]} onChange={(e) => change(field, e.target.value)}>
            <option value="">{all}</option>
            {list.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" size={14} />
        </span>
      </label>
    );
  }
  return (
    <main className="lt-container lt-main">
      <div className="lt-title">
        <span className="lt-kicker">Perito Criminal Federal</span>
        <h1>{tab}</h1>
        <p>
          {base.hasEdits
            ? 'Painel atualizado'
            : base.source === 'archive'
              ? 'Cópia do formulário'
              : 'Base importada'}{' '}
          · {base.snapshot} (Brasília)
        </p>
      </div>
      <nav aria-label="Visões de lotação" className="cv-navigation">
        <a href="#preferencias" aria-current={preferences ? 'page' : undefined}>
          <LayoutDashboard size={16} />
          Preferências
        </a>
        <a href="#cobertura" aria-current={simulation ? 'page' : undefined}>
          <Calculator size={16} />
          Simular cobertura
        </a>
        <a href="#minhas-escolhas" aria-current={editing ? 'page' : undefined}>
          <ListChecks size={16} />
          Minhas escolhas
        </a>
        <a href="#formacao-area-22" aria-current={education ? 'page' : undefined}>
          <GraduationCap size={17} />
          {educationTitle}
        </a>
        <a href="#lotacoes-brasilia" className="df-tab" aria-current={brasilia ? 'page' : undefined}>
          <Landmark size={17} />
          {brasiliaTitle}
        </a>
      </nav>
      {base.fallback && (
        <p role="alert">
          Não foi possível conferir a última atualização. Exibindo a cópia de {base.snapshot}.
        </p>
      )}
      {simulation && (simulationArea !== null || extraFilters.length > 0) && (
        <section className="cv-options" aria-label="Configurar simulação">
          {simulationArea !== null && (
            <>
              <div className="cv-current">
                <b>{simulationArea || 'Resultado geral · Todas as áreas'}</b>
                <button onClick={() => selectArea(null)}>Trocar área</button>
                {simulationArea && <button onClick={() => selectArea('')}>Resultado geral</button>}
              </div>
              <label className="cv-second">
                <input
                  type="checkbox"
                  checked={allowSecond}
                  onChange={(e) => setAllowSecond(e.target.checked)}
                />
                Considerar também a 2ª opção
              </label>
            </>
          )}
          <button className="lt-btn" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            <SlidersHorizontal />
            {showFilters ? 'Fechar filtros' : 'Mais filtros'}
            {extraFilters.length > 0 && ' (' + extraFilters.length + ')'}
          </button>
          {!showFilters && extraFilters.length > 0 && (
            <div className="cv-active">
              {extraFilters.map(([key, v]) => (
                <span key={key}>
                  {
                    (
                      {
                        judicial: 'Sub judice',
                        end: 'Final de fila',
                        region: 'Região',
                        uf: 'UF',
                        type: 'Unidade',
                      } as Record<string, string>
                    )[key]
                  }{' '}
                  · {v}
                </span>
              ))}
              <button onClick={clearFilters}>Limpar filtros</button>
            </div>
          )}
        </section>
      )}
      {brasilia ? (
        <BrasiliaPanel base={base} />
      ) : education ? (
        <EducationPanel base={base} />
      ) : editing ? (
        <MyChoices key={tab} base={base} refresh={refresh} creating={creating} />
      ) : (
        (!simulation || showFilters) && (
          <section
            className={'lt-filters' + (simulation ? ' expanded cv-extra' : more ? ' expanded' : '')}
            aria-label="Filtros"
          >
            <div className="lt-filter-label">
              <SlidersHorizontal size={17} />
              <span>Filtros{active > 0 && ' (' + active + ')'}</span>
            </div>
            {!simulation && select('area', 'Área pericial', 'Todas as áreas', base.areas)}
            {select('judicial', 'Sub judice', 'Todos', binary)}
            {select('end', 'Final de fila', 'Todos', binary)}
            {select('region', 'Região', 'Todas', Object.keys(regions))}
            {select('uf', 'UF', 'Todas', [...(regions[filters.region] || Object.keys(paths))].sort())}
            {select('type', 'Unidade', 'Todas', ['SETEC', 'NUTEC', 'INC'])}
            {!simulation && (
              <button className="lt-more" aria-expanded={more} onClick={() => setMore(!more)}>
                <SlidersHorizontal size={15} />
                {more ? 'Menos filtros' : 'Mais filtros'}
                {active > 0 && ' (' + active + ')'}
              </button>
            )}
            <button
              className="lt-clear"
              onClick={clearFilters}
              title="Limpar filtros"
              disabled={
                simulation
                  ? !extraFilters.length && !filters.cfp.length && allowSecond
                  : !active && mode === 'first'
              }
            >
              <RotateCcw size={15} />
              <span>Limpar</span>
            </button>
          </section>
        )
      )}
      {showParticipation && (
        <ParticipationFilter
          base={base}
          filters={simulation ? simFilters : filters}
          onChange={(cfp) => setFilters({ ...filters, cfp })}
        />
      )}
      <Coverage
        picking={simulationArea === null}
        selectArea={selectArea}
        base={base}
        filters={simFilters}
        visible={simulation}
        allowSecond={allowSecond}
      />
      {preferences && (
        <>
          <section className="lt-metrics" aria-label="Resumo" aria-live="polite">
            {groups.map(({ name, amount, icon: Icon, sub }, i) => (
              <div className={'lt-card lt-metric ' + tones[i]} key={name}>
                <div>
                  <h3>{name}</h3>
                  <b>{amount}</b>
                  <p>{!responses && i === 1 ? 'Nenhuma resposta' : sub}</p>
                </div>
                <span>
                  <Icon />
                </span>
              </div>
            ))}
          </section>
          {base.education && filters.area === base.areas[base.education.area] && (
            <section className="lt-card lt-education" aria-label="Formações acadêmicas da Área 22">
              <div className="lt-card-head">
                <h2>
                  <GraduationCap /> Formação acadêmica · Área 22
                </h2>
                <a className="lt-btn" href="#formacao-area-22">
                  <UsersRound /> Ver detalhes por aluno
                </a>
              </div>
              <p>
                Formação informada por {base.education.informed} de {base.education.total} alunos.
              </p>
              {base.education.counts.length > 0 && (
                <ul>
                  {base.education.counts.map(([course, count]) => (
                    <li key={course}>
                      {course} <b>{count}</b>
                    </li>
                  ))}
                </ul>
              )}
              <p>
                Resumo de toda a Área 22, exceto quem respondeu “Não” ao CFP. Os demais filtros não se aplicam
                a este quadro. Cada aluno pode indicar mais de um curso.
              </p>
            </section>
          )}
          {(base.form || base.editable) && (
            <div className="lt-responses">
              {base.form && (
                <details className="lt-method lt-forms">
                  <summary>
                    <Info size={15} />
                    Forms · {base.form.withChoices} envios com lotação de {base.form.chosen} alunos{' '}
                    <ChevronDown size={15} />
                  </summary>
                  <p>
                    Na planilha completa, {base.form.submissions} envios correspondem a {base.form.students}{' '}
                    alunos. {base.form.joined} preencheram a lotação em um reenvio e{' '}
                    {base.form.chosen - base.form.joined} já a informaram no primeiro envio.{' '}
                    {base.form.students - base.form.chosen} ficaram sem lotação no Forms e podem preencher em
                    “Minhas escolhas”.
                  </p>
                  <p>
                    Para cada inscrição, vale o último par de opções informado. O painel não soma escolhas de
                    envios diferentes. Uma unidade repetida nas duas opções conta só como primeira. As
                    alterações feitas em “Minhas escolhas” prevalecem sobre a planilha.
                  </p>
                </details>
              )}
              {base.editable && (
                <>
                  <a href="#nomes-inscricoes">
                    <UsersRound size={16} />
                    Nomes e inscrições
                  </a>
                  <a href="#preencher">
                    <ClipboardPenLine size={16} />
                    Não respondeu ao Forms? Preencha aqui
                  </a>
                </>
              )}
            </div>
          )}
          <div className="lt-segment lt-options" role="group" aria-label="Opção de lotação">
            {(Object.keys(choices) as Choice[]).map((v) => (
              <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>
                {choices[v]}
              </button>
            ))}
          </div>
          {matched > 0 ? (
            <>
              <div className="lt-panels">
                <MapBrazil
                  key={key}
                  stats={stats}
                  uf={filters.uf}
                  onState={(v) => change('uf', v)}
                  onUnit={setDetail}
                />
                <Ranking
                  stats={stats}
                  onUnit={setDetail}
                  onState={(v) => change('uf', filters.uf === v ? '' : v)}
                />
              </div>
              <section className="lt-match lt-card">
                <div>
                  <CopyCheck size={21} />
                  <strong>{percent(stats.coincident, stats.possiblePairs)}</strong>
                </div>
                <div>
                  <h3>Coincidência de escolhas</h3>
                  <p>
                    {stats.possiblePairs
                      ? 'Ao sortear duas respostas com preferência neste recorte, essa é a chance de ambas indicarem ao menos uma unidade em comum.'
                      : 'São necessárias pelo menos duas respostas com preferência para calcular a coincidência.'}
                  </p>
                </div>
                {stats.possiblePairs > 0 && (
                  <span>
                    {stats.coincident.toLocaleString('pt-BR')} de{' '}
                    {stats.possiblePairs.toLocaleString('pt-BR')} pares
                  </span>
                )}
              </section>
              <Breakdown
                key={'groups' + key}
                stats={stats}
                onUnit={setDetail}
                selectArea={(v) => change('area', filters.area === v ? '' : v)}
                selectRegion={(v) => change('region', filters.region === v ? '' : v)}
              />
              <Destinations key={'table' + key} stats={stats} mode={mode} onUnit={setDetail} />
            </>
          ) : (
            <section className="lt-card lt-empty">
              <MapPinned />
              <h2>Sem indicações para esses filtros</h2>
              <p>
                {!responses
                  ? 'Nenhuma resposta reúne as condições escolhidas.'
                  : !withChoice
                    ? 'Nenhum aluno deste grupo informou uma lotação.'
                    : 'Há respostas no grupo, mas nenhuma lotação corresponde à seleção.'}
              </p>
              <button className="lt-btn" onClick={reset}>
                <RotateCcw />
                Limpar filtros
              </button>
            </section>
          )}
          {base.editable && (
            <PreferenceStudents base={base} filters={filters} mode={mode} units={stats.units} />
          )}
          <details className="lt-method">
            <summary>
              <Info size={16} />
              Como interpretar os números <ChevronDown size={16} />
            </summary>
            <p>
              Antes dos filtros, o cálculo considera {stats.total} alunos. Quem respondeu “Não” à participação
              no CFP fica de fora, mesmo que tenha indicado uma lotação. Área, sub judice, participação no CFP
              e final de fila definem o grupo. Região, UF e unidade restringem os destinos.{' '}
              {hasLocation && 'Os filtros de destino mantêm o total do grupo como referência.'}A coluna
              “Únicas” conta uma resposta por unidade, mesmo se ela aparecer nas duas opções.
            </p>
            <p>
              “Com preferência” conta respostas com pelo menos uma escolha no recorte atual. Em “Ambas”, duas
              unidades diferentes geram duas indicações.
              {stats.repeated > 0 &&
                ' Há ' + stats.repeated + ' respostas com a mesma unidade nas duas opções.'}
              Os percentuais de cada unidade são calculados dividindo as indicações da unidade pelo total de
              indicações filtradas. O Top 3 soma as três unidades mais procuradas.
            </p>
            <p>
              As combinações mostram as duas escolhas de cada resposta do recorte, mesmo se a outra unidade
              estiver fora da região. A coincidência compara todos os pares possíveis de respostas distintas,
              sem reposição. Cada par é contado uma única vez. Essas frequências descrevem as preferências
              informadas e não estimam a chance de obter uma vaga.
            </p>
            <p>
              Fonte dos dados ·{' '}
              {base.source === 'archive'
                ? 'Cópia do formulário deduplicada por inscrição'
                : base.hasEdits
                  ? 'Planilha e escolhas salvas no painel, atualização'
                  : 'Importação da planilha'}{' '}
              de {base.snapshot}. Limites estaduais do{' '}
              <a
                href="https://servicodados.ibge.gov.br/api/docs/malhas?versao=3"
                target="_blank"
                rel="noreferrer"
              >
                IBGE
              </a>
              . Marcadores nas sedes municipais aproximadas.
            </p>
          </details>
        </>
      )}
      {detail && <UnitDetails base={base} filters={filters} unit={detail} onClose={() => setDetail(null)} />}
    </main>
  );
}

export default function Lotacao() {
  const [base, setBase] = useState<Base | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expires, setExpires] = useState(0);
  async function load(password?: string, signal?: AbortSignal) {
    setLoading(true);
    setError('');
    try {
      const result = await fetch('/api/lotacao', {
        method: password ? 'POST' : 'GET',
        cache: 'no-store',
        signal,
        ...(password && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        }),
      });
      const data = await result.json();
      if (signal?.aborted) return;
      if (result.ok) {
        setBase(data);
        setExpires(Date.now() + data.validFor);
      } else {
        setBase(null);
        if (password || result.status !== 401) setError(data.error || 'Falha ao abrir os dados.');
      }
    } catch {
      if (!signal?.aborted) {
        setBase(null);
        setError('O painel está indisponível. Confira a conexão e tente de novo.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    const old = document.title;
    const updateTitle = () => {
      document.title = currentTab() + ' · Comissão dos Aprovados da PF';
    };
    updateTitle();
    window.addEventListener('hashchange', updateTitle);
    const request = new AbortController();
    void load(undefined, request.signal);
    return () => {
      request.abort();
      window.removeEventListener('hashchange', updateTitle);
      document.title = old;
    };
  }, []);
  useEffect(() => {
    if (!base) return;
    const id = window.setTimeout(() => setBase(null), Math.max(0, expires - Date.now()));
    const check = () => {
      if (document.visibilityState === 'visible' && Date.now() >= expires) setBase(null);
    };
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [base, expires]);
  const signOut = async () => {
    setBase(null);
    setLoading(true);
    try {
      const r = await fetch('/api/lotacao', { method: 'DELETE' });
      if (!r.ok) throw Error();
    } catch {
      setError('Não foi possível encerrar a sessão. Reconecte e tente novamente.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="lt-root">
      <header className="lt-header">
        <div className="lt-container">
          <a href="/" className="lt-brand">
            <span>PF</span>
            <div>
              Comissão dos Aprovados<small>Polícia Federal</small>
            </div>
          </a>
          <div className="lt-row">
            <a href="/">
              <ArrowLeft size={15} />
              Voltar ao site
            </a>
            {base && (
              <button onClick={signOut}>
                <LogOut size={16} />
                Sair
              </button>
            )}
          </div>
        </div>
      </header>
      {base ? (
        <Dashboard base={base} refresh={() => load()} />
      ) : (
        <main className="lt-login lt-container">
          <div className="lt-login-art" aria-hidden="true">
            <svg viewBox="-20 -20 610 600">
              {Object.entries(paths).map(([uf, d]) => (
                <path key={uf} d={d} />
              ))}
              {[
                [371, 304],
                [364, 411],
                [427, 403],
                [336, 437],
                [495, 263],
                [178, 126],
                [501, 135],
                [473, 331],
                [303, 507],
                [340, 223],
                [531, 201],
              ].map(([x, y]) => (
                <g key={x}>
                  <circle cx={x} cy={y} r={13} fill="#ffcc552c" />
                  <circle cx={x} cy={y} r={5} fill="#ffcb51" />
                </g>
              ))}
            </svg>
          </div>
          <form
            className="lt-card lt-access"
            onSubmit={(e) => {
              e.preventDefault();
              void load(String(new FormData(e.currentTarget).get('pass')));
            }}
          >
            <span className="lt-kicker">
              <LockKeyhole size={14} /> Acesso restrito
            </span>
            <h1>Preferências de lotação</h1>
            <p>Consulte o mapa e as escolhas de unidade dos peritos criminais federais.</p>
            <label>
              Senha do painel
              <input
                name="pass"
                type="password"
                placeholder="Digite a senha"
                autoComplete="current-password"
                required
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="lt-btn primary" disabled={loading}>
              {loading ? 'Verificando…' : 'Entrar no painel'}
            </button>
          </form>
        </main>
      )}
    </div>
  );
}
