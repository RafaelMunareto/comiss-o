import { useState, useMemo } from 'react';
import { Candidate, Cargo, Modalidade } from '../App';
import { Search, Filter, CheckCircle2, XCircle, Clock, Minus, Users, Award, TrendingUp } from 'lucide-react';
import { useEffect } from 'react';

interface Props {
  candidates: Candidate[];
  currentCargo: 'agente' | 'escrivao' | 'papiloscopista' | 'delegado' | 'perito';
  onCargoChange: (cargo: Props['currentCargo']) => void;
  loading?: boolean;
  page: number;
  pageSize: number;
  totalCount?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

const StatusIcon = ({ status }: { status: boolean | null }) => {
  if (status === true) return <CheckCircle2 className="w-4 h-4 text-green-500" />;
  if (status === null) return <XCircle className="w-4 h-4 text-red-500" />;
  return <Minus className="w-4 h-4 text-zinc-600" />;
};

// Converte valores (string/number) para status booleano do TAF/Exame: 1/aprovado => true, 0/null/reprovado => null
const phaseToBool = (value: any): boolean | null => {
  if (value === null || value === undefined) return null;
  const normalized = value.toString().trim().toLowerCase();
  if (normalized === '1' || normalized === 'true' || normalized.includes('aprov')) return true;
  if (normalized === '0' || normalized === 'false' || normalized.includes('reprov') || normalized.includes('elim')) return null;
  // valores não mapeados: considerar reprovado para ser conservador
  return null;
};

const intFlagToBool = (value: any): boolean | null => {
  if (value === null || value === undefined) return null;
  const raw = value.toString().trim();
  const n = Number(raw.replace(',', '.'));
  if (Number.isFinite(n) && n === 1) return true;
  if (Number.isFinite(n) && n === 0) return null;
  const norm = raw.toLowerCase();
  if (['sim', 's', 'yes', 'y', 'true', '1'].includes(norm)) return true;
  if (['nao', 'não', 'n', 'no', 'false', '0'].includes(norm)) return null;
  return null;
};

const fmt = (n: number) => Number(n || 0).toLocaleString('pt-BR');

const parseModalidade = (value: string | null | undefined) => {
  const normalized = (value || 'Ampla').toString().toUpperCase();
  // Suporta separadores "+" ou "/" entre modalidades combinadas
  const parts = normalized
    .split(/[+/]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const set = new Set(parts);
  return {
    hasAmpla: set.has('AMPLA'),
    hasPPP: set.has('PPP'),
    hasPCD: set.has('PCD'),
    isCombo: set.size > 1,
  };
};

const toNumberOrNull = (v: any) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Nota mínima na discursiva final por cargo
const minDiscursivaFinal = (cargo: string | undefined | null) => {
  const c = (cargo || '').toLowerCase();
  if (c.includes('delegado')) return 12; // prova valendo 24
  // Agente, Escrivão, Papiloscopista, Perito: prova valendo 20, mínimo 10
  return 10;
};

const areaNumber = (area: string | null | undefined) => {
  const n = Number((area || '').toString().replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const phaseApproved = (v: any): boolean => {
  if (v === undefined || v === null) return false;
  if (typeof v === 'boolean') return v;
  const normalized = v.toString().trim().toLowerCase();
  if (normalized === '1' || normalized === 'true') return true;
  if (normalized.includes('aprov')) return true;
  const num = Number(normalized);
  if (Number.isFinite(num) && num !== 0) return true;
  return false;
};

const getDerivedStatus = (c: any) => {
  const tafOk = phaseApproved(c.fases?.taf?.status ?? (c as any).taf);
  const exameOk = phaseApproved(c.fases?.examesMedicos?.status ?? (c as any).exame_medico);
  const { hasAmpla, hasPCD, hasPPP } = parseModalidade((c as any).modalidadeOriginal ?? c.modalidade as string);
  const biopsicoOk = !hasPCD || intFlagToBool((c as any).biopisico) === true;
  const heteroOk = !hasPPP || intFlagToBool((c as any).hetero) === true;
  const psicoOk = phaseApproved(c.fases?.psicotecnico?.status ?? (c as any).psicotecnico);
  const subjudiceOk = intFlagToBool((c as any).subjudice) === true;
  const isAgente = (c?.cargo || '').toString().toLowerCase().startsWith('agente');
  const cbOk = !isAgente || intFlagToBool((c as any).cb) === true;

  const trilhaPPP = hasPPP && heteroOk && tafOk && exameOk && psicoOk && cbOk;
  const trilhaPCD = hasPCD && biopsicoOk && tafOk && exameOk && psicoOk && cbOk;
  const trilhaAmpla = hasAmpla && tafOk && exameOk && psicoOk && cbOk;

  if (subjudiceOk || trilhaPPP || trilhaPCD || trilhaAmpla) return 'Aprovado';
  return 'Reprovado';
};

export function CandidateTable({
  candidates,
  currentCargo,
  onCargoChange,
  loading = false,
  page,
  pageSize,
  totalCount,
  onPageChange,
  onPageSizeChange,
}: Props) {
  const [searchTerm, setSearchTerm] = useState('');
  const [cargoFilter, setCargoFilter] = useState<'Agente' | 'Escrivão' | 'Papiloscopista' | 'Delegado' | 'Perito'>('Perito');
  const [modalidadeFilter, setModalidadeFilter] = useState<Modalidade | 'Todos'>('Todos');
  const [situacaoFilter, setSituacaoFilter] = useState<'Todos' | 'Aprovado' | 'Reprovado'>('Aprovado');
  const [areaFilter, setAreaFilter] = useState<string | 'Todas'>('Todas');
  const [sortField, setSortField] = useState<'inscricao' | 'nome' | 'area' | 'modalidade' | 'geral' | 'ampla' | 'ppp' | 'pcd' | 'notaTotal' | 'notaObj' | 'notaDiscProv' | 'notaDiscFinal' | 'notaCB' | 'notaEsp' | 'provaOral' | 'taf' | 'exame' | 'subjudice' | 'biopsico' | 'hetero' | 'gestante' | 'psicotec' | 'cb' | 'situacao'>('notaTotal');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const filteredCandidates = useMemo(() => {
    return candidates.filter(candidate => {
      const matchesSearch = 
        candidate.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        candidate.inscricao.toLowerCase().includes(searchTerm.toLowerCase());
      
      const cargoLower = candidate.cargo.toLowerCase();
      const matchesCargo =
        cargoFilter === 'Perito'
          ? cargoLower.includes('perito')
          : cargoFilter === 'Agente'
          ? cargoLower.startsWith('agente')
          : cargoFilter === 'Escrivão'
          ? cargoLower.startsWith('escriv')
          : cargoFilter === 'Papiloscopista'
          ? cargoLower.startsWith('papiloscopista')
          : cargoFilter === 'Delegado'
          ? cargoLower.startsWith('delegado')
          : false;

  const { hasAmpla, hasPPP, hasPCD, isCombo } = parseModalidade((candidate as any).modalidadeOriginal ?? candidate.modalidade as string);
      const matchesModalidade =
        modalidadeFilter === 'Todos' ||
        (modalidadeFilter === 'Ampla' && hasAmpla) || // inclui combos com Ampla
        (modalidadeFilter === 'PPP' && hasPPP && !hasAmpla) || // PPP puro (sem Ampla)
        (modalidadeFilter === 'PCD' && hasPCD && !hasAmpla) || // PCD puro (sem Ampla)
        (modalidadeFilter === 'Subjudice' && intFlagToBool((candidate as any).subjudice) === true);

      const derivedStatus = getDerivedStatus(candidate);
      const matchesSituacao = situacaoFilter === 'Todos' || derivedStatus === situacaoFilter;
      const matchesArea = areaFilter === 'Todas' || candidate.area?.toString() === areaFilter;
      
      return matchesSearch && matchesCargo && matchesModalidade && matchesSituacao && matchesArea;
    });
  }, [candidates, searchTerm, cargoFilter, modalidadeFilter, situacaoFilter, areaFilter]);

  const isDelegadoView = cargoFilter === 'Delegado' || currentCargo === 'delegado';
  const isAgenteView = cargoFilter === 'Agente' || currentCargo === 'agente';

  // Quais colunas de classificação mostrar conforme filtro de modalidade
  // Ocultamos classificação geral conforme solicitado
  const showGeralCol = false;
  const showAmplaCol = modalidadeFilter === 'Todos' || modalidadeFilter === 'Ampla';
  const showPPPCol = modalidadeFilter === 'Todos' || modalidadeFilter === 'PPP';
  const showPCDCol = modalidadeFilter === 'Todos' || modalidadeFilter === 'PCD';

  // Ordenação
  const sortedCandidates = useMemo(() => {
    const getValue = (c: any) => {
      const areaNum = areaNumber(c.area);
      const isPerito = (c.cargo || '').toLowerCase().includes('perito');
      // Só aplica offset de área quando estamos vendo todas as áreas de perito.
      const areaOffset =
        isPerito && areaNum !== null && areaFilter === 'Todas'
          ? areaNum * 10000
          : 0;
      switch (sortField) {
        case 'inscricao': return c.inscricao;
        case 'nome': return c.nome;
        case 'area': return c.area ?? '';
        case 'modalidade': return c.modalidade ?? '';
        case 'geral': return (c.classificacaoGeral ?? Number.MAX_SAFE_INTEGER) + areaOffset;
        case 'ampla': return (c.classificacaoAmpla ?? Number.MAX_SAFE_INTEGER) + areaOffset;
        case 'ppp': return (c.classificacaoPPP ?? Number.MAX_SAFE_INTEGER) + areaOffset;
        case 'pcd': return (c.classificacaoPCD ?? Number.MAX_SAFE_INTEGER) + areaOffset;
        case 'notaTotal': return toNumberOrNull(c.notaTotal) ?? -Infinity;
        case 'notaObj': return toNumberOrNull(c.notaObjetiva ?? (c as any).nota_objetiva) ?? -Infinity;
        case 'notaDiscProv': return toNumberOrNull(c.notaDiscursivaProvisoria ?? (c as any).nota_discursiva_provisoria) ?? -Infinity;
        case 'notaDiscFinal': return toNumberOrNull(c.notaDiscursivaFinal ?? (c as any).nota_discursiva_final) ?? -Infinity;
        case 'notaCB': return toNumberOrNull((c as any).notaCB) ?? -Infinity;
        case 'notaEsp': return toNumberOrNull((c as any).notaEsp) ?? -Infinity;
        case 'provaOral': return toNumberOrNull((c as any).provaOral ?? (c as any).prova_oral) ?? -Infinity;
        case 'taf': return phaseApproved(c.fases?.taf?.status ?? (c as any).taf) ? 1 : 0;
        case 'exame': return phaseApproved(c.fases?.examesMedicos?.status ?? (c as any).exame_medico) ? 1 : 0;
        case 'subjudice': return intFlagToBool((c as any).subjudice) ? 1 : 0;
        case 'biopsico': return intFlagToBool((c as any).biopisico) ? 1 : 0;
        case 'hetero': return intFlagToBool((c as any).hetero) ? 1 : 0;
        case 'gestante': return intFlagToBool((c as any).gestante) ? 1 : 0;
        case 'psicotec': return phaseApproved(c.fases?.psicotecnico?.status ?? (c as any).psicotecnico) ? 1 : 0;
        case 'cb':
          return intFlagToBool((c as any).cb) ? 1 : 0;
        case 'situacao': return c.situacao ?? '';
        default: return c.classificacaoGeral ?? Number.MAX_SAFE_INTEGER;
      }
    };
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filteredCandidates].sort((a, b) => {
      const va = getValue(a);
      const vb = getValue(b);
      if (va === vb) return 0;

      // nulls/ -Infinity (sem nota) vão para o fim em ambos sentidos
      const vaNull = va === null || va === -Infinity;
      const vbNull = vb === null || vb === -Infinity;
      if (vaNull && !vbNull) return 1;
      if (!vaNull && vbNull) return -1;

      if (typeof va === 'string' || typeof vb === 'string') {
        return va.toString().localeCompare(vb.toString()) * dir;
      }
      return (va - vb) * dir;
    });
  }, [filteredCandidates, sortField, sortDir]);

  // Paginação (server-driven + fallback local)
  // Paginação sempre no front (já trazemos até 5000 registros por cargo)
  const effectiveTotal = sortedCandidates.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedCandidates = sortedCandidates.slice(
    (currentPage - 1) * pageSize,
    (currentPage - 1) * pageSize + pageSize
  );

  // Rank perito por área (apenas aprovados) usando o conjunto completo para não mudar com a busca
  const peritoRankMap = useMemo(() => {
    if (currentCargo !== 'perito') return new Map<number, number>();
    const map = new Map<number, number>();
    const groups = new Map<string, Candidate[]>();
    candidates.forEach((c) => {
      const isSub = intFlagToBool((c as any).subjudice) === true;
      if (isSub) return; // não ranqueia subjudice
      const key = c.area ? String(c.area) : 'Sem área';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(c);
    });
    groups.forEach((list) => {
      const aprovados = list
        .filter((c) => getDerivedStatus(c) === 'Aprovado')
        .sort((a, b) => {
          if (b.notaTotal !== a.notaTotal) return b.notaTotal - a.notaTotal;
          const notaObjA = (a as any).notaObjetiva ?? (a as any).nota_objetiva ?? 0;
          const notaObjB = (b as any).notaObjetiva ?? (b as any).nota_objetiva ?? 0;
          if (notaObjB !== notaObjA) return notaObjB - notaObjA;
          return (a.nome || '').localeCompare(b.nome || '');
        });
      aprovados.forEach((c, idx) => {
        map.set(c.id, idx + 1);
      });
    });
    return map;
  }, [currentCargo, candidates, getDerivedStatus]);

  const areas = useMemo(() => {
    const uniqueAreas = new Set(candidates.map(c => c.area).filter(Boolean));
    return Array.from(uniqueAreas).sort((a, b) => {
      const numA = Number((a || '').toString().replace(/\\D/g, '')) || 0;
      const numB = Number((b || '').toString().replace(/\\D/g, '')) || 0;
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b);
    });
  }, [candidates]);

  // Sincronizar dropdown com cargo atual vindo do servidor
  useEffect(() => {
    const mapBack: Record<Props['currentCargo'], typeof cargoFilter> = {
      delegado: 'Delegado',
      agente: 'Agente',
      escrivao: 'Escrivão',
      papiloscopista: 'Papiloscopista',
      perito: 'Perito',
    };
    setCargoFilter(mapBack[currentCargo] ?? 'Delegado');
    if (mapBack[currentCargo] !== 'Perito') {
      setAreaFilter('Todas');
    }
    onPageChange(1);
  }, [currentCargo]);

  // Reset página ao mudar filtros ou busca
  useEffect(() => {
    onPageChange(1);
  }, [searchTerm, modalidadeFilter, situacaoFilter, areaFilter, cargoFilter]);

  // Calcular estatísticas
  const stats = useMemo(() => {
    let total = 0;
    let aprovados = 0;
    let reprovados = 0;
    let ampla = 0,
      ppp = 0,
      pcd = 0,
      amplaPPP = 0,
      amplaPCD = 0,
      pcdPPP = 0,
      amplaPCDPPP = 0,
      subjudice = 0,
      gestante = 0;
    let temClassAmpla = 0,
      temClassPPP = 0,
      temClassPCD = 0;

    const peritoAreas: Record<string, number> =
      cargoFilter === 'Perito' ? {} : {};

    // Subjudice não entra em nenhum totalizador (exceto na contagem própria)
    filteredCandidates.forEach((c) => {
      const isSubjudice = intFlagToBool((c as any).subjudice) === true;
      if (isSubjudice) {
        subjudice += 1;
        return;
      }

      total += 1;

      const status = getDerivedStatus(c);
      if (status === 'Aprovado') aprovados += 1;
      else if (status === 'Reprovado') reprovados += 1;

      const rawModalidade = (c as any).modalidadeOriginal ?? c.modalidade;
      const { hasAmpla, hasPPP, hasPCD } = parseModalidade(
        rawModalidade as string
      );
      const isGestante = intFlagToBool((c as any).gestante) === true;
      if (isGestante) gestante += 1;

      // Contagens inclusivas (Ampla/PPP/PCD contam combos); combos detalhados abaixo
      if (hasAmpla) ampla += 1;
      if (hasPPP && !hasAmpla && !hasPCD) ppp += 1; // PPP puro
      if (hasPCD) pcd += 1;
      // Combinações
      if (hasAmpla && hasPPP && hasPCD) amplaPCDPPP += 1;
      else if (hasAmpla && hasPPP) amplaPPP += 1;
      else if (hasAmpla && hasPCD) amplaPCD += 1;
      else if (hasPPP && hasPCD) pcdPPP += 1;

      // Contagem por lista de classificação (combos contam; usa fallback na geral se preciso)
      const classAmplaVal = c.classificacaoAmpla ?? (hasAmpla ? c.classificacaoGeral : null);
      const classPPPVal = c.classificacaoPPP ?? (hasPPP ? c.classificacaoGeral : null);
      const classPCDVal = c.classificacaoPCD ?? (hasPCD ? c.classificacaoGeral : null);
      if (classAmplaVal !== null) temClassAmpla += 1;
      if (classPPPVal !== null) temClassPPP += 1;
      if (classPCDVal !== null) temClassPCD += 1;

      // Contagem por área para Perito
      if (cargoFilter === 'Perito') {
        const key = c.area ? String(c.area) : 'Sem área';
        peritoAreas[key] = (peritoAreas[key] || 0) + 1;
      }
    });
    
    return {
      total,
      aprovados,
      reprovados,
      modalidades: {
        ampla,
        ppp,
        pcd,
        amplaPPP,
        amplaPCD,
        pcdPPP,
        amplaPCDPPP,
        subjudice,
        gestante,
      },
      listas: {
        ampla: temClassAmpla,
        ppp: temClassPPP,
        pcd: temClassPCD
      },
      peritoAreas
    };
  }, [filteredCandidates, cargoFilter]);

  const renderNumber = (value: number | string, colorClass = 'text-yellow-400') =>
    loading ? (
      <span className={`inline-block h-5 w-20 rounded bg-yellow-500/20 animate-pulse ${colorClass === 'text-yellow-400' ? '' : ''}`} />
    ) : (
      <span className={colorClass}>{value}</span>
    );

  return (
    <div className="space-y-6">
      {/* Statistics Panel */}
       {/* Filters */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2">
          {/* Search */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-yellow-400 mb-1">
              Buscar
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-yellow-500" />
              <input
                type="text"
                placeholder="Nome ou inscrição..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1 bg-black border border-yellow-600 rounded text-yellow-400 placeholder-yellow-600/50 focus:outline-none focus:ring-1 focus:ring-yellow-500 text-xs"
              />
            </div>
          </div>

          {/* Cargo Filter (server fetch) */}
          <div>
            <label className="block text-xs font-medium text-yellow-400 mb-1">
              Cargo
            </label>
            <select
              value={cargoFilter}
              onChange={(e) => {
                const value = e.target.value as typeof cargoFilter;
                setCargoFilter(value);
                const keyMap: Record<typeof cargoFilter, Props['currentCargo']> = {
                  Todos: 'delegado',
                  Delegado: 'delegado',
                  Agente: 'agente',
                  Escrivão: 'escrivao',
                  Papiloscopista: 'papiloscopista',
                  Perito: 'perito',
                };
                onCargoChange(keyMap[value]);
                onPageChange(1);
              }}
              className="w-full px-2 py-1 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-1 focus:ring-yellow-500 text-xs"
            >
              <option value="Delegado">Delegado</option>
              <option value="Agente">Agente</option>
              <option value="Escrivão">Escrivão</option>
              <option value="Papiloscopista">Papiloscopista</option>
              <option value="Perito">Perito (todas as áreas)</option>
            </select>
          </div>

        
          {/* Área Filter */}
          <div>
            <label className="block text-xs font-medium text-yellow-400 mb-1">
              Área
            </label>
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value === 'Todas' ? 'Todas' : e.target.value)}
              className="w-full px-2 py-1 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-1 focus:ring-yellow-500 text-xs"
            >
              <option value="Todas">Todas</option>
              {areas.map(area => (
                <option key={area} value={area}>Área {area}</option>
              ))}
            </select>
          </div>

         

          {/* Modalidade Filter */}
          <div>
            <label className="block text-xs font-medium text-yellow-400 mb-1">
              Modalidade
            </label>
            <select
              value={modalidadeFilter}
              onChange={(e) => setModalidadeFilter(e.target.value as Modalidade | 'Todos')}
              className="w-full px-2 py-1 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-1 focus:ring-yellow-500 text-xs"
            >
              <option value="Todos">Todos</option>
              <option value="Ampla">Ampla</option>
              <option value="PPP">PPP</option>
              <option value="PCD">PCD</option>
              <option value="Subjudice">Subjudice</option>
            </select>
          </div>

          {/* Situação Filter */}
          <div>
            <label className="block text-xs font-medium text-yellow-400 mb-1">
              Situação
            </label>
            <select
              value={situacaoFilter}
              onChange={(e) => setSituacaoFilter(e.target.value as 'Todos' | 'Aprovado' | 'Reprovado')}
              className="w-full px-2 py-1 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-1 focus:ring-yellow-500 text-xs"
            >
              <option value="Todos">Todos</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Reprovado">Reprovado</option>
            </select>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between text-xs text-yellow-500">
          <Filter className="w-4 h-4" />
          <span>{fmt(filteredCandidates.length)} candidato(s) encontrado(s)</span>
          <div className="flex items-center gap-2 text-yellow-400">
            <label className="text-[11px] uppercase">por página</label>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="bg-black border border-yellow-600 rounded px-2 py-1 text-yellow-400 text-[11px] focus:outline-none focus:ring-1 focus:ring-yellow-500"
            >
              {[25, 50, 100, 200].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-sm">
        {/* Bloco Total + Modalidades em uma linha */}
        <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Total Geral */}
          <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-yellow-400/10 rounded-lg">
                <Users className="w-6 h-6 text-yellow-400" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-yellow-500/80">Total de Candidatos</p>
                <p className="text-xl font-bold text-yellow-400">
                  {renderNumber(fmt(stats.total))}
                </p>
                <div className="flex gap-3 mt-1 text-[11px]">
                  <span className="text-green-400">
                    ✓ {renderNumber(fmt(stats.aprovados), 'text-green-400')} aprovados
                  </span>
                  <span className="text-red-400">
                    ✗ {renderNumber(fmt(stats.reprovados), 'text-red-400')} reprovados
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Modalidades (Simples + Combinadas) */}
          <div className="md:col-span-1 lg:col-span-2 bg-zinc-950 border border-blue-600 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-400/10 rounded-lg">
                <Award className="w-6 h-6 text-blue-400" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-yellow-500/80">Modalidades</p>
                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 mt-2">
                  <div>
                    <p className="text-xs text-blue-400">Ampla</p>
                    <p className="text-base font-bold text-blue-400">{renderNumber(stats.modalidades.ampla, 'text-blue-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-purple-400">PPP</p>
                    <p className="text-base font-bold text-purple-400">{renderNumber(stats.modalidades.ppp, 'text-purple-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-green-400">PCD</p>
                    <p className="text-base font-bold text-green-400">{renderNumber(stats.modalidades.pcd, 'text-green-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-yellow-400">Subjudice</p>
                    <p className="text-base font-bold text-yellow-400">{renderNumber(stats.modalidades.subjudice, 'text-yellow-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-rose-300">Gestante</p>
                    <p className="text-base font-bold text-rose-300">{renderNumber(stats.modalidades.gestante, 'text-rose-300')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-orange-400">PPP+Ampla</p>
                    <p className="text-base font-bold text-orange-400">{renderNumber(fmt(stats.modalidades.amplaPPP), 'text-orange-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-orange-400">PCD+Ampla</p>
                    <p className="text-base font-bold text-orange-400">{renderNumber(fmt(stats.modalidades.amplaPCD), 'text-orange-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-orange-400">PPP+PCD</p>
                    <p className="text-base font-bold text-orange-400">{renderNumber(fmt(stats.modalidades.pcdPPP), 'text-orange-400')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-orange-400">PPP+PCD+Ampla</p>
                    <p className="text-base font-bold text-orange-400">{renderNumber(fmt(stats.modalidades.amplaPCDPPP), 'text-orange-400')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Áreas (Perito) dentro do mesmo bloco */}
          {cargoFilter === 'Perito' && (
            <div className="lg:col-span-3 bg-zinc-950 border border-yellow-600 rounded-lg p-4 overflow-x-auto">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm text-yellow-400 font-semibold">Áreas (Perito)</h3>
              </div>
              <div className="flex gap-2 w-max">
                {Object.entries(stats.peritoAreas).map(([area, count]) => (
                  <div key={area} className="p-3 bg-yellow-400/5 border border-yellow-600/30 rounded flex flex-col items-center min-w-[90px]">
                    <p className="text-xs text-yellow-500">Área {area}</p>
                    {renderNumber(fmt(count), 'text-yellow-300 text-base font-bold')}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Listas de Classificação */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-yellow-400 mb-3">Total por Lista de Classificação</h3>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex items-center justify-between p-3 bg-blue-400/5 border border-blue-600/30 rounded">
            <span className="text-xs text-yellow-400">Lista Ampla</span>
            <span className="text-lg font-bold text-blue-400">
              {renderNumber(fmt(stats.listas.ampla), 'text-blue-400')}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 bg-purple-400/5 border border-purple-600/30 rounded">
            <span className="text-xs text-yellow-400">Lista PPP</span>
            <span className="text-lg font-bold text-purple-400">
              {renderNumber(fmt(stats.listas.ppp), 'text-purple-400')}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 bg-green-400/5 border border-green-600/30 rounded">
            <span className="text-xs text-yellow-400">Lista PCD</span>
            <span className="text-lg font-bold text-green-400">
              {renderNumber(fmt(stats.listas.pcd), 'text-green-400')}
            </span>
          </div>
        </div>
        <p className="text-[11px] text-yellow-500/60 mt-2">
          * Candidatos podem aparecer em múltiplas listas de classificação
        </p>
      </div>

     

          {/* Table */}
          <div className="bg-zinc-950 border border-yellow-600 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-yellow-400 text-black text-[11px]">
              <tr>
                {[
                  ['Inscrição', 'inscricao', 'left'],
                  ['Nome', 'nome', 'left'],
                  ['Área', 'area', 'center'],
                  ['Modalidade', 'modalidade', 'left'],
                  showGeralCol ? ['Class. Geral', 'geral', 'center'] : null,
                  showAmplaCol ? ['Class. Ampla', 'ampla', 'center'] : null,
                  showPPPCol ? ['Class. PPP', 'ppp', 'center'] : null,
                  showPCDCol ? ['Class. PCD', 'pcd', 'center'] : null,
                  ['Nota Total', 'notaTotal', 'center'],
                  ['Objetiva', 'notaObj', 'center'],
                  !isDelegadoView ? ['Nota CB', 'notaCB', 'center'] : null,
                  !isDelegadoView ? ['Nota Esp.', 'notaEsp', 'center'] : null,
                  isDelegadoView ? ['Prova Oral', 'provaOral', 'center'] : ['Disc. Prov.', 'notaDiscProv', 'center'],
                  ['Disc. Final', 'notaDiscFinal', 'center'],
                  ['TAF', 'taf', 'center'],
                  ['Exame Médico', 'exame', 'center'],
                  ['Biopsico', 'biopsico', 'center'],
                  ['Hetero', 'hetero', 'center'],
                  ['Subjudice', 'subjudice', 'center'],
                  ['Gestante', 'gestante', 'center'],
                  ['Psicotécnico', 'psicotec', 'center'],
                  isAgenteView ? ['CB', 'cb', 'center'] : null,
                  ['Situação', 'situacao', 'left'],
                ].filter(Boolean).map(([label, field, align]) => {
                  const isSortable = field !== '';
                  const active = sortField === field;
                  const dirIcon = active ? (sortDir === 'asc' ? '▲' : '▼') : '';
                  const alignClass = align === 'center' ? 'text-center' : 'text-left';
                  return (
                    <th
                      key={label}
                      className={`px-3 py-2 font-semibold ${alignClass} ${isSortable ? 'cursor-pointer select-none' : ''}`}
                      onClick={() => {
                        if (!isSortable) return;
                        if (active) {
                          setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortField(field as any);
                          setSortDir('asc');
                        }
                        onPageChange(1);
                      }}
                    >
                      <span className="inline-flex items-center gap-1">
                        {label} {dirIcon}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-yellow-600/30">
              {paginatedCandidates.map((candidate) => {
                const isAprovado = getDerivedStatus(candidate) === 'Aprovado';
                const isSubjudice = intFlagToBool((candidate as any).subjudice) === true;
                const displayClassGeral =
                  isAprovado && !isSubjudice && currentCargo === 'perito'
                    ? peritoRankMap.get(candidate.id) ?? null
                    : isAprovado && !isSubjudice
                    ? candidate.classificacaoGeral
                    : null;
                return (
                <tr 
                  key={candidate.id}
                  className="hover:bg-yellow-400/5 transition-colors"
                >
                  <td className="px-3 py-2 text-yellow-400 font-medium">{candidate.inscricao}</td>
                  <td className="px-3 py-2 text-yellow-400">{candidate.nome}</td>
                  <td className="px-3 py-2 text-center">
                    <span className="inline-flex px-2 py-0.5 rounded bg-yellow-400/10 text-yellow-400 text-[11px] font-medium">
                      {candidate.area}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {(() => {
                      const raw = (candidate as any).modalidadeOriginal ?? candidate.modalidade ?? 'Ampla';
                      const upper = raw.toString().toUpperCase();
                      const hasCombo = upper.includes('+') || upper.includes(' / ');
                      const badgeClass =
                        upper.includes('PCD')
                          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                          : upper.includes('PPP')
                          ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                          : upper.includes('AMPLA')
                          ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                          : 'bg-orange-500/20 text-orange-400 border border-orange-500/30';
                      const comboClass = hasCombo ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30' : badgeClass;
                      return (
                        <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${comboClass}`}>
                          {raw}
                        </span>
                      );
                    })()}
                  </td>
                  {showGeralCol && (
                    <td className="px-3 py-2 text-center text-yellow-400 font-semibold text-sm">
                      {displayClassGeral ? `${displayClassGeral}º` : '-'}
                    </td>
                  )}
                  {showAmplaCol && (
                    <td className="px-3 py-2 text-center text-yellow-400 text-sm">
                      {isAprovado && !isSubjudice && candidate.classificacaoAmpla ? `${candidate.classificacaoAmpla}º` : '-'}
                    </td>
                  )}
                  {showPPPCol && (
                    <td className="px-3 py-2 text-center text-yellow-400 text-sm">
                      {isAprovado && !isSubjudice && candidate.classificacaoPPP ? `${candidate.classificacaoPPP}º` : '-'}
                    </td>
                  )}
                  {showPCDCol && (
                    <td className="px-3 py-2 text-center text-yellow-400 text-sm">
                      {isAprovado && !isSubjudice && candidate.classificacaoPCD ? `${candidate.classificacaoPCD}º` : '-'}
                    </td>
                  )}
                  <td className="px-3 py-2 text-center">
                    <span className="text-yellow-400 font-semibold text-sm">
                      {Number.isFinite(candidate.notaTotal) ? candidate.notaTotal.toFixed(2) : '0.00'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className="text-yellow-300 font-semibold text-sm">
                      {(() => {
                        const val = (candidate as any).notaObjetiva ?? (candidate as any).nota_objetiva;
                        return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                      })()}
                    </span>
                  </td>
                  {!isDelegadoView && (
                    <td className="px-3 py-2 text-center">
                      <span className="text-yellow-300 font-semibold text-sm">
                        {(() => {
                          const val = (candidate as any).notaCB;
                          return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                        })()}
                      </span>
                    </td>
                  )}
                  {!isDelegadoView && (
                    <td className="px-3 py-2 text-center">
                      <span className="text-yellow-300 font-semibold text-sm">
                        {(() => {
                          const val = (candidate as any).notaEsp;
                          return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                        })()}
                      </span>
                    </td>
                  )}
                  <td className="px-3 py-2 text-center">
                    <span className="text-yellow-300 font-semibold text-sm">
                      {(() => {
                        if (isDelegadoView) {
                          const val = (candidate as any).provaOral ?? (candidate as any).prova_oral;
                          return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                        }
                        const val =
                          (candidate as any).notaDiscursivaProvisoria ??
                          (candidate as any).nota_discursiva_provisoria ??
                          (candidate as any).notaDiscursiva ??
                          (candidate as any).nota_discursiva;
                        return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                      })()}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className="text-yellow-300 font-semibold text-sm">
                      {(() => {
                        const val =
                          (candidate as any).notaDiscursivaFinal ??
                          (candidate as any).nota_discursiva_final ??
                          (candidate as any).notaDiscursiva ??
                          (candidate as any).nota_discursiva;
                        return val !== undefined && val !== null ? Number(val).toFixed(2) : '-';
                      })()}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      <StatusIcon status={phaseToBool(candidate.fases?.taf?.status ?? (candidate as any).taf)} />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      <StatusIcon status={phaseToBool(candidate.fases?.examesMedicos?.status ?? (candidate as any).exame_medico)} />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      {(() => {
                        const { hasPCD } = parseModalidade((candidate as any).modalidadeOriginal ?? candidate.modalidade as string);
                        return hasPCD
                          ? <StatusIcon status={intFlagToBool((candidate as any).biopisico)} />
                          : <span className="text-yellow-700">-</span>;
                      })()}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      {(() => {
                        const { hasPPP } = parseModalidade((candidate as any).modalidadeOriginal ?? candidate.modalidade as string);
                        return hasPPP
                          ? <StatusIcon status={intFlagToBool((candidate as any).hetero)} />
                          : <span className="text-yellow-700">-</span>;
                      })()}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      {(() => {
                        const flag = intFlagToBool((candidate as any).subjudice);
                        if (flag) {
                          return (
                            <span className="px-2 py-0.5 rounded bg-green-500/20 text-green-400 border border-green-500/30 text-[11px] font-medium">
                              SIM
                            </span>
                          );
                        }
                        return <span className="text-yellow-700">-</span>;
                      })()}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      {(() => {
                        const flag = intFlagToBool((candidate as any).gestante);
                        if (flag) {
                          return (
                            <span className="px-2 py-0.5 rounded bg-green-500/20 text-green-400 border border-green-500/30 text-[11px] font-medium">
                              SIM
                            </span>
                          );
                        }
                        return <span className="text-yellow-700">-</span>;
                      })()}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-center">
                      <StatusIcon status={phaseToBool(candidate.fases?.psicotecnico?.status ?? (candidate as any).psicotecnico)} />
                    </div>
                  </td>
                  {isAgenteView && (
                    <td className="px-3 py-2">
                      <div className="flex justify-center">
                        <StatusIcon status={intFlagToBool((candidate as any).cb)} />
                      </div>
                    </td>
                  )}
                  <td className="px-3 py-2">
                    {(() => {
                      const statusLabel = getDerivedStatus(candidate);
                      const isAprov = statusLabel === 'Aprovado';
                      return (
                        <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${
                          isAprov
                            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}>
                          {statusLabel}
                        </span>
                      );
                    })()}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginação (base da tabela) */}
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-yellow-400 bg-zinc-950 border border-yellow-600 rounded-lg px-3 py-2">
        <div>
          Página {currentPage} de {totalPages}
          <span className="text-yellow-600 ml-2">
            (mostrando {fmt(paginatedCandidates.length)} de {fmt(effectiveTotal)})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-2 py-1 border border-yellow-700 rounded disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-2 py-1 border border-yellow-700 rounded disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}
