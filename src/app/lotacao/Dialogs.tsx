import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowUpRight, FileUp, X } from 'lucide-react';
import { fields, guessColumns, importRows, readCsv } from './ingest';
import { label, percent } from './model';
import type { Base, Entry, Filters, Row } from './model';

export function Dialog({ onClose, title, children }: { onClose: () => void; title: string; children: ReactNode }) {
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
          ? 'Entre as ' + n + ' respostas com esta 1ª opção e uma 2ª preenchida, considerando todos os destinos.'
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

export function ImportDialog({
  base,
  onClose,
  refresh,
}: {
  base: Base;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const [csv, setCsv] = useState<string[][]>([]);
  const [columns, setColumns] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  let rows: Row[] = [];
  let warning = '';
  if (csv.length) {
    try {
      rows = importRows(csv, columns, base);
    } catch (e) {
      warning = (e as Error).message;
    }
  }
  const withChoice = rows.filter((r) => r[4] >= 0 || r[5] >= 0).length;
  async function read(file?: File) {
    if (!file) return;
    setError('');
    setCsv([]);
    try {
      if (file.size > 8_000_000) throw Error('O limite de importação é de 8 MB.');
      const contents = readCsv(await file.text());
      setCsv(contents);
      setColumns(guessColumns(contents[0]));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog title="Atualizar respostas" onClose={() => !saving && onClose()}>
      <p>
        Com sua conta Google, baixe a aba completa. Selecione o arquivo e confira as colunas. Somente as categorias
        e as escolhas de lotação são enviadas.
      </p>
      {base.exportUrl && (
        <a className="lt-link" href={base.exportUrl} target="_blank" rel="noreferrer">
          Baixar CSV da planilha <ArrowUpRight size={15} />
        </a>
      )}
      <label className="lt-file">
        <FileUp size={18} /> Selecionar CSV ou TSV
        <input type="file" accept=".csv,.tsv" disabled={saving} onChange={(e) => read(e.target.files?.[0])} />
      </label>
      {csv.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rows.length || saving || warning) return;
            const password = new FormData(e.currentTarget).get('key');
            setSaving(true);
            setError('');
            try {
              const result = await fetch('/api/lotacao', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rows, password }),
              });
              if (!result.ok) {
                setError((await result.json()).error || 'Falha na atualização.');
                return;
              }
              await refresh();
              onClose();
            } catch {
              setError('Confira sua conexão e tente novamente.');
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="lt-colmap">
            {fields.map((field, i) => (
              <label key={field}>
                {field}
                <select
                  value={columns[i]}
                  onChange={(e) => {
                    setColumns(columns.map((v, k) => (k === i ? Number(e.target.value) : v)));
                    setError('');
                  }}
                >
                  <option value={-1}>{i === 6 ? 'Não deduplicar' : 'Selecione uma coluna'}</option>
                  {csv[0].map((h, j) => (
                    <option key={j} value={j}>
                      {h || 'Coluna ' + (j + 1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {warning ? (
            <p role="alert">{warning}</p>
          ) : (
            <>
              <p className="lt-note">
                {rows.length} respostas · {withChoice} com lotação · {csv.length - 1 - rows.length} duplicadas.
                {columns[6] >= 0 && ' Vale a última linha de cada inscrição.'}
              </p>
              <label className="lt-key">
                Chave de atualização
                <input name="key" type="password" autoComplete="off" required />
              </label>
              <button className="lt-btn primary" disabled={saving || !withChoice}>
                {saving ? 'Salvando…' : 'Publicar nova base para todos'}
              </button>
            </>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
