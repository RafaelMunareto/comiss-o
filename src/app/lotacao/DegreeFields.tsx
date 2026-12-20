import { GraduationCap, Plus, X } from 'lucide-react';

export type DegreeField = { name: string; other: boolean };
const blank = { name: '', other: false };

export default function DegreeFields({
  courses,
  fields,
  onChange,
  canSkipLocation,
}: {
  courses: string[];
  fields: DegreeField[];
  onChange: (fields: DegreeField[]) => void;
  canSkipLocation: boolean;
}) {
  const entries = fields.length ? fields : [blank];
  function update(index: number, field: DegreeField) {
    onChange(entries.map((entry, i) => (index === i ? field : entry)));
  }
  return (
    <div className="mc-degrees">
      <h3>
        <GraduationCap size={19} />
        Formação acadêmica *
      </h3>
      <p>Obrigatório para a Área 22. Selecione pelo menos um curso.</p>
      <p>
        Quem tem a senha do painel pode consultar seu nome, inscrição, formação e lotações na aba Formação
        Acadêmica Área 22.
      </p>
      {entries.map(({ name, other }, index) => (
        <div className="mc-degree" key={index}>
          <select
            required
            aria-label={'Formação acadêmica ' + (index + 1)}
            value={other ? '*' : name}
            onChange={(e) => {
              const value = e.target.value;
              update(index, { name: value === '*' ? '' : value, other: value === '*' });
            }}
          >
            <option value="">Selecione uma formação</option>
            {courses.map((course) => (
              <option key={course} disabled={entries.some((item, i) => i !== index && item.name === course)}>
                {course}
              </option>
            ))}
            <option value="*">Outra formação</option>
          </select>
          {(entries.length > 1 || name || other) && (
            <button
              type="button"
              className="lt-btn"
              aria-label={'Remover formação ' + (index + 1)}
              onClick={() => onChange(entries.filter((_, i) => i !== index))}
            >
              <X />
            </button>
          )}
          {other && (
            <input
              type="text"
              aria-label={'Nome do curso ' + (index + 1)}
              required
              autoComplete="off"
              maxLength={100}
              minLength={2}
              value={name}
              placeholder="Digite apenas o nome do curso"
              onChange={(e) => update(index, { name: e.target.value, other: true })}
            />
          )}
        </div>
      ))}
      {entries.length < 12 && entries.every((entry) => entry.name.trim()) && (
        <button type="button" className="mc-add-degree" onClick={() => onChange([...entries, blank])}>
          <Plus size={16} /> Adicionar outra formação
        </button>
      )}
      {canSkipLocation && <p>Você pode salvar a formação agora e escolher a lotação depois.</p>}
    </div>
  );
}
