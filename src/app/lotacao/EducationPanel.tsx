import { useEffect, useState } from 'react';
import { ClipboardPenLine, GraduationCap, Search } from 'lucide-react';
import { normalize, type Base } from './model';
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

export default function EducationPanel({ base }: { base: Base }) {
  const [data, setData] = useState<Directory | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState('');
  const [group, setGroup] = useState(0);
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
  const courses = [...new Set(students.flatMap((s) => s.degrees))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
  const terms = normalize(query)
    .replace(/(\d)[. -](?=\d)/g, '$1')
    .split(/\s+/);
  const filtered = students.filter((s) => {
    if (!groups[group].include(s) || (course && !s.degrees.includes(course))) return false;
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
  return (
    <section className="lt-card ed-panel">
      <div className="lt-card-head">
        <h2>
          <GraduationCap /> Meio Ambiente
        </h2>
        <a className="lt-btn" href="#minhas-escolhas">
          <ClipboardPenLine /> Informar minha formação
        </a>
      </div>
      <p>Alunos da Área 22 que responderam pelo Forms ou pelo site, exceto quem respondeu “Não” ao CFP.</p>
      {unmatched > 0 && <p role="alert">Inscrições sem correspondência na lista de peritos · {unmatched}</p>}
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
  );
}
