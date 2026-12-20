import { useEffect, useRef, useState } from 'react';
import { ChartNoAxesColumn, ChartPie, ClipboardPenLine, GraduationCap, Search } from 'lucide-react';
import { normalize, percent, type Base } from './model';
import { courseKey, educationStats } from './education';
import ExcelButton from './ExcelButton';
import './education.css';

type Student = {
  name: string;
  registration: string;
  degrees: string[];
  first: number;
  second: number;
};
type Directory = { students: Student[]; unmatched: number };
const groups = [
  { name: 'Todos', include: () => true },
  { name: 'Com formação', include: (s: Student) => s.degrees.length > 0 },
  { name: 'Formação pendente', include: (s: Student) => !s.degrees.length },
  { name: 'Sem lotação', include: (s: Student) => s.first < 0 && s.second < 0 },
];

function EducationOverview({
  stats: { total, answered, pending, ranked },
  showStudents,
}: {
  stats: ReturnType<typeof educationStats>;
  showStudents: (course: string | null) => void;
}) {
  const rate = percent(answered, total);
  const bars = [...ranked, ...(pending ? [{ name: null, count: pending }] : [])];
  return (
    <div className="ed-overview">
      <section className="lt-card ed-rate" aria-labelledby="ed-rate-title">
        <h2 id="ed-rate-title">
          <ChartPie /> Taxa de resposta
        </h2>
        <div className="ed-rate-body">
          <div
            className="ed-donut"
            role="img"
            aria-label={total ? rate + ' dos alunos informaram a formação' : 'Sem alunos'}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" />
              {answered > 0 && (
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  pathLength="100"
                  strokeDasharray={(100 * answered) / total + ' 100'}
                />
              )}
            </svg>
            <strong>{rate}</strong>
          </div>
          <div className="ed-key">
            <span>
              Responderam <b>{answered}</b>
            </span>
            <span>
              Pendentes <b>{pending}</b>
            </span>
          </div>
        </div>
        <p>
          {total
            ? `${answered} de ${total} ${total === 1 ? 'aluno' : 'alunos'} com formação informada.`
            : 'Nenhum aluno na lista.'}
        </p>
        <a className="lt-btn" href="#minhas-escolhas">
          <ClipboardPenLine /> Informar minha formação
        </a>
      </section>
      <section className="lt-card ed-chart" aria-labelledby="ed-chart-title">
        <h2 id="ed-chart-title">
          <ChartNoAxesColumn /> Alunos por formação
        </h2>
        {bars.length ? (
          <>
            <p>
              {answered
                ? 'Percentuais sobre todos os alunos da lista. Cada aluno aparece nos cursos que informou.'
                : 'Ainda não há cursos informados. O gráfico será preenchido conforme os alunos responderem.'}
            </p>
            <div className="ed-bars">
              {bars.map(({ name, count }) => (
                <button
                  key={name ? 'course-' + name : 'pending'}
                  className={name ? 'ed-bar' : 'ed-bar ed-bar-pending'}
                  onClick={() => showStudents(name)}
                >
                  <span>{name ?? 'Formação pendente'}</span>
                  <b>{count}</b>
                  <strong>{percent(count, total)}</strong>
                  <span className="ed-track" aria-hidden="true">
                    <i style={{ width: (100 * count) / total + '%' }} />
                  </span>
                </button>
              ))}
            </div>
            <p>Selecione uma barra para ver os alunos na tabela.</p>
          </>
        ) : (
          <p>Sem dados de formação para exibir.</p>
        )}
      </section>
    </div>
  );
}

export default function EducationPanel({ base }: { base: Base }) {
  const [data, setData] = useState<Directory | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState('');
  const [group, setGroup] = useState(0);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/lotacao', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'education' }),
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'Não foi possível consultar a Área 22.');
        if (!controller.signal.aborted) setData(result);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error && e.name === 'Error' ? e.message : 'Confira sua conexão e tente novamente.',
          );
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
  if (!data) return <p role="status">Consultando as formações da Área 22…</p>;
  const { students, unmatched } = data;
  const stats = educationStats(students);
  const courses = stats.ranked.map((item) => item.name).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const terms = normalize(query)
    .replace(/(\d)[. -](?=\d)/g, '$1')
    .split(/\s+/);
  const filtered = students.filter((s) => {
    if (
      !groups[group].include(s) ||
      (course && !s.degrees.some((name) => courseKey(name) === courseKey(course)))
    )
      return false;
    const text = normalize(
      [s.name, s.registration, ...s.degrees, base.units[s.first], base.units[s.second]].join(' '),
    );
    return terms.every((term) => text.includes(term));
  });
  function reset() {
    setGroup(0);
    setQuery('');
    setCourse('');
  }
  function showStudents(name: string | null) {
    setQuery('');
    setCourse(name ?? '');
    setGroup(name ? 0 : 2);
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: 'start' });
  }
  return (
    <>
      <EducationOverview stats={stats} showStudents={showStudents} />
      <section className="lt-card ed-panel" ref={list} tabIndex={-1} aria-label="Alunos de Meio Ambiente">
        <div className="lt-card-head">
          <h2>
            <GraduationCap /> Alunos de Meio Ambiente
          </h2>
          <ExcelButton
            filename="formacao-area-22"
            disabled={!filtered.length}
            table={() => ({
              name: 'Formação da Área 22',
              headers: [
                'Nome completo',
                'Inscrição',
                'Formação acadêmica',
                '1ª opção de lotação',
                '2ª opção de lotação',
              ],
              rows: filtered.map((s) => [
                s.name,
                s.registration,
                s.degrees.join(' · ') || 'Formação pendente',
                base.units[s.first] ?? 'Não informada',
                base.units[s.second] ?? 'Não informada',
              ]),
            })}
          />
        </div>
        <p>Alunos da Área 22 que responderam pelo Forms ou pelo site, exceto quem respondeu “Não” ao CFP.</p>
        {unmatched > 0 && (
          <p role="alert">Inscrições sem correspondência na lista de peritos · {unmatched}</p>
        )}
        <div className="ed-groups" role="group" aria-label="Filtrar alunos">
          {groups.map(({ name, include }, index) => (
            <button
              key={name}
              aria-pressed={group === index}
              onClick={() => {
                setGroup(index);
                setCourse('');
              }}
            >
              {name} <b>{students.filter(include).length}</b>
            </button>
          ))}
        </div>
        <div className="ed-controls">
          <label className="lt-search">
            <Search size={16} />
            <input
              type="search"
              autoComplete="off"
              aria-label="Buscar aluno, curso ou lotação"
              placeholder="Nome, inscrição, curso ou lotação"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filtrar por formação"
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              if (group === 2) setGroup(0);
            }}
          >
            <option value="">Todas as formações</option>
            {courses.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <span role="status">
            {filtered.length} de {students.length} alunos
          </span>
          <button className="lt-btn" onClick={reset} disabled={!query && !group && !course}>
            Limpar
          </button>
        </div>
        {filtered.length ? (
          <table aria-label="Formação e preferências por aluno">
            <thead>
              <tr>
                <th>Nome completo</th>
                <th>Inscrição</th>
                <th>Formação acadêmica</th>
                <th>1ª opção de lotação</th>
                <th>2ª opção de lotação</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.registration}>
                  <th scope="row">{s.name}</th>
                  <td data-label="Inscrição">{s.registration}</td>
                  <td data-label="Formação acadêmica">
                    {s.degrees.length ? (
                      s.degrees.map((name) => (
                        <span className="ed-degree" key={name}>
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="ed-pending">Formação pendente</span>
                    )}
                  </td>
                  <td data-label="1ª opção">
                    {base.units[s.first] ?? <span className="ed-muted">Não informada</span>}
                  </td>
                  <td data-label="2ª opção">
                    {base.units[s.second] ?? <span className="ed-muted">Não informada</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p role="status">Nenhum aluno encontrado para esta seleção.</p>
        )}
      </section>
    </>
  );
}
