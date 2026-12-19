import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { label, percent } from './model';
import type { Base, Entry, Filters } from './model';

export function Dialog({
  onClose,
  title,
  children,
}: {
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="lt-dialog"
      aria-labelledby="lt-dialog-title"
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div>
        <div className="lt-card-head">
          <h2 id="lt-dialog-title">{title}</h2>
          <button aria-label="Fechar" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function UnitDetails({
  unit,
  base,
  filters,
  onClose,
}: {
  unit: Entry;
  base: Base;
  filters: Filters;
  onClose: () => void;
}) {
  const other = new Map<number, number>();
  let n = 0;
  for (const [area, cfp, judicial, end, a, b, count] of base.rows) {
    if (
      a !== unit.id ||
      b < 0 ||
      (filters.area && filters.area !== base.areas[area]) ||
      (filters.cfp && filters.cfp !== cfp) ||
      (filters.judicial && filters.judicial !== judicial) ||
      (filters.end && filters.end !== end)
    )
      continue;
    n += count;
    other.set(b, (other.get(b) ?? 0) + count);
  }
  return (
    <Dialog title={label(unit)} onClose={onClose}>
      <div className="lt-triplet">
        {[
          ['1ª opção', unit.first],
          ['2ª opção', unit.second],
          ['Respostas únicas', unit.both],
        ].map(([name, v]) => (
          <div key={name}>
            <strong>{v}</strong>
            <span>{name}</span>
          </div>
        ))}
      </div>
      <h3>O que indicaram como 2ª opção?</h3>
      <p>
        {n
          ? 'Entre as ' +
            n +
            ' respostas com esta 1ª opção e uma 2ª preenchida, considerando todos os destinos.'
          : 'Nenhuma resposta com essa primeira opção e uma segunda escolha.'}
      </p>
      {[...other]
        .sort((a, b) => b[1] - a[1])
        .map(([idx, count]) => (
          <div key={idx} className="lt-alt">
            <span>
              {base.units[idx].split(' (')[0]} {idx === unit.id ? '· repetida' : ''}
            </span>
            <b>{count}</b>
            <span>{percent(count, n)}</span>
          </div>
        ))}
      <p className="lt-note">
        Frequências observadas nas respostas do grupo. A distribuição de vagas e a classificação não entram no
        cálculo.
      </p>
    </Dialog>
  );
}
