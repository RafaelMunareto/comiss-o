import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { Scenario, Simulation } from './coverage';
import type { Base, Filters } from './model';
import { simulationText } from './simulationTxt';

type Picker = (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
const picker = (window as Window & { showSaveFilePicker?: Picker }).showSaveFilePicker;
const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

async function writeReport(text: string, file: FileSystemFileHandle | null) {
  if (file) {
    const output = await file.createWritable();
    await output.write(text);
    await output.close();
    return;
  }
  const body = JSON.stringify({ text });
  const response = await fetch('/api/lotacao/simulacao', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: new Blob([body]).size < 60000,
  });
  if (response.status !== 204) throw Error('Falha ao gravar o relatório.');
}

export function useSimulationTxt(
  base: Base,
  filters: Filters,
  scenario: Scenario,
  name: string,
  second: boolean,
  result: Simulation | undefined,
) {
  const [file, setFile] = useState<FileSystemFileHandle | null>(null);
  const [state, setState] = useState<'saving' | 'saved' | 'failed' | 'idle'>('idle');
  const [retry, setRetry] = useState(0);
  const queue = useRef(Promise.resolve());
  const hasPlan = Object.keys(scenario.offers).length > 0;
  useEffect(() => {
    if (!result || !hasPlan || (!local && !file)) {
      setState('idle');
      return;
    }
    const text = simulationText(base, filters, scenario, name, second, result);
    let current = true;
    setState('saving');
    // Serialize writes so a slow previous save cannot overwrite the latest edit.
    queue.current = queue.current
      .then(() => writeReport(text, file))
      .then(
        () => {
          if (current) setState('saved');
        },
        () => {
          if (current) setState('failed');
        },
      );
    return () => {
      current = false;
    };
  }, [base, filters, scenario, name, second, result, file, hasPlan, retry]);

  async function chooseFile() {
    if (!result || !hasPlan) return;
    if (picker) {
      try {
        const handle = await picker.call(window, { suggestedName: 'etc.txt' });
        if (handle.name !== 'etc.txt') {
          setState('failed');
          return;
        }
        setFile(handle);
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setState('failed');
      }
      return;
    }
    const a = document.createElement('a');
    a.download = 'etc.txt';
    a.href = URL.createObjectURL(
      new Blob([simulationText(base, filters, scenario, name, second, result)], {
        type: 'text/plain;charset=utf-8',
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="cv-txt" role="status">
      <FileText size={15} />
      {state === 'failed' ? (
        <>
          <span>Não foi possível salvar etc.txt.</span>
          <button onClick={local ? () => setRetry((n) => n + 1) : chooseFile}>Tentar novamente</button>
        </>
      ) : local || file ? (
        <>
          <span>
            {state === 'saved'
              ? 'Última simulação salva em etc.txt'
              : state === 'saving'
                ? 'Salvando etc.txt…'
                : 'O arquivo etc.txt será atualizado quando houver vagas.'}
            {local ? ' · Raiz do frontend' : ''}
          </span>
          {file && <button onClick={() => setFile(null)}>Parar de salvar</button>}
        </>
      ) : (
        <button disabled={!hasPlan} onClick={chooseFile}>
          {picker ? 'Ativar salvamento automático em etc.txt nesta sessão' : 'Baixar etc.txt'}
        </button>
      )}
    </div>
  );
}
