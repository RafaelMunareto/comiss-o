import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { AdminNewsSection } from '@/app/components/AdminNewsSection';

type ApprovedItem = {
  cargo: string;
  totalAprovados: number;
  bi: number;
  macro: number;
  cargosVagos: number;
  updatedAt?: string;
};

const fallbackApprovedByCargo: ApprovedItem[] = [
  { cargo: 'Delegado de Polícia Federal', totalAprovados: 190, bi: 350, macro: 0, cargosVagos: 350 },
  { cargo: 'Agente de Polícia Federal', totalAprovados: 1718, bi: 1486, macro: 0, cargosVagos: 1486 },
  { cargo: 'Escrivão de Polícia Federal', totalAprovados: 488, bi: 178, macro: 10, cargosVagos: 188 },
  { cargo: 'Perito Criminal Federal', totalAprovados: 358, bi: 102, macro: 0, cargosVagos: 102 },
  { cargo: 'Papiloscopista Policial Federal', totalAprovados: 42, bi: 25, macro: 3, cargosVagos: 28 },
];

type AdminApprovedPageProps = {
  onLogout?: () => void;
};

function normalizeItems(items: ApprovedItem[]) {
  return items.map((item) => {
    const bi = Number.isFinite(item.bi) ? item.bi : item.cargosVagos ?? 0;
    const macro = Number.isFinite(item.macro) ? item.macro : 0;
    return {
      ...item,
      bi,
      macro,
      cargosVagos: (bi ?? 0) + (macro ?? 0),
    };
  });
}

export function AdminApprovedPage({ onLogout }: AdminApprovedPageProps) {
  const [data, setData] = useState<ApprovedItem[]>(normalizeItems(fallbackApprovedByCargo));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        setLoading(true);
        setMessage(null);
        setError(null);
        const base = import.meta.env.VITE_API_BASE || '';
        const res = await fetch(`${base}/api/approved`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Erro ao carregar: ${res.status}`);
        const payload = await res.json();
        setData(normalizeItems(payload));
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError('Não foi possível carregar os dados. Usando valores padrão.');
      } finally {
        setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, []);

  const totals = useMemo(() => {
    return data.reduce(
      (acc, item) => {
        const vagosPositivo = Math.max(0, item.cargosVagos);
        acc.totalAprovados += item.totalAprovados;
        acc.totalCargosVagos += vagosPositivo;
        // Vagas a criar só contam quando aprovados > vagas disponíveis
        acc.totalAguardando += Math.max(0, item.totalAprovados - vagosPositivo);
        return acc;
      },
      { totalAprovados: 0, totalCargosVagos: 0, totalAguardando: 0 }
    );
  }, [data]);

  const handleChange = (index: number, field: keyof Pick<ApprovedItem, 'bi' | 'macro'>, value: number) => {
    setData((prev) => {
      const copy = [...prev];
      const current = { ...copy[index], [field]: value };
      const bi = field === 'bi' ? value : current.bi ?? 0;
      const macro = field === 'macro' ? value : current.macro ?? 0;
      current.cargosVagos = bi + macro;
      copy[index] = { ...current, bi, macro };
      return copy;
    });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMessage(null);
      setError(null);
      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/approved`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`Erro ao salvar: ${res.status}`);
      setMessage('Dados atualizados com sucesso.');
    } catch (err) {
      setError('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <div className="container max-w-4xl mx-auto px-4 py-8 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-black uppercase tracking-tight">Admin - Aprovados</h1>
            <p className="text-gray-400 mt-1 text-sm">Total de aprovados é automático pela classificação. Edite apenas BI e MACRO.</p>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="px-3 py-2 text-xs font-black uppercase bg-neutral-800 border border-neutral-700 rounded-lg hover:border-yellow-500"
            >
              Sair
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-sm">
          {loading && (
            <span className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 font-semibold">
              <span className="h-2 w-2 rounded-full bg-yellow-400 animate-pulse" /> Carregando...
            </span>
          )}
          {message && <span className="text-green-400 font-bold">{message}</span>}
          {error && <span className="text-red-400 font-bold">{error}</span>}
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <Card className="bg-neutral-900/80 border border-neutral-800 shadow">
            <CardContent className="p-3 space-y-1">
              <p className="text-xs text-gray-400 uppercase font-bold">Total de Aprovados</p>
              <p className="text-2xl font-black text-blue-300">{totals.totalAprovados.toLocaleString('pt-BR')}</p>
            </CardContent>
          </Card>
          <Card className="bg-neutral-900/80 border border-neutral-800 shadow">
            <CardContent className="p-3 space-y-1">
              <p className="text-xs text-gray-400 uppercase font-bold">Cargos Vagos</p>
              <p className="text-2xl font-black text-green-300">{totals.totalCargosVagos.toLocaleString('pt-BR')}</p>
            </CardContent>
          </Card>
          <Card className="bg-neutral-900/80 border border-neutral-800 shadow">
            <CardContent className="p-3 space-y-1">
              <p className="text-xs text-gray-400 uppercase font-bold">Vagas a serem criadas</p>
              <p className="text-2xl font-black text-yellow-300">
                {totals.totalAguardando.toLocaleString('pt-BR')}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-2">
          {data.map((item, idx) => (
            <Card key={item.cargo} className="bg-neutral-900/70 border border-neutral-800 shadow-sm">
              <CardHeader>
                <CardTitle className="text-white font-black uppercase tracking-wide">{item.cargo}</CardTitle>
              </CardHeader>
              <CardContent className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="flex flex-col text-sm text-gray-300 font-bold">
                  Total Aprovados
                  <input
                    type="number"
                    min={0}
                    value={item.totalAprovados}
                    readOnly
                    disabled
                    className="mt-1 px-3 py-2 rounded bg-neutral-900 border border-neutral-800 text-gray-300 opacity-80 cursor-not-allowed"
                  />
                  <span className="text-[11px] text-gray-500 mt-1">Automático (classificação)</span>
                </label>
                <label className="flex flex-col text-sm text-gray-300 font-bold">
                  BI
                  <input
                    type="number"
                    min={0}
                    value={item.bi}
                    onChange={(e) => handleChange(idx, 'bi', Number(e.target.value))}
                    className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col text-sm text-gray-300 font-bold">
                  MACRO
                  <input
                    type="number"
                    min={0}
                    value={item.macro}
                    onChange={(e) => handleChange(idx, 'macro', Number(e.target.value))}
                    className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                  />
                </label>
                <div className="self-end">
                  <p className="text-xs text-gray-500 font-bold">
                    Cargos Vagos (BI + MACRO): {item.cargosVagos.toLocaleString('pt-BR')}
                  </p>
                  <p className="text-[11px] text-gray-500 font-bold">
                    Vagas a serem criadas: {Math.max(0, item.totalAprovados - Math.max(0, item.cargosVagos)).toLocaleString('pt-BR')}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-right pt-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide shadow hover:from-yellow-600 hover:to-yellow-700 disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>

        <div className="pt-6 border-t border-neutral-800">
          <AdminNewsSection />
        </div>
      </div>
    </div>
  );
}
