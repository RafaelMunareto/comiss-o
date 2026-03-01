import { useEffect, useMemo, useState } from 'react';
import { Users, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';

type ApprovedItem = {
  cargo: string;
  totalAprovados: number;
  cargosVagos: number;
  updatedAt?: string;
};

type ApprovedCachePayload = {
  data: ApprovedItem[];
  updatedAt: string;
};

const APPROVED_CACHE_KEY = 'approved_by_cargo_v1';

// Fallback local caso a API não responda
const fallbackApprovedByCargo: ApprovedItem[] = [
  { cargo: 'Delegado de Polícia Federal', totalAprovados: 0, cargosVagos: 0 },
  { cargo: 'Agente de Polícia Federal', totalAprovados: 0, cargosVagos: 0 },
  { cargo: 'Escrivão de Polícia Federal', totalAprovados: 0, cargosVagos: 0 },
  { cargo: 'Perito Criminal Federal', totalAprovados: 0, cargosVagos: 0 },
  { cargo: 'Papiloscopista Policial Federal', totalAprovados: 0, cargosVagos: 0 },
];

export function ApprovedSection() {
  const [data, setData] = useState<ApprovedItem[]>(() => readApprovedCache()?.data ?? fallbackApprovedByCargo);
  const [updatedAt, setUpdatedAt] = useState<string>(() => readApprovedCache()?.updatedAt ?? '-');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const base = import.meta.env.VITE_API_BASE || '';
        const res = await fetch(`${base}/api/approved`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Erro ao carregar: ${res.status}`);
        const payload = await res.json();
        setData(payload);
        writeApprovedCache(payload, updatedAt);

        const latest = payload
          .map((item: ApprovedItem) => item.updatedAt)
          .filter(Boolean)
          .map((d) => new Date(d as string).getTime())
          .filter((n) => !Number.isNaN(n));
        if (latest.length) {
          const max = Math.max(...latest);
          const formatted = formatBRDate(new Date(max));
          setUpdatedAt(formatted);
          writeApprovedCache(payload, formatted);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError('Não foi possível carregar os dados agora. Exibindo fallback em zero.');
      } finally {
        setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, []);

  const { totalAprovados, totalCargosVagos, totalAguardando } = useMemo(() => {
    return data.reduce(
      (acc, item) => {
        const vagosPositivo = Math.max(0, item.cargosVagos);
        acc.totalAprovados += item.totalAprovados;
        acc.totalCargosVagos += vagosPositivo;
        acc.totalAguardando += Math.max(0, item.totalAprovados - vagosPositivo);
        return acc;
      },
      { totalAprovados: 0, totalCargosVagos: 0, totalAguardando: 0 }
    );
  }, [data]);

  return (
    <section id="aprovados" className="py-16 bg-neutral-900">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Estatísticas</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Aprovados por Cargo
          </h2>
         
         
        </div>

        <div className="text-center mt-2 mb-10">
          <a
            href="/classificacao"
            className="inline-flex items-center justify-center px-8 py-4 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg hover:from-yellow-600 hover:to-yellow-700 transition-all font-black uppercase tracking-wide shadow-lg hover:shadow-xl hover:shadow-yellow-500/20"
          >
            Abrir Classificação
          </a>
        </div>
        <p className="text-xs text-gray-200 text-right pr-4 mb-2 italic">
          Atualizado em {updatedAt}
        </p>

        {loading && (
          <p className="text-center text-yellow-400 font-bold mb-4">Carregando dados...</p>
        )}
        {error && (
          <p className="text-center text-red-400 font-bold mb-4">{error}</p>
        )}
        {/* Resumo Geral */}
        <div className="grid md:grid-cols-3 gap-6 mb-12">
          <Card className="bg-gradient-to-br from-neutral-800 to-neutral-900 border-2 border-neutral-700">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400 mb-1 uppercase tracking-wide font-bold">Total de Aprovados</p>
                  <p className="text-4xl font-black text-white">{totalAprovados.toLocaleString('pt-BR')}</p>
                </div>
                <Users className="w-14 h-14 text-yellow-500" strokeWidth={2} />
              </div>
              
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-900/40 to-neutral-900 border-2 border-green-700/50">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-400 mb-1 uppercase tracking-wide font-bold">Cargos Vagos</p>
                  <p className="text-4xl font-black text-white">{totalCargosVagos.toLocaleString('pt-BR')}</p>
                </div>
                <TrendingUp className="w-14 h-14 text-green-500" strokeWidth={2} />
              </div>
            </CardContent>
            
         
          </Card>

          <Card className="bg-gradient-to-br from-yellow-900/40 to-neutral-900 border-2 border-yellow-700/50">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-yellow-400 mb-1 uppercase tracking-wide font-bold">Vagas a serem criadas</p>
                  <p className="text-4xl font-black text-white">{totalAguardando.toLocaleString('pt-BR')}</p>
                </div>
                <Users className="w-14 h-14 text-yellow-500" strokeWidth={2} />
              </div>
               <p className="text-xs text-gray-400 max-w-1xl mx-auto">
            Os cargos com números de vagas maior que a necessidade não foram contabilizados.
          </p>
            </CardContent>
            
          </Card>
       
        </div>
        
        {/* Detalhamento por Cargo */}
        <div className="grid md:grid-cols-2 gap-6">
          {data.map((item, index) => (
            <Card key={index} className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 transition-colors">
              <CardHeader>
                <CardTitle className="text-white font-black uppercase tracking-wide">{item.cargo}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {(() => {
                    const vagosPositivo = Math.max(0, item.cargosVagos);
                    const aguardando = item.totalAprovados - vagosPositivo; // pode ser negativo; mostramos valor real por cargo
                    const percentualBruto =
                      item.totalAprovados > 0 ? (item.cargosVagos / item.totalAprovados) * 100 : 0;
                    const percentual = Math.max(0, Math.min(100, percentualBruto));
                    const atingiu100 = item.totalAprovados > 0 && percentualBruto >= 100;
                    return (
                      <>
                        <div className="flex justify-between items-center">
                          <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Total de Aprovados:</span>
                          <span className="font-black text-xl text-white">
                            {item.totalAprovados.toLocaleString('pt-BR')}
                          </span>
                        </div>
                        
                        <div className="flex justify-between items-center">
                          <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Cargos Vagos:</span>
                          <span className="font-black text-xl text-green-500">
                            {item.cargosVagos.toLocaleString('pt-BR')}
                          </span>
                        </div>
                        
                        <div className="flex justify-between items-center">
                          <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Vagas a serem criadas:</span>
                          <span className="font-black text-xl text-yellow-500">
                            {aguardando.toLocaleString('pt-BR')}
                          </span>
                        </div>
                
                        {/* Barra de Progresso */}
                        <div className="mt-4">
                          <div className="w-full bg-neutral-700 rounded-full h-4 overflow-hidden">
                            <div
                              className={`h-4 transition-[width,background-color] duration-700 ease-out shadow-lg ${
                                atingiu100
                                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500'
                                  : 'bg-gradient-to-r from-green-600 to-green-500'
                              }`}
                              style={{
                                width: `${percentual}%`,
                              }}
                            />
                          </div>
                          <p className={`mt-2 text-center text-sm font-bold ${atingiu100 ? 'text-blue-400' : 'text-gray-400'}`}>
                            {item.totalAprovados > 0 ? `${percentual.toFixed(1)}%` : '0%'}
                          </p> 
                        </div>
                      </>
                    );
                  })()}
                </div>


              </CardContent>
            </Card>
          ))}
        </div>

      </div>
    </section>
  );
}

function formatBRDate(d: Date) {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function readApprovedCache(): ApprovedCachePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(APPROVED_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ApprovedCachePayload;
    if (!parsed || !Array.isArray(parsed.data)) return null;
    return {
      data: parsed.data,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '-',
    };
  } catch {
    return null;
  }
}

function writeApprovedCache(data: ApprovedItem[], updatedAt: string) {
  if (typeof window === 'undefined') return;
  try {
    const payload: ApprovedCachePayload = { data, updatedAt };
    window.localStorage.setItem(APPROVED_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignora erro de cache sem afetar renderização
  }
}
