import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, UsersRound } from 'lucide-react';
import { inDestination, label, normalize, type Base, type Choice, type Filters, type Place } from './model';
import ExcelButton from './ExcelButton';

type Student = { name: string; registration: string; area: number; first: number; second: number };
type Directory = { students: Student[]; unmatched: number };
type Props = { base: Base; filters: Filters; mode: Choice; units: Place[] };
const pageSize = 10;

function StudentRows({ data, base, filters, mode, units }: Props & { data: Directory }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const terms = normalize(query)
    .replace(/(\d)[. -](?=\d)/g, '$1')
    .split(/\s+/);
  const destination = !!(filters.type || filters.region || filters.uf);
  const matches = (id: number) => units[id] && inDestination(units[id], filters);
  const students = data.students.filter((student) => {
    if (
      destination &&
      !((mode !== 'second' && matches(student.first)) || (mode !== 'first' && matches(student.second)))
    )
      return false;
    const text = normalize(student.name) + ' ' + student.registration;
    return terms.every((term) => text.includes(term));
  });
  const pages = Math.ceil(students.length / pageSize);
  function changePage(next: number) {
    setPage(next);
    document.getElementById('nomes-inscricoes')?.scrollIntoView();
  }
  function place(id: number) {
    return units[id] ? label(units[id]) : <span className="ed-muted">Não informada</span>;
  }
  return (
    <>
      <p>
        {destination
          ? 'Alunos que indicaram um destino nos filtros e na opção selecionada. A tabela mostra as duas escolhas.'
          : 'Alunos no cálculo de lotação, inclusive quem ainda não informou as escolhas.'}
      </p>
      <div className="ed-controls">
        <label className="lt-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Buscar por nome ou inscrição"
            placeholder="Buscar por nome ou inscrição"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <span role="status">
          {students.length} {students.length === 1 ? 'aluno' : 'alunos'}
        </span>
        <button
          className="lt-btn"
          disabled={!query}
          onClick={() => {
            setQuery('');
            setPage(0);
          }}
        >
          Limpar busca
        </button>
        <ExcelButton
          filename="alunos-lotacao"
          disabled={!students.length}
          table={() => ({
            name: 'Alunos',
            headers: ['Nome completo', 'Inscrição', 'Área', '1ª opção de lotação', '2ª opção de lotação'],
            rows: students.map((s) => [
              s.name,
              s.registration,
              base.areas[s.area],
              units[s.first] ? label(units[s.first]) : 'Não informada',
              units[s.second] ? label(units[s.second]) : 'Não informada',
            ]),
          })}
        />
      </div>
      {data.unmatched > 0 && (
        <p role="alert">Respostas do grupo sem identificação confirmada · {data.unmatched}</p>
      )}
      {students.length ? (
        <table aria-label="Nomes, inscrições e preferências de lotação">
          <thead>
            <tr>
              <th>Nome completo</th>
              <th>Inscrição</th>
              <th>Área</th>
              <th>1ª opção de lotação</th>
              <th>2ª opção de lotação</th>
            </tr>
          </thead>
          <tbody>
            {students.slice(page * pageSize, (page + 1) * pageSize).map((student) => (
              <tr key={student.registration}>
                <th scope="row">{student.name}</th>
                <td data-label="Inscrição">{student.registration}</td>
                <td data-label="Área">{base.areas[student.area]}</td>
                <td data-label="1ª opção">{place(student.first)}</td>
                <td data-label="2ª opção">{place(student.second)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Nenhum aluno encontrado para esta seleção.</p>
      )}
      {pages > 1 && (
        <div className="lt-paging">
          <span aria-live="polite">
            Página {page + 1} de {pages}
          </span>
          <div className="lt-row">
            <button
              aria-label="Página anterior de alunos"
              disabled={page === 0}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Próxima página de alunos"
              disabled={page + 1 === pages}
              onClick={() => changePage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function PreferenceStudents(props: Props) {
  const section = useRef<HTMLElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ request: string; data?: Directory; error?: string }>();
  const { area, cfp, judicial, end } = props.filters;
  const request = JSON.stringify({ action: 'preferences', filters: { area, cfp, judicial, end } });
  useLayoutEffect(() => {
    const target = section.current;
    if (!target || window.location.hash !== '#' + target.id) return;
    // After login the anchor appears before its rows, near the end of the page.
    const top = target.getBoundingClientRect().top;
    if (!result || (top > 0 && top < window.innerHeight)) target.scrollIntoView();
  }, [result]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/lotacao', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: request,
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) setResult({ request, error: data.error || 'Não foi possível carregar os alunos.' });
        else setResult({ request, data });
      } catch {
        if (!controller.signal.aborted)
          setResult({ request, error: 'Confira sua conexão e tente novamente.' });
      }
    }
    // The initial dashboard and other tabs do not need a list of identifiers.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void load();
    });
    observer.observe(section.current!);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [request, attempt]);
  const current = request === result?.request ? result : null;
  return (
    <section
      className="lt-card ed-panel lt-students"
      id="nomes-inscricoes"
      ref={section}
      aria-busy={!current}
      aria-labelledby="lt-student-title"
    >
      <div className="lt-card-head">
        <h2 id="lt-student-title">
          <UsersRound /> Nomes e inscrições
        </h2>
      </div>
      {current?.data ? (
        <StudentRows key={JSON.stringify([props.filters, props.mode])} {...props} data={current.data} />
      ) : current?.error ? (
        <>
          <p role="alert">{current.error}</p>
          <button
            className="lt-btn"
            onClick={() => {
              setResult(undefined);
              setAttempt(attempt + 1);
            }}
          >
            Tentar novamente
          </button>
        </>
      ) : (
        <p role="status">Consultando os alunos…</p>
      )}
    </section>
  );
}
