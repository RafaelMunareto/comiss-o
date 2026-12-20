import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { excelSheet, type ExcelTable } from './excel';

type Props = {
  filename: string;
  table: () => ExcelTable | ExcelTable[];
  disabled?: boolean;
};

export default function ExcelButton({ filename, table, disabled }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function download() {
    setBusy(true);
    setError(false);
    try {
      const tables = table();
      const sheets = (Array.isArray(tables) ? tables : [tables]).map(excelSheet);
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      await writeExcelFile(sheets, { worker: false }).toFile(filename + '.xlsx');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="lt-btn lt-excel"
        disabled={disabled || busy}
        aria-busy={busy}
        onClick={download}
      >
        <FileSpreadsheet /> {busy ? 'Gerando…' : 'Exportar Excel'}
      </button>
      {error && <span role="alert">Não foi possível gerar o Excel. Tente novamente.</span>}
    </>
  );
}
