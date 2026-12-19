import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CheckCircle2, ChevronRight, Search, X } from 'lucide-react';

type Match = { name: string; registration: string; area: number };
type Results = { matches: Match[]; more: boolean };

type Props = {
  areas: string[];
  busy: boolean;
  onChange: (registration: string, name?: string) => void;
};

export async function searchRegistrations(query: string, signal?: AbortSignal): Promise<Results> {
  const response = await fetch('/api/lotacao', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'search', query }),
    signal,
    cache: 'no-store',
  });
  if (response.status === 429 || response.status === 401) {
    throw new Error((await response.json()).error);
  }
  if (!response.ok) throw new Error();
  return response.json();
}

function directNumber(value: string) {
  const digits = value.replace(/[.\s-]/g, '');
  return /^\d{8}$/.test(digits) ? digits : '';
}

export default function RegistrationPicker({ areas, busy, onChange }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<Match | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState('');
  const [highlight, setHighlight] = useState(-1);
  const [open, setOpen] = useState(false);
  const text = query.trim();
  const enough = text.replace(/[^\p{L}\d]/gu, '').length >= 3;
  const show = open && enough && !choice && !busy;
  const matches = results?.matches ?? [];
  const expanded = show && matches.length > 0;

  useEffect(() => {
    if (!show) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await searchRegistrations(query, controller.signal);
        if (!controller.signal.aborted) {
          setError('');
          setResults(data);
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error && error.name === 'Error' && error.message
              ? error.message
              : 'Busca indisponível. Você ainda pode digitar os oito dígitos da inscrição.',
          );
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [show, query]);

  function edit(value: string) {
    setChoice(null);
    setQuery(value);
    setOpen(true);
    setHighlight(-1);
    setError('');
    setResults(null);
    onChange(directNumber(value));
  }

  function select(match: Match) {
    setChoice(match);
    setQuery(match.registration);
    setOpen(false);
    setHighlight(-1);
    setResults(null);
    onChange(match.registration, match.name);
  }

  function navigate(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false);
      setHighlight(-1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (!matches.length) return;
      const next =
        e.key === 'ArrowDown'
          ? (highlight + 1) % matches.length
          : highlight <= 0
            ? matches.length - 1
            : highlight - 1;
      setHighlight(next);
      document.getElementById(id + '-item-' + next)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && expanded && (highlight >= 0 || !directNumber(text))) {
      e.preventDefault();
      select(matches[highlight >= 0 ? highlight : 0]);
    }
  }

  return (
    <div className="mc-search">
      <label htmlFor={id}>Nome ou número de inscrição</label>
      <div className="mc-query">
        <Search size={18} aria-hidden />
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? id + '-list' : undefined}
          aria-activedescendant={expanded && highlight >= 0 ? id + '-item-' + highlight : undefined}
          aria-describedby={id + '-hint'}
          required
          maxLength={120}
          placeholder="Digite seu nome ou inscrição"
          value={query}
          disabled={busy}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={navigate}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
        />
        {query && (
          <button
            type="button"
            disabled={busy}
            aria-label="Limpar busca"
            onClick={() => {
              edit('');
              input.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
      {expanded && (
        <ul className="mc-matches" role="listbox" id={id + '-list'} aria-label="Inscrições encontradas">
          {matches.map((m, i) => (
            <li
              key={m.registration}
              id={id + '-item-' + i}
              role="option"
              aria-selected={highlight === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(m)}
            >
              <div>
                <b>{m.name}</b>
                <span>{areas[m.area]}</span>
              </div>
              <strong>{m.registration}</strong>
              <ChevronRight size={16} aria-hidden />
            </li>
          ))}
        </ul>
      )}
      <div id={id + '-hint'} role="status" className="mc-hint">
        {choice ? (
          <div className="mc-selected">
            <CheckCircle2 size={18} />
            <div>
              <b>{choice.name}</b>
              <span>{areas[choice.area]}</span>
            </div>
          </div>
        ) : !enough ? (
          'Digite pelo menos três letras ou números.'
        ) : show && error ? (
          error
        ) : !show ? (
          directNumber(text) ? (
            'Confira o número antes de continuar.'
          ) : (
            'Selecione seu nome na lista.'
          )
        ) : !results ? (
          'Buscando inscrições…'
        ) : !matches.length ? (
          'Nenhum resultado. Confira a grafia ou digite a inscrição completa.'
        ) : results.more ? (
          'Há mais resultados. Digite um sobrenome ou mais números para refinar.'
        ) : (
          'Selecione sua inscrição na lista.'
        )}
      </div>
    </div>
  );
}
