import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/app/components/Header';
import { Hero } from '@/app/components/Hero';
import { AboutSection } from '@/app/components/AboutSection';
import { BoardSection } from '@/app/components/BoardSection';
import { StateBoardSection } from '@/app/components/StateBoardSection';
import { ApprovedSection } from '@/app/components/ApprovedSection';
import { PhasesSection } from '@/app/components/PhasesSection';
import { NewsSection } from '@/app/components/NewsSection';
import { Footer } from '@/app/components/Footer';
import { AdminApprovedPage } from '@/app/components/AdminApprovedPage';
import { CandidateTable } from '@/app/components/CandidateTable';
import { ClassSimulator } from '@/app/components/ClassSimulator';
import { Skeleton } from '@/app/components/ui/skeleton';
import type { Candidate } from '@/app/data/candidates';
import { clearAuthSession, hasValidAuthSession, persistAuthSession } from '@/app/utils/auth';

type Page = 'home' | 'admin' | 'classificacao' | 'simulador';

const pageFromPath = (pathname: string): Page => {
  if (pathname === '/admin') return 'admin';
  if (pathname === '/classificacao') return 'classificacao';
  if (pathname === '/simulador') return 'simulador';
  return 'home';
};

function SimulatorLoadingSkeleton() {
  const cargoCards = [
    'DPF',
    'PCF-1',
    'PCF-2',
    'PCF-3',
    'PCF-5',
    'PCF-7',
    'PCF-11',
    'PCF-12',
    'PCF-16',
    'PCF-17',
    'PCF-19',
    'PCF-20',
    'PCF-21',
    'PCF-22',
    'EPF',
    'APF',
    'PPF',
  ];

  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <Skeleton className="h-4 w-4 rounded bg-yellow-500/30" />
          <Skeleton className="h-5 w-56 rounded bg-yellow-500/30" />
        </div>
        <div className="overflow-x-auto pb-2 scrollbar-yellow">
          <div className="min-w-[800px] grid grid-cols-4 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-7 gap-5 pr-3">
            {cargoCards.map((label) => (
              <div
                key={label}
                className="p-3.5 bg-yellow-400/5 border border-yellow-600/30 rounded text-center min-w-[180px] max-w-[180px] h-full"
              >
                <p className="text-[11px] text-yellow-500/90 font-bold mb-1 tracking-tight uppercase">{label}</p>
                <div className="flex flex-col items-center gap-2 mt-1">
                  <Skeleton className="h-8 w-14 rounded bg-yellow-500/20" />
                  <Skeleton className="h-3 w-16 rounded bg-yellow-500/20" />
                </div>
                <div className="mt-3 space-y-1.5 flex flex-col items-center">
                  <Skeleton className="h-3 w-24 rounded bg-neutral-700/70" />
                  <Skeleton className="h-3 w-20 rounded bg-neutral-700/70" />
                  <Skeleton className="h-3 w-20 rounded bg-neutral-700/70" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-60 rounded bg-yellow-500/30" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded bg-neutral-800" />
            <Skeleton className="h-5 w-20 rounded bg-neutral-800" />
            <Skeleton className="h-8 w-8 rounded bg-neutral-800" />
            <Skeleton className="h-8 w-24 rounded bg-yellow-500/30" />
          </div>
        </div>
        <Skeleton className="h-28 rounded-lg bg-neutral-900/70" />
        <Skeleton className="h-28 rounded-lg bg-neutral-900/70" />
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>(() => pageFromPath(window.location.pathname));
  const [isAuthenticated, setIsAuthenticated] = useState(() => hasValidAuthSession());
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState<string | null>(null);
  const [cargoFetch, setCargoFetch] = useState<'agente' | 'escrivao' | 'papiloscopista' | 'delegado' | 'perito'>('perito');
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(50);
  const [candidatesTotal, setCandidatesTotal] = useState(0);
  const [turmas, setTurmas] = useState<any[]>([]);
  const [turmasLoading, setTurmasLoading] = useState(false);
  const [turmasError, setTurmasError] = useState<string | null>(null);
  const [turmaApfOrdenada, setTurmaApfOrdenada] = useState<any[]>([]);
  const [turmaApfResumo, setTurmaApfResumo] = useState<{ configuradas: number; preenchidas: number; contagens?: any } | null>(null);

  useEffect(() => {
    const syncPage = () => setPage(pageFromPath(window.location.pathname));
    window.addEventListener('popstate', syncPage);
    syncPage();
    setIsAuthenticated(hasValidAuthSession());
    return () => {
      window.removeEventListener('popstate', syncPage);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page]);

  useEffect(() => {
    const syncAuth = () => setIsAuthenticated(hasValidAuthSession());
    window.addEventListener('focus', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('focus', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const handleLogin = () => {
    const secret = import.meta.env.VITE_ADMIN_KEY || 'adminpf';
    if (password === secret) {
      persistAuthSession();
      setIsAuthenticated(true);
      setPassword('');
      setError(null);
    } else {
      setError('Senha inválida.');
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    if (page !== 'classificacao' && page !== 'simulador') return;
    const controller = new AbortController();
    const loadCandidates = async () => {
      try {
        setCandidatesLoading(true);
        setCandidatesError(null);
        const requestTs = Date.now().toString();
        // Ordenação básica para a chamada da API (servidor já ordena por classificação geral)
        const sortField = 'geral';
        const sortDir: 'asc' | 'desc' = 'asc';
        const baseEnv = import.meta.env.VITE_API_BASE;
        const base =
          baseEnv !== undefined
            ? baseEnv
            : window.location.port === '5173'
            ? 'http://localhost:3001'
            : '';
        // Para o simulador precisamos de TODOS os cargos; para classificação, apenas o selecionado.
        const cargosToLoad =
          page === 'simulador'
            ? (['agente', 'escrivao', 'papiloscopista', 'delegado', 'perito'] as typeof cargoFetch[])
            : [cargoFetch];

        const fetchCargo = async (cargo: typeof cargoFetch) => {
          const params = new URLSearchParams({
            cargo,
            page: '1',
            pageSize: '5000',
            sortField,
            sortDir,
            _ts: requestTs,
          });
          const url = `${base}/api/candidates?${params.toString()}`;
          console.log('[candidates] fetching', url);
          const res = await fetch(url, {
            signal: controller.signal,
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache',
              Pragma: 'no-cache',
            },
          });
          if (!res.ok) throw new Error(`Erro ao carregar candidatos (${cargo})`);
          const payload = await res.json();
          const data = Array.isArray(payload) ? payload : payload.data;
          const total = payload.total ?? data?.length ?? 0;
          return { data: data || [], total };
        };

        const results = await Promise.all(cargosToLoad.map(fetchCargo));
        const merged = results.flatMap(r => r.data);
        const totalSum = results.reduce((acc, r) => acc + r.total, 0);
        setCandidates(merged);
        setCandidatesTotal(totalSum);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        console.error('[candidates] fetch error', err);
        setCandidatesError('Não foi possível carregar os candidatos: ' + (err as Error).message);
      } finally {
        setCandidatesLoading(false);
      }
    };
    loadCandidates();
    return () => controller.abort();
  }, [page, isAuthenticated, cargoFetch, tablePage, tablePageSize]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (page !== 'simulador') return;
    const controller = new AbortController();
    const loadTurmas = async () => {
      try {
        setTurmasLoading(true);
        setTurmasError(null);
        const baseEnv = import.meta.env.VITE_API_BASE;
        const base =
          baseEnv !== undefined
            ? baseEnv
            : window.location.port === '5173'
            ? 'http://localhost:3001'
            : '';
        const params = new URLSearchParams({ turma: '1', cargo: 'apf', _ts: Date.now().toString() });
        const url = `${base}/api/turmas?${params.toString()}`;
        const res = await fetch(url, {
          signal: controller.signal,
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });
        if (!res.ok) throw new Error('Erro ao carregar turmas');
        const payload = await res.json();
        setTurmas(Array.isArray(payload) ? payload : []);

        // Ordenada com quotas
        const urlOrd = `${base}/api/turmas/ordenada?${params.toString()}`;
        const resOrd = await fetch(urlOrd, {
          signal: controller.signal,
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });
        if (resOrd.ok) {
          const json = await resOrd.json();
          setTurmaApfOrdenada(json.aprovados || []);
          setTurmaApfResumo({
            configuradas: json.resumo?.configuradas ?? 0,
            preenchidas: json.resumo?.preenchidas ?? (json.aprovados?.length ?? 0),
            contagens: json.resumo?.contagens || json.contagens || {},
          });
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setTurmasError((err as Error).message);
      } finally {
        setTurmasLoading(false);
      }
    };
    loadTurmas();
    return () => controller.abort();
  }, [page, isAuthenticated]);

  const approvedCandidates = useMemo(() => {
    // Relaxa o filtro apenas para APF: há registros com classificação oficial,
    // mas `situacaoFinal` inconsistente na API local.
    const isApf = (c: any) => (c?.cargo || '').toString().toUpperCase().includes('AGENTE DE POLÍCIA FEDERAL'.toUpperCase());
    const norm = (v: any) => (v ?? '').toString().trim().toLowerCase();
    const isExplicitReprovado = (c: any) => {
      const sf = norm(c?.situacaoFinal);
      const s = norm(c?.situacao);
      return /reprov|elim|desclass/.test(sf) || /reprov|elim|desclass/.test(s);
    };
    const isExplicitAprovado = (c: any) => {
      const sf = norm(c?.situacaoFinal);
      const s = norm(c?.situacao);
      return sf === 'aprovado' || s === 'aprovado';
    };
    const hasAnyClassificacao = (c: any) =>
      c.classificacaoGeral !== null && c.classificacaoGeral !== undefined ||
      c.classificacaoAmpla !== null && c.classificacaoAmpla !== undefined ||
      c.classificacaoPPP !== null && c.classificacaoPPP !== undefined ||
      c.classificacaoPCD !== null && c.classificacaoPCD !== undefined;

    return candidates.filter((c: any) => {
      if (isExplicitReprovado(c)) return false;
      if (isExplicitAprovado(c)) return true;
      if (!isApf(c)) return false;
      return hasAnyClassificacao(c);
    });
  }, [candidates]);

  const handleLogout = () => {
    clearAuthSession();
    setIsAuthenticated(false);
    setPassword('');
    window.location.href = '/';
  };

  const renderLogin = (title: string, subtitle: string, highlight?: string) => (
    <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-xl font-black uppercase tracking-wide mb-1 text-center">{title}</h1>
        <p className="text-center text-gray-400 text-sm mb-4">
          {subtitle} {highlight && <span className="text-yellow-400 font-bold">{highlight}</span>}
        </p>
        <label className="flex flex-col text-sm font-bold text-gray-300 mb-3">
          Senha
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
          />
        </label>
        {error && <p className="text-red-400 text-sm font-bold mb-3">{error}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => (window.location.href = '/')}
            className="flex-1 px-4 py-2 border border-neutral-700 text-white rounded-lg font-bold uppercase tracking-wide hover:border-yellow-500"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleLogin}
            className="flex-1 px-4 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide shadow hover:from-yellow-600 hover:to-yellow-700"
          >
            Entrar
          </button>
        </div>
      </div>
    </div>
  );

  if (page === 'admin') {
    if (!isAuthenticated) {
    return renderLogin('Área Administrativa', 'Informe a senha para acessar a área restrita.');
    }
    return (
      <div className="min-h-screen bg-black">
        <Header currentPage="admin" isAuthenticated={isAuthenticated} onLogout={handleLogout} />
        <AdminApprovedPage onLogout={handleLogout} />
      </div>
    );
  }

  if (page === 'classificacao') {
    if (!isAuthenticated) {
      return renderLogin('Classificação', 'Área restrita. Digite a senha para ver a lista de candidatos.');
    }
    return (
      <div className="min-h-screen bg-black">
        <Header currentPage="classificacao" isAuthenticated={isAuthenticated} onLogout={handleLogout} />
        <section className="py-16 bg-neutral-950">
          <div className="container mx-auto px-4 space-y-6">
            <div className="text-center">
              <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
                <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Classificação</span>
              </div>
              <h2 className="text-3xl md:text-4xl font-black mb-3 text-white uppercase tracking-tight">
                Lista de Aprovados
              </h2>
              <p className="text-lg text-gray-400 max-w-3xl mx-auto">
                Consulte a classificação, notas e situação de cada candidato aprovado ou em andamento.
              </p>
              {candidatesError && <p className="text-red-400 font-bold mt-2">{candidatesError}</p>}
            </div>
            <CandidateTable
              candidates={candidates}
              currentCargo={cargoFetch}
              onCargoChange={(cargoKey) => setCargoFetch(cargoKey)}
              loading={candidatesLoading}
              page={tablePage}
              pageSize={tablePageSize}
              totalCount={candidatesTotal}
              onPageChange={setTablePage}
              onPageSizeChange={(size) => {
                setTablePageSize(size);
                setTablePage(1);
              }}
            />
          </div>
        </section>
        <Footer />
      </div>
    );
  }

  if (page === 'simulador') {
    if (!isAuthenticated) {
      return renderLogin('Simulador', 'Área restrita. Digite a senha para acessar o simulador.');
    }
    return (
      <div className="min-h-screen bg-black">
        <Header currentPage="simulador" isAuthenticated={isAuthenticated} onLogout={handleLogout} />
        <section className="py-16 bg-black">
          <div className="container mx-auto px-4 space-y-6">
            <div className="text-center">
              <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
                <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Simulador</span>
              </div>
              <h2 className="text-3xl md:text-4xl font-black mb-3 text-white uppercase tracking-tight">
                Simule a formação da turma
              </h2>
              <p className="text-lg text-gray-400 max-w-3xl mx-auto">
                Ajuste as vagas por modalidade e veja quem seria convocado para cada cargo.
              </p>
              {candidatesError && <p className="text-red-400 font-bold mt-2">{candidatesError}</p>}
            </div>
            {candidatesLoading ? (
              <SimulatorLoadingSkeleton />
            ) : (
              <ClassSimulator
                candidates={approvedCandidates}
                turmas={turmas}
                turmasLoading={turmasLoading}
                turmasError={turmasError}
                turmaApfOrdenada={turmaApfOrdenada}
                turmaApfResumo={turmaApfResumo}
              />
            )}
          </div>
        </section>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black">
      <Header currentPage="home" isAuthenticated={isAuthenticated} onLogout={handleLogout} />
      <Hero />
      <AboutSection />
      <BoardSection />
      <StateBoardSection />
      <ApprovedSection />
      <PhasesSection />
      <NewsSection />
      <Footer />
    </div>
  );
}
