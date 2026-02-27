import { useState, useMemo, useEffect } from 'react';
import { Candidate, Cargo, vagasPorCargo } from '../App';
import { Users, Settings, ListOrdered, AlertCircle, Plus, Minus, GraduationCap, Lock } from 'lucide-react';
import { ClassificationLists } from './ClassificationLists';

interface Props {
  candidates: Candidate[];
  turmas: any[];
  turmasLoading?: boolean;
  turmasError?: string | null;
  turmaApfOrdenada?: any[];
  turmaApfResumo?: { configuradas: number; preenchidas: number; contagens?: any } | null;
}

interface TurmaConfig {
  id: number;
  nome: string;
  vagasPorCargo: Record<Cargo, number>;
}

interface TurmaFormada {
  config: TurmaConfig;
  candidatos: Candidate[];
  porCargo: Record<Cargo, Candidate[]>;
}

const CARGOS_DISPONIVEIS: Cargo[] = [
  'Delegado de Polícia Federal',
  'Perito Criminal Federal – Área 1: Contábil-Financeira',
  'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica',
  'Perito Criminal Federal – Área 3: Informática Forense',
  'Perito Criminal Federal – Área 5: Geologia Forense',
  'Perito Criminal Federal – Área 7: Engenharia Civil',
  'Perito Criminal Federal – Área 11: Engenharia Cartográfica',
  'Perito Criminal Federal – Área 12: Medicina Legal',
  'Perito Criminal Federal – Área 16: Física Forense',
  'Perito Criminal Federal – Área 17: Engenharia de Minas',
  'Perito Criminal Federal – Área 19: Genética Forense',
  'Perito Criminal Federal – Área 20: Engenharia Ambiental',
  'Perito Criminal Federal – Área 21: Antropologia Forense',
  'Perito Criminal Federal – Área 22: Meio Ambiente',
  'Escrivão de Polícia Federal',
  'Agente de Polícia Federal',
  'Papiloscopista Policial Federal'
];

const CARGO_LABEL: Record<Cargo, string> = {
  'Delegado de Polícia Federal': 'DPF',
  'Perito Criminal Federal – Área 1: Contábil-Financeira': 'PCF-1',
  'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica': 'PCF-2',
  'Perito Criminal Federal – Área 3: Informática Forense': 'PCF-3',
  'Perito Criminal Federal – Área 5: Geologia Forense': 'PCF-5',
  'Perito Criminal Federal – Área 7: Engenharia Civil': 'PCF-7',
  'Perito Criminal Federal – Área 11: Engenharia Cartográfica': 'PCF-11',
  'Perito Criminal Federal – Área 12: Medicina Legal': 'PCF-12',
  'Perito Criminal Federal – Área 16: Física Forense': 'PCF-16',
  'Perito Criminal Federal – Área 17: Engenharia de Minas': 'PCF-17',
  'Perito Criminal Federal – Área 19: Genética Forense': 'PCF-19',
  'Perito Criminal Federal – Área 20: Engenharia Ambiental': 'PCF-20',
  'Perito Criminal Federal – Área 21: Antropologia Forense': 'PCF-21',
  'Perito Criminal Federal – Área 22: Meio Ambiente': 'PCF-22',
  'Escrivão de Polícia Federal': 'EPF',
  'Agente de Polícia Federal': 'APF',
  'Papiloscopista Policial Federal': 'PPF'
};

const getCargoLabel = (cargo: string, area?: any) => {
  const direct = (CARGO_LABEL as Record<string, string>)[cargo];
  if (direct) return direct;

  const areaSource = `${area ?? ''} ${cargo ?? ''}`;
  const areaMatch = areaSource.match(/(?:ÁREA|AREA)\s*([0-9]+)/i) || areaSource.match(/\b([0-9]{1,2})\b/);
  if (/perito/i.test(cargo || '') && areaMatch) {
    return `PCF-${areaMatch[1]}`;
  }

  return cargo;
};

// Referência dos totais de classificação do APF (produção), usada para o totalizador do simulador.
// O backend local nem sempre retorna a base completa (alguns ambientes já vêm com T1 abatida).
const APF_CLASSIFICACAO_BASE = {
  total: 1700,
  ampla: 1274,
  // Ajustado para bater com o saldo informado após abater a T1 (192 -> saldo 186).
  ppp: 378,
  // Ajustado para bater com o saldo informado após abater a T1 (33 -> saldo 15).
  pcd: 48,
};

// T1 (APF) é histórica/fixa. Para o totalizador do topo, usamos os números auditados
// da classificação (sem subjudice) para evitar variação do endpoint local.
const APF_T1_BASE = {
  total: 630,
  ampla: 405,
  ppp: 192,
  pcd: 33,
};
const APF_T1_NOTA_CORTE_AMPLA = 106;

const isPPPSlotPos = (pos: number) => pos >= 3 && (pos - 3) % 5 === 0;
// PCD: 5a chamada e, depois, a cada 20 (25a, 45a, 65a...)
const isPCDSlotPos = (pos: number) => pos === 5 || (pos > 5 && (pos - 5) % 20 === 0);
const desiredPPPAt = (n: number) => (n >= 3 ? Math.floor((n - 3) / 5) + 1 : 0);
const desiredPCDAt = (n: number) => (n < 5 ? 0 : n < 25 ? 1 : Math.floor((n - 5) / 20) + 1);
const apfT1RowKey = (item: any) => `${String(item?.inscricao ?? '')}|${String(item?.posicao ?? '')}`;

const parseModalidadeFlags = (value: any) => {
  const mod = (value || '').toString().toUpperCase();
  return {
    hasAmpla: /(AMPLA|(^|[^A-Z])AC([^A-Z]|$))/.test(mod),
    hasPPP: /(PPP|NEGRO|PRET|PARD)/.test(mod),
    hasPCD: /(PCD|DEFIC)/.test(mod),
  };
};

const classifyT1Bucket = (item: any, fallbackCand?: any): 'AMPLA' | 'PPP' | 'PCD' => {
  const slotMod = (item?.modalidade || '').toString().toUpperCase();
  const contaEm = (item?.conta_em || item?.contaEm || '').toString().toUpperCase();
  const flags = fallbackCand?.__modCat || fallbackCand?.__modalidadeParsed || null;
  const mod = (
    fallbackCand?.modalidadeOriginal ??
    fallbackCand?.modalidade ??
    item?.modalidade_classificacao ??
    item?.modalidade ??
    ''
  ).toString().toUpperCase();
  const parsed = parseModalidadeFlags(mod);
  const hasAmpla = flags ? !!flags.hasAmpla : parsed.hasAmpla;
  const hasPPP = flags ? !!flags.hasPPP : parsed.hasPPP;
  const hasPCD = flags ? !!flags.hasPCD : parsed.hasPCD;

  // T1 fixa de APF: concomitante com classificação ampla dentro do corte nominal
  // (405 vagas de ampla na T1 histórica) não deve consumir slot PPP/PCD.
  const rankAmplaT1 = toValidRank(
    fallbackCand?.classificacaoAmpla ?? item?.classificacao_ampla ?? item?.classificacaoAmpla
  );
  if (hasAmpla && (hasPPP || hasPCD) && rankAmplaT1 !== null && rankAmplaT1 <= APF_T1_BASE.ampla) {
    return 'AMPLA';
  }

  if (contaEm === 'PPP') return 'PPP';
  if (contaEm === 'PCD') return 'PCD';
  if (contaEm === 'AMPLA' || contaEm === 'AC') return 'AMPLA';
  // Para a T1 ordenada, o campo `modalidade` da lista pode representar a lista/slot da chamada.
  if (!fallbackCand && /^(AMPLA|PPP|PCD)$/.test(slotMod)) {
    if (slotMod === 'PPP') return 'PPP';
    if (slotMod === 'PCD') return 'PCD';
    return 'AMPLA';
  }

  const posNum = Number(item?.posicao);
  if (Number.isFinite(posNum)) {
    // Quando a API local traz `modalidade` como a classificação original (ex.: PPP+AMPLA),
    // o slot histórico da T1 precisa ser inferido pela posição de chamada.
    if (isPCDSlotPos(posNum) && hasPCD) return 'PCD';
    if (isPPPSlotPos(posNum) && hasPPP) return 'PPP';
  }

  if (hasAmpla) return 'AMPLA';
  if (hasPPP && hasPCD) {
    return 'PPP';
  }
  if (hasPPP) return 'PPP';
  if (hasPCD) return 'PCD';
  return 'AMPLA';
};

const classifyCandidateBucket = (cand: any): 'AMPLA' | 'PPP' | 'PCD' => {
  const flags = cand?.__modCat || cand?.__modalidadeParsed || null;
  const mod = (cand?.modalidadeOriginal ?? cand?.modalidade ?? '').toString().toUpperCase();
  const parsed = parseModalidadeFlags(mod);
  const hasAmpla = flags ? !!flags.hasAmpla : parsed.hasAmpla;
  const hasPPP = flags ? !!flags.hasPPP : parsed.hasPPP;
  const hasPCD = flags ? !!flags.hasPCD : parsed.hasPCD;

  if (hasAmpla) return 'AMPLA';
  if (hasPPP && hasPCD) {
    const slot = (cand as any).__slot || null;
    if (slot === 'PCD' || slot === 'PPP') return slot;

    const toRank = (v: any) => {
      if (v === null || v === undefined || String(v).trim() === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const pppRank = toRank(cand?.classificacaoPPP);
    const pcdRank = toRank(cand?.classificacaoPCD);
    if (pppRank !== null && pcdRank !== null) return pppRank <= pcdRank ? 'PPP' : 'PCD';
    if (pcdRank !== null) return 'PCD';
    if (pppRank !== null) return 'PPP';
    return 'PCD';
  }
  if (hasPPP) return 'PPP';
  if (hasPCD) return 'PCD';
  return 'AMPLA';
};

const toValidRank = (v: any): number | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (n >= Number.MAX_SAFE_INTEGER) return null;
  return n;
};

const toNotaFinal = (cand: any): number | null => {
  const raw = cand?.nota_total ?? cand?.notaTotal;
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const countComboCompensacaoByNextAmplaCut = (listaAnterior: any[], listaAtualBase: any[]) => {
  const atualBase = (listaAtualBase || []).filter((c: any) => Number(c?.subjudice ?? 0) !== 1);
  const amplaBase = atualBase.filter((c: any) => getSlotLabel(c) === 'AMPLA');
  if (amplaBase.length === 0) return { extraPPP: 0, extraPCD: 0 };

  const anterioresComExtras = (listaAnterior || []).filter((c: any) => {
    if (Number(c?.subjudice ?? 0) === 1) return false;
    return true;
  });
  const anteriores = anterioresComExtras.filter((c: any) => {
    // Evita efeito cascata: vaga extra de compensação em uma turma
    // não gera nova compensação na turma seguinte.
    if ((c as any).__extraCompensacao) return false;
    return true;
  });
  const flagsCompensacao = (c: any) =>
    (c as any)?.__modCat ??
    parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');

  // Regra da compensação sequencial:
  // a turma atual paga a turma anterior.
  // Conta dual usado em cota na turma anterior (PPP+AMPLA em PPP / PCD+AMPLA em PCD)
  // quando sua nota é MAIOR que a nota do último AMPLA da turma atual.
  const corteNotaAmplaAtual = (() => {
    let menor: number | null = null;
    for (const c of amplaBase) {
      const nota = toNotaFinal(c);
      if (nota === null) continue;
      if (menor === null || nota < menor) menor = nota;
    }
    return menor;
  })();

  const tinhaNotaParaAmplaNaAtual = (c: any) => {
    if (corteNotaAmplaAtual === null) return false;
    const nota = toNotaFinal(c);
    if (nota === null) return false;
    return nota > corteNotaAmplaAtual;
  };

  const elegiveisPPP = anteriores.filter((c: any) => {
    const flags = flagsCompensacao(c);
    if (!(flags.hasAmpla && flags.hasPPP && getSlotLabel(c) === 'PPP')) return false;
    return tinhaNotaParaAmplaNaAtual(c);
  });

  const elegiveisPCD = anteriores.filter((c: any) => {
    const flags = flagsCompensacao(c);
    if (!(flags.hasAmpla && flags.hasPCD && getSlotLabel(c) === 'PCD')) return false;
    return tinhaNotaParaAmplaNaAtual(c);
  });

  // A reversão é gerada pelos concomitantes que ocuparam slot de cota
  // na turma anterior (PPP/PCD + AMPLA). A turma seguinte "paga" essa
  // quantidade nas respectivas cotas.
  let extraPPP = elegiveisPPP.length;
  let extraPCD = elegiveisPCD.length;

  // A compensação total não pode superar as vagas de ampla disponíveis na base da turma atual.
  const excesso = extraPPP + extraPCD - amplaBase.length;
  if (excesso > 0) {
    // Corta primeiro PPP e depois PCD apenas se necessário (mantém comportamento anterior).
    const cortarPPP = Math.min(excesso, extraPPP);
    extraPPP -= cortarPPP;
    const restante = excesso - cortarPPP;
    if (restante > 0) extraPCD = Math.max(0, extraPCD - restante);
  }

  return { extraPPP, extraPCD };
};

const getSlotLabel = (cand: any): 'AMPLA' | 'PPP' | 'PCD' => {
  const slot = (cand as any)?.__slot || 'AMPLA';
  return slot === 'PCD' ? 'PCD' : slot === 'PPP' ? 'PPP' : 'AMPLA';
};

const getModalidadeOriginalLabel = (cand: any): string => {
  const raw = ((cand as any)?.modalidadeOriginal ?? (cand as any)?.modalidade ?? '').toString().trim();
  return raw || 'Ampla';
};

class AlternatingCaller {
  private ampla: Candidate[] = [];
  private ppp: Candidate[] = [];
  private pcd: Candidate[] = [];
  private total: number;

  constructor(lista: Candidate[]) {
    const flagsOrDefault = (c: any) => c.__modCat ?? { hasAmpla: false, hasPPP: false, hasPCD: false };
    this.total = lista.length;

    lista.forEach((c) => {
      const flags = flagsOrDefault(c);
      const hasP = !!flags.hasPPP;
      const hasD = !!flags.hasPCD;
      if (flags.hasAmpla || (!hasP && !hasD)) this.ampla.push(c);
      if (hasP) this.ppp.push(c);
      if (hasD) this.pcd.push(c);
    });

    const sortBy = (arr: Candidate[], campos: string[]) => {
      arr.sort((a: any, b: any) => {
        for (const campo of campos) {
          const va = Number(a[campo]);
          const vb = Number(b[campo]);
          if (!Number.isNaN(va) && !Number.isNaN(vb) && va !== vb) return va - vb;
        }
        return 0;
      });
    };

    sortBy(this.ampla, ['classificacaoAmpla', 'classificacaoGeral']);
    sortBy(this.ppp, ['classificacaoPPP', 'classificacaoGeral']);
    sortBy(this.pcd, ['classificacaoPCD', 'classificacaoGeral']);
    // flex removido
  }

  order(limitSlots?: number): Candidate[] {
    const ordered: Candidate[] = [];
    const used = new Set<number>();
    const isSlotPPP = (pos: number) => pos >= 3 && (pos - 3) % 5 === 0;
    const isSlotPCD = (pos: number) => pos === 5 || (pos > 5 && (pos - 5) % 20 === 0);
    const totalTargets =
      limitSlots !== undefined ? Math.min(this.total, Math.max(0, limitSlots)) : this.total;

    // Regra de aproveitamento: concomitante (ex.: PPP+AMPLA / PCD+AMPLA) que já
    // estaria dentro do corte da ampla da própria turma não pode consumir slot de cota.
    const vagasNominaisAmpla = Array.from({ length: totalTargets }, (_, i) => i + 1).filter(
      (pos) => !isSlotPPP(pos) && !isSlotPCD(pos)
    ).length;
    const corteNominalAmpla = (() => {
      if (vagasNominaisAmpla <= 0) return null;
      let count = 0;
      for (const c of this.ampla) {
        const r = toValidRank((c as any).classificacaoAmpla);
        if (r === null) continue;
        count += 1;
        if (count === vagasNominaisAmpla) return r;
      }
      return null;
    })();
    const entraNaAmplaNominal = (c: any) => {
      const flags = (c as any)?.__modCat ?? { hasAmpla: false, hasPPP: false, hasPCD: false };
      if (!flags.hasAmpla || (!flags.hasPPP && !flags.hasPCD)) return false;
      const r = toValidRank((c as any).classificacaoAmpla);
      if (r === null || corteNominalAmpla === null) return false;
      return r <= corteNominalAmpla;
    };

    const amplaQueue = [...this.ampla];
    const pppQueue = this.ppp.filter((c: any) => !entraNaAmplaNominal(c));
    const pcdQueue = this.pcd.filter((c: any) => !entraNaAmplaNominal(c));

    const pick = (arr: Candidate[]) => {
      while (arr.length && used.has(arr[0].id)) arr.shift();
      if (!arr.length) return null;
      const it = arr.shift()!;
      used.add(it.id);
      return it;
    };
    const pickAmpla = () => pick(amplaQueue);
    const pickPPPOnly = () => pick(pppQueue);
    const pickPCDOnly = () => pick(pcdQueue);
    const remainingFrom = (arr: Candidate[]) => arr.filter((c) => !used.has(c.id)).length;

    const targetPPP = desiredPPPAt(totalTargets);
    const targetPCD = desiredPCDAt(totalTargets);
    let calledPPP = 0;
    let calledPCD = 0;

    const pickFallbackForAmplaSlot = () => {
      // Tenta consumir primeiro o excedente de cota (o que não compromete
      // o cumprimento dos slots PPP/PCD restantes da turma).
      const remPPP = remainingFrom(pppQueue);
      const remPCD = remainingFrom(pcdQueue);
      const needPPP = Math.max(0, targetPPP - calledPPP);
      const needPCD = Math.max(0, targetPCD - calledPCD);
      const surplusPPP = remPPP - needPPP;
      const surplusPCD = remPCD - needPCD;

      if (surplusPPP > 0) return pickPPPOnly();
      if (surplusPCD > 0) return pickPCDOnly();

      // Último recurso para completar turma.
      return pickPPPOnly() || pickPCDOnly();
    };
    let consecutiveMisses = 0;
    // Não deve varrer posições além do tamanho nominal da turma.
    // Isso evita criar slots de cota "extras" (ex.: 28ª, 33ª...) em turmas de 24 vagas.
    const maxPositionsScanned = totalTargets;

    for (let pos = 1; ordered.length < totalTargets && pos <= maxPositionsScanned; pos++) {
      let cand: Candidate | null = null;
      let slot: 'AMPLA' | 'PPP' | 'PCD' = 'AMPLA';

      if (isSlotPPP(pos)) {
        // Slot PPP: tenta PPP; se não houver, reverte para ampla (somente fila ampla/concomitantes).
        cand = pickPPPOnly();
        if (cand) {
          slot = 'PPP';
          calledPPP += 1;
        }
        if (!cand) {
          cand = pickAmpla();
          if (cand) {
            slot = 'AMPLA';
          } else {
            cand = pickFallbackForAmplaSlot();
            if (cand) slot = 'AMPLA';
          }
        }
      } else if (isSlotPCD(pos)) {
        // Slot PCD: tenta PCD; se não houver, reverte para ampla (somente fila ampla/concomitantes).
        cand = pickPCDOnly();
        if (cand) {
          slot = 'PCD';
          calledPCD += 1;
        }
        if (!cand) {
          cand = pickAmpla();
          if (cand) {
            slot = 'AMPLA';
          } else {
            cand = pickFallbackForAmplaSlot();
            if (cand) slot = 'AMPLA';
          }
        }
      } else {
        // Slot de ampla: prioriza fila ampla/concomitantes.
        // Se a ampla acabar, usa excedente de PPP/PCD sem alterar o slot.
        cand = pickAmpla();
        if (cand) {
          slot = 'AMPLA';
        } else {
          cand = pickFallbackForAmplaSlot();
          if (cand) slot = 'AMPLA';
        }
      }

      if (!cand) {
        consecutiveMisses += 1;
        // Permite pular slots não preenchíveis (ex.: só restam PCDs e o próximo slot PCD ainda está adiante)
        // sem entrar em loop infinito.
        if (consecutiveMisses > 50) break;
        continue;
      }
      consecutiveMisses = 0;
      ordered.push({
        ...(cand as any),
        __slot: slot,
      } as Candidate);
    }
    return ordered;
  }
}

const orderByAlternancia = (lista: Candidate[], limitSlots?: number): Candidate[] =>
  new AlternatingCaller(lista).order(limitSlots);

export function ClassSimulator({
  candidates,
  turmas,
  turmasLoading = false,
  turmasError = null,
  turmaApfOrdenada = [],
  turmaApfResumo = null,
}: Props) {
  const [numTurmas, setNumTurmas] = useState(2);
  const [showLists, setShowLists] = useState(false);
  const [t1Page, setT1Page] = useState(1);
  const [t1PageSize, setT1PageSize] = useState(10);
  const [t1Search, setT1Search] = useState('');
  const [turmaPages, setTurmaPages] = useState<Record<number, number>>({});
  const [turmaPageSizes, setTurmaPageSizes] = useState<Record<number, number>>({});
  const [turmaSearch, setTurmaSearch] = useState<Record<number, string>>({});
  const [turmaSort, setTurmaSort] = useState<Record<number, { field: 'pos' | 'inscricao' | 'nome' | 'nota' | 'cargo' | 'modalidade'; dir: 'asc' | 'desc' }>>({});
  const [turmasConfig, setTurmasConfig] = useState<TurmaConfig[]>([
    {
      id: 1,
      nome: 'T1',
      vagasPorCargo: {
        ...Object.fromEntries(CARGOS_DISPONIVEIS.map(c => [c, 0])) as Record<Cargo, number>,
      }
    },
    {
      id: 2,
      nome: 'T2',
      vagasPorCargo: Object.fromEntries(CARGOS_DISPONIVEIS.map(c => [c, 0])) as Record<Cargo, number>
    }
  ]);

  // Candidatos aprovados por cargo
  const { byCargo: candidatesByCargo, subjudiceByCargo } = useMemo(() => {
    const result: Record<Cargo, Candidate[]> = {} as Record<Cargo, Candidate[]>;
    const subjudiceByCargo: Record<Cargo, number> = {} as Record<Cargo, number>;

    const parseFlags = (c: any) => {
      const flags = { hasAmpla: false, hasPPP: false, hasPCD: false };
      // Prioridade: campos de classificação específicos
      const hasNum = (v: any) =>
        v !== null &&
        v !== undefined &&
        String(v).trim() !== '' &&
        Number.isFinite(Number(v)) &&
        Number(v) > 0 &&
        Number(v) < Number.MAX_SAFE_INTEGER;

      if (hasNum(c.classificacaoPPP)) flags.hasPPP = true;
      if (hasNum(c.classificacaoPCD)) flags.hasPCD = true;
      if (hasNum(c.classificacaoAmpla)) flags.hasAmpla = true;

      // Fallback pela modalidade (quando os campos não vierem completos)
      const modStr = ((c.modalidadeOriginal ?? c.modalidade) || '').toString().toUpperCase();
      if (/(PCD|DEFIC)/.test(modStr)) flags.hasPCD = true;
      if (/(PPP|NEGRO|PRET|PARD)/.test(modStr)) flags.hasPPP = true;
      if (/(AMPLA|(^|[^A-Z])AC([^A-Z]|$))/.test(modStr)) flags.hasAmpla = true;

      // Se ainda nada marcado, cai em Ampla por padrão
      if (!flags.hasAmpla && !flags.hasPPP && !flags.hasPCD) flags.hasAmpla = true;

      return flags;
    };

    // Helper para mapear perito pelo campo área (aceita "Área 3", "3", "area3")
    const peritoLabelFromArea = (area: any): Cargo | null => {
      const norm = (area || '')
        .toString()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .trim();
      const match = norm.match(/([0-9]+)/);
      if (!match) return null;
      const n = match[1];
      const map: Record<string, Cargo> = {
        '1': 'Perito Criminal Federal – Área 1: Contábil-Financeira',
        '2': 'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica',
        '3': 'Perito Criminal Federal – Área 3: Informática Forense',
        '5': 'Perito Criminal Federal – Área 5: Geologia Forense',
        '7': 'Perito Criminal Federal – Área 7: Engenharia Civil',
        '11': 'Perito Criminal Federal – Área 11: Engenharia Cartográfica',
        '12': 'Perito Criminal Federal – Área 12: Medicina Legal',
        '16': 'Perito Criminal Federal – Área 16: Física Forense',
        '17': 'Perito Criminal Federal – Área 17: Engenharia de Minas',
        '19': 'Perito Criminal Federal – Área 19: Genética Forense',
        '20': 'Perito Criminal Federal – Área 20: Engenharia Ambiental',
        '21': 'Perito Criminal Federal – Área 21: Antropologia Forense',
        '22': 'Perito Criminal Federal – Área 22: Meio Ambiente',
      };
      return map[n] as Cargo ?? null;
    };

    // Inicializa arrays e contadores
    CARGOS_DISPONIVEIS.forEach(cargo => {
      result[cargo] = [];
      subjudiceByCargo[cargo] = 0;
    });

    const isSub = (c: any) => {
      const v = c.subjudice;
      return v === 1 || v === true || String(v).toLowerCase() === '1';
    };

    const isAprov = (c: any) => {
      const sit = ((c as any).situacaoFinal ?? c.situacao ?? '').toString().toLowerCase();
      const sitFinal = ((c as any).situacaoFinal ?? '').toString().toLowerCase();
      const sitBase = ((c as any).situacao ?? '').toString().toLowerCase();
      if (/reprov|elim|desclass/.test(sitFinal) || /reprov|elim|desclass/.test(sitBase)) return false;
      const hasClassGeral = c.classificacaoGeral !== null && c.classificacaoGeral !== undefined;
      const hasClassAmpla = (c as any).classificacaoAmpla !== undefined && (c as any).classificacaoAmpla !== null;
      const hasClassPPP = (c as any).classificacaoPPP !== undefined && (c as any).classificacaoPPP !== null;
      const hasClassPCD = (c as any).classificacaoPCD !== undefined && (c as any).classificacaoPCD !== null;
      const hasNota = (c as any).nota_total !== undefined && (c as any).nota_total !== null;
      const hasModalidade = !!((c as any).modalidade || (c as any).modalidadeOriginal);
      return (
        sit.includes('aprov') ||
        sit.includes('classific') ||
        hasClassGeral ||
        hasClassAmpla ||
        hasClassPPP ||
        hasClassPCD ||
        hasNota ||
        hasModalidade
      );
    };

    // lookup normalizado de cargos
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const cargoLookup = new Map<string, Cargo>();
    CARGOS_DISPONIVEIS.forEach((cstr) => cargoLookup.set(normalize(cstr), cstr));

    candidates.forEach((c) => {
      if (!isAprov(c)) return;

      let key: Cargo | null = null;

      // 1) Se tiver área (perito), prioriza mapeamento por área
      const mappedPerito = peritoLabelFromArea((c as any).area ?? (c as any).area_nome);
      if (mappedPerito) {
        key = mappedPerito;
      } else {
        const normCargo = normalize((c.cargo || '').toString());
        if (cargoLookup.has(normCargo)) {
          key = cargoLookup.get(normCargo)!;
        } else if (normCargo.includes('perito')) {
          // Caso seja perito sem área, tenta extrair número do próprio cargo
          const match = normCargo.match(/area\\s*([0-9]+)/);
          if (match) {
            const mappedFromCargo = peritoLabelFromArea(match[1]);
            if (mappedFromCargo) key = mappedFromCargo;
          }
        }
      }

      if (!key) return;

      if (isSub(c)) {
        subjudiceByCargo[key] += 1;
        return;
      }

      const flags = parseFlags(c);
      (c as any).__modCat = flags;
      (c as any).__modalidadeParsed = {
        hasAmpla: flags.hasAmpla,
        hasPPP: flags.hasPPP,
        hasPCD: flags.hasPCD,
      };
      result[key].push(c);
    });

    // Ordena por classificação geral
    Object.keys(result).forEach(k => {
      result[k as Cargo] = result[k as Cargo].sort((a, b) => (a.classificacaoGeral ?? 0) - (b.classificacaoGeral ?? 0));
    });

    return { byCargo: result, subjudiceByCargo };
  }, [candidates]);

  // Remoções da T1 (cruza por inscrição) para abater dos totais exibidos
  const apfRemocoes = useMemo(() => {
    const remov = { totalNonSub: 0, ampla: 0, ppp: 0, pcd: 0, subjudice: 0 };
    if (!turmaApfOrdenada || turmaApfOrdenada.length === 0) return remov;
    const apfByInscricao = new Map<string, any>();
    candidatesByCargo['Agente de Polícia Federal']?.forEach((c) => {
      apfByInscricao.set((c.inscricao || '').toString(), c);
    });

    turmaApfOrdenada.forEach((t: any) => {
      const insc = (t.inscricao || '').toString();
      const cand = apfByInscricao.get(insc);
      const flags = (cand as any)?.__modCat || { hasAmpla: true, hasPPP: false, hasPCD: false };
      const isSub = !!t.subjudice || !!cand?.subjudice;
      if (isSub) {
        remov.subjudice += 1;
        return;
      }
      remov.totalNonSub += 1;
      if (flags.hasAmpla) remov.ampla += 1;
      else if (flags.hasPPP && flags.hasPCD) remov.ppp += 1;
      else if (flags.hasPPP) remov.ppp += 1;
      else if (flags.hasPCD) remov.pcd += 1;
      else remov.ampla += 1;
    });
    return remov;
  }, [turmaApfOrdenada, candidatesByCargo]);

  // Conjunto de inscrições a excluir de novas turmas APF:
  // - já chamadas na T1 histórica
  // - marcadas como final de fila na tabela APF
  const apfExcluidos = useMemo(() => {
    const set = new Set<string>();
    const isTruthyFlag = (v: any) => {
      if (v === true || v === 1) return true;
      const s = String(v ?? '').trim().toLowerCase();
      return s === '1' || s === 'true' || s === 'sim' || s === 'yes';
    };

    (turmaApfOrdenada || []).forEach((t: any) => {
      if (t?.inscricao != null) set.add(t.inscricao.toString());
    });

    (turmas || []).forEach((t: any) => {
      if (!isTruthyFlag(t?.final_fila)) return;
      if (t?.inscricao != null) set.add(t.inscricao.toString());
    });

    return set;
  }, [turmaApfOrdenada, turmas]);

  const apfCandidatesByInscricao = useMemo(() => {
    const map = new Map<string, any>();
    (candidatesByCargo['Agente de Polícia Federal'] || []).forEach((c: any) => {
      map.set((c?.inscricao || '').toString(), c);
    });
    return map;
  }, [candidatesByCargo]);

  const apfT1ContaMap = useMemo(() => {
    const out = new Map<string, 'AMPLA' | 'PPP' | 'PCD'>();
    const rows = [...(turmaApfOrdenada || [])]
      .filter((item: any) => Number.isFinite(Number(item?.posicao)))
      .sort((a: any, b: any) => Number(a.posicao) - Number(b.posicao));

    let calledPPP = 0;
    let calledPCD = 0;

    rows.forEach((item: any) => {
      if (Number(item?.subjudice ?? 0) === 1) return;

      const fallbackCand = apfCandidatesByInscricao.get((item?.inscricao || '').toString()) || null;
      const flags =
        fallbackCand?.__modCat ??
        parseModalidadeFlags(
          fallbackCand?.modalidadeOriginal ??
            fallbackCand?.modalidade ??
            item?.modalidade_classificacao ??
            item?.modalidade ??
            ''
        );
      const hasAmpla = !!flags.hasAmpla;
      const hasPPP = !!flags.hasPPP;
      const hasPCD = !!flags.hasPCD;

      const rankAmpla = toValidRank(
        fallbackCand?.classificacaoAmpla ?? item?.classificacao_ampla ?? item?.classificacaoAmpla
      );
      const nota = toNotaFinal(fallbackCand ?? item);
      const temCorteAmplaT1 =
        hasAmpla &&
        (hasPPP || hasPCD) &&
        (
          (rankAmpla !== null && rankAmpla <= APF_T1_BASE.ampla) ||
          (nota !== null && nota >= APF_T1_NOTA_CORTE_AMPLA)
        );

      const pos = Number(item.posicao);
      const reqPPP = desiredPPPAt(pos);
      const reqPCD = desiredPCDAt(pos);

      let bucket: 'AMPLA' | 'PPP' | 'PCD' = 'AMPLA';
      if (calledPPP < reqPPP && hasPPP && !temCorteAmplaT1) {
        bucket = 'PPP';
        calledPPP += 1;
      } else if (calledPCD < reqPCD && hasPCD && !temCorteAmplaT1) {
        bucket = 'PCD';
        calledPCD += 1;
      }

      out.set(apfT1RowKey(item), bucket);
    });

    return out;
  }, [turmaApfOrdenada, apfCandidatesByInscricao]);

  const classifyApfT1Bucket = (item: any, fallbackCand?: any): 'AMPLA' | 'PPP' | 'PCD' =>
    apfT1ContaMap.get(apfT1RowKey(item)) ?? classifyT1Bucket(item, fallbackCand);

  const apfT1ReferenciaSimulada = useMemo(() => {
    const base = (candidatesByCargo['Agente de Polícia Federal'] || []).map((c: any) => ({ ...c }));
    return orderByAlternancia(base as any[]);
  }, [candidatesByCargo]);

  // Formar turmas sequencialmente
  const turmasFormadas = useMemo((): TurmaFormada[] => {
    const resultado: TurmaFormada[] = [];
    const candidatosUsados = new Set<number>();
    // Histórico da turma imediatamente anterior por cargo (para calcular a compensação na turma seguinte).
    let ultimaTurmaPorCargo = Object.fromEntries(
      CARGOS_DISPONIVEIS.map((c) => [c, [] as any[]])
    ) as Record<Cargo, any[]>;
    let apfPrimeiraTurmaSimuladaProcessada = false;

    turmasConfig.forEach(config => {
      const turma: TurmaFormada = {
        config,
        candidatos: [],
        porCargo: {} as Record<Cargo, Candidate[]>
      };

      // Para cada cargo, selecionar candidatos
      CARGOS_DISPONIVEIS.forEach(cargo => {
        const vagasNecessarias = config.vagasPorCargo[cargo];
        if (vagasNecessarias > 0) {
          const candidatosDisponiveis = orderByAlternancia(
            candidatesByCargo[cargo]
              .filter(c => !candidatosUsados.has(c.id))
              .filter(c => {
                if (cargo !== 'Agente de Polícia Federal') return true;
                return !apfExcluidos.has((c.inscricao || '').toString());
              }),
            vagasNecessarias
          );

          let selecionados = candidatosDisponiveis.slice(0, vagasNecessarias);
          // Snapshot da chamada-base (antes dos extras) para cálculo da compensação da turma atual.
          // A referência da PRÓXIMA turma será a chamada final (abaixo), filtrando `__extraCompensacao`
          // dentro do cálculo para evitar cascata.
          const selecionadosBaseDaTurma = selecionados.map((c: any) => ({ ...c }));

          if (config.id >= 2) {
            let listaAnteriorParaCompensar: any[] = ultimaTurmaPorCargo[cargo] || [];
            if (cargo === 'Agente de Polícia Federal' && !apfPrimeiraTurmaSimuladaProcessada) {
              // Para APF, a primeira turma simulada usa como "CFP1" os N primeiros da T1 histórica.
              const limite = Math.max(0, vagasNecessarias);
              if ((apfT1ReferenciaSimulada || []).length > 0) {
                listaAnteriorParaCompensar = (apfT1ReferenciaSimulada || [])
                  .slice(0, limite)
                  .map((c: any) => ({
                    ...c,
                    modalidadeOriginal: c?.modalidadeOriginal ?? c?.modalidade,
                    __modCat: parseModalidadeFlags(c?.modalidadeOriginal ?? c?.modalidade),
                    __slot: getSlotLabel(c),
                  }));
              } else {
              const t1PorPosicao = [...(turmaApfOrdenada || [])]
                .filter((item: any) => {
                  const pos = Number(item?.posicao);
                  return Number.isFinite(pos);
                })
                .sort((a: any, b: any) => Number(a.posicao) - Number(b.posicao));

              const t1Prefixo =
                t1PorPosicao.filter((item: any) => Number(item.posicao) <= limite).length > 0
                  ? t1PorPosicao.filter((item: any) => Number(item.posicao) <= limite)
                  : t1PorPosicao.slice(0, limite);

              listaAnteriorParaCompensar = t1Prefixo.map((item: any) => {
                const fallbackCand = apfCandidatesByInscricao.get((item?.inscricao || '').toString()) || null;
                return {
                  ...(fallbackCand || {}),
                  ...item,
                  modalidadeOriginal:
                    item?.modalidade_classificacao ??
                    fallbackCand?.modalidadeOriginal ??
                    fallbackCand?.modalidade ??
                    item?.modalidade,
                  __modCat: parseModalidadeFlags(
                    item?.modalidade_classificacao ??
                      fallbackCand?.modalidadeOriginal ??
                      fallbackCand?.modalidade ??
                      item?.modalidade
                  ),
                  __slot: classifyApfT1Bucket(item, fallbackCand),
                };
              });
              }
              apfPrimeiraTurmaSimuladaProcessada = true;
            }
            const idsJaSelecionados = new Set(selecionados.map((c) => c.id));
            const extrasBase = candidatesByCargo[cargo].filter((c: any) => {
              if (candidatosUsados.has(c.id)) return false;
              if (idsJaSelecionados.has(c.id)) return false;
              if (cargo === 'Agente de Polícia Federal' && apfExcluidos.has((c.inscricao || '').toString())) return false;
              return true;
            });

            const rankVal = (v: any) =>
              v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v))
                ? Number(v)
                : Number.MAX_SAFE_INTEGER;

            const sortByCota = (field: 'classificacaoPPP' | 'classificacaoPCD') =>
              [...extrasBase].sort((a: any, b: any) => {
                const av = rankVal(a[field]);
                const bv = rankVal(b[field]);
                if (av !== bv) return av - bv;
                const ag = rankVal(a.classificacaoGeral);
                const bg = rankVal(b.classificacaoGeral);
                if (ag !== bg) return ag - bg;
                return String(a.inscricao || '').localeCompare(String(b.inscricao || ''));
              });
            const aplicarCompensacao = (baseSelecionados: Candidate[], req: { extraPPP: number; extraPCD: number }) => {
              // Prioriza preencher PCD primeiro (fila mais restrita) para evitar
              // que um dual (PPP+PCD) seja consumido em PPP e falte no PCD.
              const pcdElegiveis = sortByCota('classificacaoPCD').filter((c: any) => {
                const flags =
                  (c as any)?.__modCat ??
                  parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');
                return !!flags.hasPCD;
              });
              const extrasPCD = pcdElegiveis.slice(0, Math.max(0, req.extraPCD)).map((c: any) => ({
                ...c,
                __slot: 'PCD',
                __extraCompensacao: true,
              }));

              const idsExtrasPCD = new Set(extrasPCD.map((c) => c.id));
              const pppElegiveis = sortByCota('classificacaoPPP').filter((c: any) => {
                // A geração da reversão é restrita aos concomitantes da turma anterior.
                // O preenchimento da vaga extra segue a fila PPP (pode ser PPP puro).
                const flags =
                  (c as any)?.__modCat ??
                  parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');
                return !!flags.hasPPP && !idsExtrasPCD.has(c.id);
              });
              const extrasPPP = pppElegiveis.slice(0, Math.max(0, req.extraPPP)).map((c: any) => ({
                ...c,
                __slot: 'PPP',
                __extraCompensacao: true,
              }));

              // Mantém o total exatamente no configurado, mas a compensação deve aumentar PPP/PCD
              // sem "consumir" slots PPP/PCD já existentes na chamada normal. Portanto removemos
              // primeiro vagas de AMPLA do fim da lista-base; só se faltar AMPLA removemos o restante.
              const totalExtrasAplicados = extrasPPP.length + extrasPCD.length;
              if (totalExtrasAplicados <= 0) {
                return {
                  lista: [...baseSelecionados],
                  aplicados: { extraPPP: 0, extraPCD: 0 },
                };
              }

              const baseMantidos = [...baseSelecionados];
              let paraRemover = totalExtrasAplicados;

              for (let i = baseMantidos.length - 1; i >= 0 && paraRemover > 0; i--) {
                const slot = getSlotLabel(baseMantidos[i] as any);
                if (slot === 'AMPLA') {
                  baseMantidos.splice(i, 1);
                  paraRemover -= 1;
                }
              }

              while (paraRemover > 0 && baseMantidos.length > 0) {
                baseMantidos.pop();
                paraRemover -= 1;
              }

              return {
                lista: [...baseMantidos, ...extrasPPP, ...extrasPCD],
                aplicados: { extraPPP: extrasPPP.length, extraPCD: extrasPCD.length },
              };
            };

            // A quantidade de compensação depende do corte AMPLA da própria turma corrente.
            // Como os extras alteram esse corte, iteramos até estabilizar.
            let compensacaoPendente = countComboCompensacaoByNextAmplaCut(
              listaAnteriorParaCompensar,
              selecionadosBaseDaTurma as any[]
            );
            let selecionadosComComp = aplicarCompensacao(selecionadosBaseDaTurma, compensacaoPendente);
            for (let i = 0; i < 8; i++) {
              const recalculada = countComboCompensacaoByNextAmplaCut(
                listaAnteriorParaCompensar,
                selecionadosComComp.lista as any[]
              );
              if (
                recalculada.extraPPP === compensacaoPendente.extraPPP &&
                recalculada.extraPCD === compensacaoPendente.extraPCD
              ) {
                break;
              }
              compensacaoPendente = recalculada;
              selecionadosComComp = aplicarCompensacao(selecionadosBaseDaTurma, compensacaoPendente);
            }
            selecionados = selecionadosComComp.lista;

          }

          selecionados.forEach(c => {
            candidatosUsados.add(c.id);
            turma.candidatos.push(c);
          });
          
          turma.porCargo[cargo] = selecionados;
          // A próxima turma deve olhar para a turma imediatamente anterior FINAL.
          // O cálculo já ignora `__extraCompensacao`, então não há cascata.
          ultimaTurmaPorCargo = {
            ...ultimaTurmaPorCargo,
            [cargo]: selecionados.map((c: any) => ({ ...c })),
          };
        } else {
          turma.porCargo[cargo] = [];
        }
      });

      resultado.push(turma);
    });

    return resultado;
  }, [turmasConfig, candidatesByCargo, apfExcluidos, turmaApfOrdenada, apfCandidatesByInscricao, apfT1ReferenciaSimulada]);

  // Calcular candidatos restantes por cargo ANTES da turma atual
  const getCandidatosRestantesAte = (turmaId: number) => {
    const usados = new Set<number>();
    let usadosApfSimulados = 0;
    
    turmasFormadas.slice(0, turmaId - 1).forEach(turma => {
      turma.candidatos.forEach(c => {
        usados.add(c.id);
        if (c.cargo === 'Agente de Polícia Federal') usadosApfSimulados += 1;
      });
    });

    const restantes: Record<Cargo, number> = {} as Record<Cargo, number>;
    CARGOS_DISPONIVEIS.forEach(cargo => {
      if (cargo === 'Agente de Polícia Federal') {
        // Mantém o card de configuração alinhado com o totalizador do topo (base da classificação - T1 fixa).
        restantes[cargo] = Math.max(0, (APF_CLASSIFICACAO_BASE.total - APF_T1_BASE.total) - usadosApfSimulados);
        return;
      }
      restantes[cargo] = candidatesByCargo[cargo]
        .filter(c => {
          if (cargo === 'Agente de Polícia Federal' && apfExcluidos.has((c.inscricao || '').toString())) {
            return false;
          }
          return !usados.has(c.id);
        })
        .length;
    });

    return restantes;
  };

  // Calcular candidatos restantes por cargo
  const candidatosRestantes = useMemo(() => {
    const usados = new Set<number>();
    let usadosApfSimulados = 0;
    
    turmasFormadas.forEach(turma => {
      turma.candidatos.forEach(c => {
        usados.add(c.id);
        if (c.cargo === 'Agente de Polícia Federal') usadosApfSimulados += 1;
      });
    });

    const restantes: Record<Cargo, number> = {} as Record<Cargo, number>;
    CARGOS_DISPONIVEIS.forEach(cargo => {
      if (cargo === 'Agente de Polícia Federal') {
        restantes[cargo] = Math.max(0, (APF_CLASSIFICACAO_BASE.total - APF_T1_BASE.total) - usadosApfSimulados);
        return;
      }
      restantes[cargo] = candidatesByCargo[cargo]
        .filter(c => {
          if (cargo === 'Agente de Polícia Federal' && apfExcluidos.has((c.inscricao || '').toString())) {
            return false;
          }
          return !usados.has(c.id);
        })
        .length;
    });

    return restantes;
  }, [turmasFormadas, candidatesByCargo, turmasConfig, apfExcluidos]);

  // Contagens da T1 (APF) vindas do endpoint ordenado ou calculadas localmente
  const turma1Contagens = useMemo(() => {
    const toNum = (v: any) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };

    const calcFromOrdenada = () => {
      const counts = { ampla: 0, ppp: 0, pcd: 0, subjudice: 0 } as any;
      (turmaApfOrdenada || []).forEach((item: any) => {
        if (item.subjudice) counts.subjudice += 1;
        // Conta exatamente pela mesma base da tabela da T1 (turmaApfOrdenada),
        // para o resumo "APF — ..." bater com o que está visível.
        const bucket = classifyApfT1Bucket(item);
        if (bucket === 'PPP') counts.ppp += 1;
        else if (bucket === 'PCD') counts.pcd += 1;
        else counts.ampla += 1;
      });
      return counts;
    };

    const apiCont = turmaApfResumo?.contagens as any;
    const hasApi =
      apiCont &&
      ['ampla', 'ppp', 'pcd', 'subjudice'].some(
        (k) => apiCont[k] !== undefined && apiCont[k] !== null && !Number.isNaN(Number(apiCont[k]))
      );
    if (hasApi) {
      const base = calcFromOrdenada();
      return {
        // Modalidades recalculadas localmente para evitar divergência de regra de combos na API.
        ampla: base.ampla,
        ppp: base.ppp,
        pcd: base.pcd,
        subjudice: apiCont.subjudice !== undefined ? toNum(apiCont.subjudice) : base.subjudice,
      };
    }

    return calcFromOrdenada();
  }, [turmaApfResumo, turmaApfOrdenada, classifyApfT1Bucket]);

  // Adicionar turma
  const addTurma = () => {
    if (numTurmas >= 5) return;
    const newNum = numTurmas + 1;
    setNumTurmas(newNum);
    setTurmasConfig([
      ...turmasConfig,
      {
        id: newNum,
        nome: `T${newNum}`,
        vagasPorCargo: Object.fromEntries(CARGOS_DISPONIVEIS.map(c => [c, 0])) as Record<Cargo, number>
      }
    ]);
  };

  // Remover turma
  const removeTurma = () => {
    if (numTurmas <= 2) return;
    setNumTurmas(numTurmas - 1);
    setTurmasConfig(turmasConfig.slice(0, -1));
  };

  // Atualizar vagas de uma turma
  const updateVagasCargo = (turmaId: number, cargo: Cargo, vagas: number) => {
    // T1 não pode ser editada
    if (turmaId === 1) return;
    
    setTurmasConfig(turmasConfig.map(t => 
      t.id === turmaId
        ? { ...t, vagasPorCargo: { ...t.vagasPorCargo, [cargo]: Math.max(0, vagas) } }
        : t
    ));
  };

  // Estatísticas gerais
  const stats = useMemo(() => {
    const porCargo: Record<Cargo, number> = {} as Record<Cargo, number>;
    const modalidades: Record<Cargo, { ampla: number; ppp: number; pcd: number; subjudice: number }> = {} as any;
    CARGOS_DISPONIVEIS.forEach(cargo => {
      porCargo[cargo] = candidatesByCargo[cargo].length;
      modalidades[cargo] = { ampla: 0, ppp: 0, pcd: 0, subjudice: subjudiceByCargo[cargo] || 0 };
      candidatesByCargo[cargo].forEach((cand) => {
        // Segregação por categoria real do candidato (com AMPLA prioritária e PPP+PCD
        // decidido pela melhor classificação quando não houver slot).
        const bucket = classifyCandidateBucket(cand);
        if (bucket === 'PCD') modalidades[cargo].pcd += 1;
        else if (bucket === 'PPP') modalidades[cargo].ppp += 1;
        else modalidades[cargo].ampla += 1;
      });
    });
    return { porCargo, modalidades };
  }, [candidatesByCargo, subjudiceByCargo]);

  // Alocações efetivas das turmas simuladas (id > 1) já com candidatos selecionados
  const simSelecionados = useMemo(() => {
    const porCargo: Record<Cargo, number> = {} as any;
    const modalidades: Record<Cargo, { ampla: number; ppp: number; pcd: number }> = {} as any;
    CARGOS_DISPONIVEIS.forEach((c) => {
      porCargo[c] = 0;
      modalidades[c] = { ampla: 0, ppp: 0, pcd: 0 };
    });

    turmasFormadas
      .filter((t) => t.config.id !== 1)
      .forEach((t) => {
        Object.entries(t.porCargo).forEach(([cargo, lista]) => {
          const arr = lista || [];
          porCargo[cargo as Cargo] += arr.length;
          arr.forEach((c) => {
            const slot = (c as any).__slot || null;
            if (slot === 'PCD') modalidades[cargo as Cargo].pcd += 1;
            else if (slot === 'PPP') modalidades[cargo as Cargo].ppp += 1;
            else modalidades[cargo as Cargo].ampla += 1;
          });
        });
      });

    return { porCargo, modalidades };
  }, [turmasFormadas]);

  // Resumo APF por turma simulada (T2+), contado pela própria tabela da turma (slots da chamada).
  // Não aplica cap por saldo aqui; o cap é tratado no card global de "Candidatos Aprovados por Cargo".
  const apfResumoPorTurma = useMemo(() => {
    const out: Record<number, { ampla: number; ppp: number; pcd: number; sj: number }> = {};

    turmasFormadas
      .filter((t) => t.config.id !== 1)
      .forEach((t) => {
        const apfList = t.porCargo['Agente de Polícia Federal'] || [];
        const raw = apfList.reduce(
          (acc, c) => {
            if (c.subjudice) {
              acc.sj += 1;
              return acc;
            }
            const slot = (c as any).__slot || 'AMPLA';
            if (slot === 'PCD') acc.pcd += 1;
            else if (slot === 'PPP') acc.ppp += 1;
            else acc.ampla += 1;
            return acc;
          },
          { ampla: 0, ppp: 0, pcd: 0, sj: 0 }
        );
        out[t.config.id] = raw;
      });

    return out;
  }, [turmasFormadas]);

  // Paginação da T1
  useEffect(() => {
    setT1Page(1);
  }, [turmaApfOrdenada, t1PageSize]);

  const filteredTurmaApf = useMemo(() => {
    const term = t1Search.trim().toLowerCase();
    if (!term) return turmaApfOrdenada || [];
    return (turmaApfOrdenada || []).filter((c: any) => {
      const nome = (c.nome || '').toLowerCase();
      const insc = (c.inscricao || '').toString();
      return nome.includes(term) || insc.includes(term);
    });
  }, [turmaApfOrdenada, t1Search]);

  const pagedTurmaApf = useMemo(() => {
    const start = (t1Page - 1) * t1PageSize;
    const end = start + t1PageSize;
    return filteredTurmaApf.slice(start, end);
  }, [filteredTurmaApf, t1Page, t1PageSize]);

  const t1TotalPages = Math.max(1, Math.ceil((filteredTurmaApf.length || 0) / t1PageSize));

  const printTurmaToPdf = (turmaId: number, turmaNome: string) => {
    if (typeof window === 'undefined') return;
    const popup = window.open('', '_blank', 'width=1200,height=900');
    if (!popup) return;

    const escapeHtml = (value: any) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const renderT1Html = () => {
      const totalVagas = turmaApfResumo?.configuradas ?? turmaApfOrdenada.length;
      const totalPreenchidas = turmaApfResumo?.preenchidas ?? turmaApfOrdenada.length;
      const cont = turma1Contagens || { ampla: 0, ppp: 0, pcd: 0, subjudice: 0 };
      const totalComSub = totalPreenchidas + (cont.subjudice || 0);

      const rows = (turmaApfOrdenada || [])
        .map((cand: any) => {
          const mod = ((cand.modalidade_classificacao ?? cand.modalidade) || '').toString();
          const bucket = cand.subjudice ? 'SJ' : classifyApfT1Bucket(cand);
          return `
            <tr>
              <td>${escapeHtml(cand.posicao)}</td>
              <td>${escapeHtml(cand.inscricao)}</td>
              <td>${escapeHtml(cand.nome)}</td>
              <td style="text-align:right">${escapeHtml(cand.nota_total ?? '--')}</td>
              <td>${escapeHtml(mod || 'Ampla')}</td>
              <td>${escapeHtml(bucket)}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <h2>${escapeHtml(turmaNome)}</h2>
        <p><strong>Total:</strong> ${totalPreenchidas} de ${totalVagas} vagas${cont.subjudice > 0 ? ` (${totalComSub} com subjudice)` : ''}</p>
        <p><strong>APF</strong> - Ampla: ${cont.ampla} | PPP: ${cont.ppp} | PCD: ${cont.pcd} | SJ: ${cont.subjudice}</p>
        <table>
          <thead>
            <tr>
              <th>Posicao</th>
              <th>Inscricao</th>
              <th>Nome</th>
              <th style="text-align:right">Nota Final</th>
              <th>Modalidade</th>
              <th>Conta em</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    };

    const renderTurmaSimuladaHtml = () => {
      const turma = turmasFormadas.find((t) => t.config.id === turmaId);
      if (!turma) return `<h2>${escapeHtml(turmaNome)}</h2><p>Turma nao encontrada.</p>`;

      const totalVagas = Object.values(turma.config.vagasPorCargo).reduce((a, b) => a + b, 0);
      const sort = turmaSort[turmaId] || { field: 'pos', dir: 'asc' as const };
      // `turma.candidatos` já vem com `__slot` calculado por cargo.
      // Reaplicar alternância com todos os cargos misturados distorce os slots por cargo (ex.: PCF-3).
      const ordered = [...(turma.candidatos || [])];
      const sorted = ordered
        .map((c, idx) => ({ c, idx }))
        .sort((a, b) => {
          const dir = sort.dir === 'asc' ? 1 : -1;
          const val = (field: typeof sort.field, obj: typeof a) => {
            switch (field) {
              case 'pos':
                return obj.idx;
              case 'inscricao':
                return (obj.c.inscricao || '').toString();
              case 'nome':
                return (obj.c.nome || '').toString().toLowerCase();
              case 'nota':
                return Number((obj.c as any).nota_total ?? obj.c.notaTotal ?? -Infinity);
              case 'cargo':
                return getCargoLabel(obj.c.cargo, (obj.c as any).area);
              case 'modalidade':
                return getSlotLabel(obj.c);
              default:
                return obj.idx;
            }
          };
          const va = val(sort.field, a);
          const vb = val(sort.field, b);
          if (va === vb) return a.idx - b.idx;
          if (typeof va === 'number' && typeof vb === 'number') return dir * (va - vb);
          return dir * String(va).localeCompare(String(vb));
        })
        .map((x) => x.c);

      const apfCounts = apfResumoPorTurma[turmaId] || { ampla: 0, ppp: 0, pcd: 0, sj: 0 };

      const rows = sorted
        .map((candidate, idx) => {
          const modalidadeLabel = getModalidadeOriginalLabel(candidate);
          const contaEm = getSlotLabel(candidate);
          return `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHtml(candidate.inscricao)}</td>
              <td>${escapeHtml(candidate.nome)}</td>
              <td style="text-align:right">${escapeHtml((candidate as any).nota_total ?? candidate.notaTotal ?? '--')}</td>
              <td>${escapeHtml(getCargoLabel(candidate.cargo, (candidate as any).area))}</td>
              <td>${escapeHtml(modalidadeLabel)}</td>
              <td>${escapeHtml(contaEm)}</td>
            </tr>
          `;
        })
        .join('');

      const selectedCargoBlocks = CARGOS_DISPONIVEIS
        .filter((cargo) => cargo !== 'Agente de Polícia Federal' && (turma.config.vagasPorCargo[cargo] || 0) > 0)
        .map((cargo) => {
          const listaCargo = turma.porCargo[cargo] || [];
          const comp = listaCargo.reduce(
            (acc, c) => {
              const b = getSlotLabel(c);
              if (b === 'PCD') acc.pcd += 1;
              else if (b === 'PPP') acc.ppp += 1;
              else acc.ampla += 1;
              return acc;
            },
            { ampla: 0, ppp: 0, pcd: 0 }
          );
          return `<li>${escapeHtml(getCargoLabel(cargo))}: ${listaCargo.length}/${turma.config.vagasPorCargo[cargo]} (A:${comp.ampla} PPP:${comp.ppp} PCD:${comp.pcd})</li>`;
        })
        .join('');

      return `
        <h2>${escapeHtml(turmaNome)}</h2>
        <p><strong>Total:</strong> ${turma.candidatos.length} de ${totalVagas} vagas</p>
        ${turma.config.vagasPorCargo['Agente de Polícia Federal'] > 0
          ? `<p><strong>APF</strong> - Ampla: ${apfCounts.ampla} | PPP: ${apfCounts.ppp} | PCD: ${apfCounts.pcd} | SJ: ${apfCounts.sj}</p>`
          : ''}
        ${selectedCargoBlocks ? `<ul>${selectedCargoBlocks}</ul>` : ''}
        <table>
          <thead>
            <tr>
              <th>Colocacao</th>
              <th>Inscricao</th>
              <th>Nome</th>
              <th style="text-align:right">Nota Final</th>
              <th>Cargo</th>
              <th>Modalidade</th>
              <th>Conta em</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    };

    const bodyHtml = turmaId === 1 ? renderT1Html() : renderTurmaSimuladaHtml();

    popup.document.open();
    popup.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${turmaNome}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
            h1,h2,h3 { margin: 0 0 8px 0; }
            p { margin: 0 0 8px 0; }
            ul { margin: 0 0 12px 18px; padding: 0; }
            li { margin: 0 0 4px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f5; }
            @media print {
              body { margin: 12mm; }
            }
          </style>
        </head>
        <body>
          ${bodyHtml}
        </body>
      </html>
    `);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  };

  return (
    <div className="space-y-6">
      {/* Contador de Candidatos Disponíveis */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-yellow-400 mb-3 flex items-center gap-2">
          <Users className="w-4 h-4" />
          Candidatos Aprovados por Cargo
        </h3>
        {turmasError && <p className="text-red-400 text-sm mb-2">{turmasError}</p>}
        {turmasLoading && <p className="text-yellow-400 text-sm mb-2">Carregando turmas...</p>}

        <div className="overflow-x-auto pb-2 scrollbar-yellow">
          <div className="min-w-[800px] grid grid-cols-4 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-7 gap-5 pr-3">
          {CARGOS_DISPONIVEIS.map(cargo => {
            const totalRaw = stats.porCargo[cargo];
            const sim = simSelecionados.porCargo[cargo] || 0;
            const alreadyWithoutT1 = cargo === 'Agente de Polícia Federal' && totalRaw < 1600; // dataset já veio sem T1
            const isApf = cargo === 'Agente de Polícia Federal';
            const t1BaseTotal = isApf ? APF_T1_BASE.total : (turmaApfResumo?.preenchidas ?? apfRemocoes.totalNonSub);
            const t1Ampla = isApf ? (turma1Contagens?.ampla ?? APF_T1_BASE.ampla) : (turma1Contagens?.ampla ?? apfRemocoes.ampla);
            const t1PPP = isApf ? (turma1Contagens?.ppp ?? APF_T1_BASE.ppp) : (turma1Contagens?.ppp ?? apfRemocoes.ppp);
            const t1PCD = isApf ? (turma1Contagens?.pcd ?? APF_T1_BASE.pcd) : (turma1Contagens?.pcd ?? apfRemocoes.pcd);

            const baseTotal = isApf
              ? Math.max(0, APF_CLASSIFICACAO_BASE.total - t1BaseTotal)
              : totalRaw;

            const usadosTotal = sim;
            const total = baseTotal;
            const restantesEfetivos = Math.max(0, baseTotal - usadosTotal);

            // Abate por modalidade usando os selecionados reais
            const baseAmpla = isApf
              ? Math.max(0, APF_CLASSIFICACAO_BASE.ampla - t1Ampla)
              : stats.modalidades[cargo].ampla;
            const basePPP = isApf
              ? Math.max(0, APF_CLASSIFICACAO_BASE.ppp - t1PPP)
              : stats.modalidades[cargo].ppp;
            const basePCD = isApf
              ? Math.max(0, APF_CLASSIFICACAO_BASE.pcd - t1PCD)
              : stats.modalidades[cargo].pcd;

            const simAmpla = simSelecionados.modalidades[cargo].ampla;
            const simPPP = simSelecionados.modalidades[cargo].ppp;
            const simPCD = simSelecionados.modalidades[cargo].pcd;

            let selPPP = Math.min(simPPP, basePPP);
            let selPCD = Math.min(simPCD, basePCD);
            let selAmpla: number;

            if (isApf) {
              // Para o APF, as vagas são exclusivas no total: distribuímos o total usado,
              // priorizando PPP e PCD dentro dos limites e o restante vira Ampla.
              const sobraParaAmpla = Math.max(0, baseTotal - selPPP - selPCD);
              const usadosRestantes = Math.max(0, usadosTotal - selPPP - selPCD);
              selAmpla = Math.min(usadosRestantes, sobraParaAmpla);
            } else {
              selAmpla = Math.min(simAmpla, baseAmpla);
            }

            const amplaTotal = isApf ? Math.max(0, baseTotal - basePPP - basePCD) : baseAmpla;
            const pppTotal = basePPP;
            const pcdTotal = basePCD;

            const amplaDisp = Math.max(0, amplaTotal - selAmpla);
            const pppDisp = Math.max(0, pppTotal - selPPP);
            const pcdDisp = Math.max(0, pcdTotal - selPCD);
            
            const badgeCls = "text-[10px] text-gray-300 font-semibold";
            return (
              <div 
                key={cargo} 
                className="p-3.5 bg-yellow-400/5 border border-yellow-600/30 rounded text-center min-w-[180px] max-w-[180px] h-full"
              >
                <p className="text-[11px] text-yellow-500/90 font-bold mb-1 tracking-tight uppercase">{CARGO_LABEL[cargo]}</p>
                <p className="text-xl font-extrabold text-yellow-400 leading-tight">{restantesEfetivos}</p>
                <p className="text-[11px] text-yellow-500/80 leading-tight font-semibold">
                  de {total}{usadosTotal > 0 && ` (${usadosTotal} alocados)`}
                </p>
                <div className="mt-2 space-y-0.5">
                  <div className={badgeCls}>Ampla: {amplaDisp.toLocaleString('pt-BR')}/{amplaTotal.toLocaleString('pt-BR')} {selAmpla > 0 && `(aloc ${selAmpla})`}</div>
                  <div className={badgeCls}>PPP: {pppDisp.toLocaleString('pt-BR')}/{pppTotal.toLocaleString('pt-BR')} {selPPP > 0 && `(aloc ${selPPP})`}</div>
                  <div className={badgeCls}>PCD: {pcdDisp.toLocaleString('pt-BR')}/{pcdTotal.toLocaleString('pt-BR')} {selPCD > 0 && `(aloc ${selPCD})`}</div>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      </div>

      {/* Configuração de Turmas */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-yellow-400" />
            <h2 className="text-xl font-semibold text-yellow-400">Configuração de Turmas</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={removeTurma}
              disabled={numTurmas <= 2}
              className="p-2 bg-red-500/20 text-red-400 rounded hover:bg-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-yellow-400 font-semibold px-3">{numTurmas} {numTurmas === 1 ? 'Turma' : 'Turmas'}</span>
            <button
              onClick={addTurma}
              disabled={numTurmas >= 5}
              className="p-2 bg-green-500/20 text-green-400 rounded hover:bg-green-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowLists(!showLists)}
              className="ml-4 px-4 py-2 bg-yellow-400 text-black rounded font-medium hover:bg-yellow-500 transition-colors"
            >
              {showLists ? 'Ocultar Listas' : 'Ver Listas'}
            </button>
          </div>
        </div>

        {/* Configuração de cada turma */}
        <div className="space-y-4">
          {turmasConfig.map((turma, idx) => {
            const isTurma1 = turma.id === 1;
            const totalVagasConfig = Object.values(turma.vagasPorCargo).reduce((a, b) => a + b, 0);
            const displayConfiguradas = isTurma1
              ? ((turmaApfResumo?.configuradas && Number(turmaApfResumo.configuradas) > 0)
                  ? Number(turmaApfResumo.configuradas)
                  : (turma1Contagens.ampla + turma1Contagens.ppp + turma1Contagens.pcd))
              : totalVagasConfig;
            const displayPreenchidas = isTurma1
              ? (turmaApfResumo?.preenchidas ?? (turmaApfOrdenada?.length || 0))
              : (turmasFormadas[idx]?.candidatos.length || 0);
            const displayPreenchidasComSub = isTurma1
              ? displayPreenchidas + (turma1Contagens.subjudice || 0)
              : displayPreenchidas;
            const restantesAntesDestaTurma = getCandidatosRestantesAte(turma.id);
            const showFaltam = !isTurma1 && displayPreenchidas < displayConfiguradas;
            const showExcedeu = !isTurma1 && displayPreenchidas > displayConfiguradas;

            return (
              <div key={turma.id} className={`bg-black/50 border rounded-lg p-4 ${
                isTurma1 ? 'border-red-600/50' : 'border-yellow-600/30'
              }`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-yellow-400">{turma.nome}</h3>
                    {isTurma1 && (
                      <span className="flex items-center gap-1 px-2 py-1 bg-red-500/20 text-red-400 text-xs rounded border border-red-500/30">
                        <Lock className="w-3 h-3" />
                        FECHADA
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-yellow-500/80">
                      Configuradas: <span className="font-semibold text-yellow-400">{displayConfiguradas}</span> vagas
                    </span>
                    <span className="text-yellow-500/80">
                      Preenchidas: <span className="font-semibold text-yellow-400">{displayPreenchidas}</span>
                      {isTurma1 && turma1Contagens.subjudice > 0 && (
                        <span className="ml-2 text-yellow-500/70 text-xs">
                          ({displayPreenchidasComSub} com subjudice)
                        </span>
                      )}
                    </span>
                    {showFaltam && (
                      <span className="text-red-400 text-xs">
                        ⚠ Faltam candidatos
                      </span>
                    )}
                    {showExcedeu && (
                      <span className="text-amber-300 text-xs">
                        Excedeu configuração
                      </span>
                    )}
                  </div>
                </div>

                {isTurma1 ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-9 gap-2">
                    <div className="p-3 bg-yellow-400/5 border border-yellow-600/30 rounded text-sm">
                      <p className="text-xs text-yellow-500/80 font-medium mb-1">APF</p>
                      <div className="space-y-1 text-yellow-400 text-xs">
                        <div>Ampla: {turma1Contagens?.ampla ?? 0}</div>
                        <div>PPP: {turma1Contagens?.ppp ?? 0}</div>
                        <div>PCD: {turma1Contagens?.pcd ?? 0}</div>
                        <div className="text-amber-300">Subjudice: {turma1Contagens?.subjudice ?? 0}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-9 gap-2">
                    {CARGOS_DISPONIVEIS.map(cargo => {
                      const disponiveis = restantesAntesDestaTurma[cargo];
                      const vagasConfiguradas = turma.vagasPorCargo[cargo];
                      const disponiveisPosConfig = Math.max(0, disponiveis - vagasConfiguradas);
                      const excedeu = vagasConfiguradas > disponiveis;
                      
                      return (
                        <div key={cargo} className="space-y-1">
                          <label className="block text-xs text-yellow-500/80">
                            {CARGO_LABEL[cargo]}
                            <span className={`ml-1 ${excedeu ? 'text-red-400 font-bold' : 'text-yellow-600'}`}>
                              ({disponiveisPosConfig})
                            </span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={turma.vagasPorCargo[cargo] === 0 ? '' : turma.vagasPorCargo[cargo]}
                            onChange={(e) => updateVagasCargo(turma.id, cargo, parseInt(e.target.value) || 0)}
                            onFocus={(e) => e.currentTarget.select()}
                            className={`w-full px-2 py-1 bg-black border rounded text-sm focus:outline-none focus:ring-2 ${
                              excedeu
                                ? 'border-red-600 text-red-400 focus:ring-red-500'
                                : 'border-yellow-600/50 text-yellow-400 focus:ring-yellow-500'
                            }`}
                          />
                          {excedeu && (
                            <p className="text-xs text-red-400">Excede disponível!</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Classification Lists */}
      {showLists && (
        <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
          <h2 className="text-xl font-semibold text-yellow-400 mb-6">Listas de Classificação Geral</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {CARGOS_DISPONIVEIS.slice(0, 6).map(cargo => (
              <ClassificationLists key={cargo} candidates={candidates} cargo={cargo} />
            ))}
          </div>
        </div>
      )}

      {/* Turmas Formadas */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-yellow-400 flex items-center gap-2">
          <GraduationCap className="w-5 h-5" />
          Turmas Formadas
        </h2>
        
        {turmasFormadas.map((turma, idx) => {
          const isTurma1 = turma.config.id === 1;

          if (isTurma1) {
            const totalVagas = turmaApfResumo?.configuradas ?? turmaApfOrdenada.length;
            const totalPreenchidas = turmaApfResumo?.preenchidas ?? turmaApfOrdenada.length;
            const cont = turma1Contagens || { ampla: 0, ppp: 0, pcd: 0, subjudice: 0 };
            const totalComSub = totalPreenchidas + (cont.subjudice || 0);

            return (
              <div id={`turma-print-${turma.config.id}`} key={turma.config.id} className="bg-zinc-950 border border-red-600 rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-yellow-400">{turma.config.nome}</h3>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-yellow-500/80">
                      Total: <span className="font-semibold text-yellow-400">{totalPreenchidas}</span> de {totalVagas} vagas
                      {cont.subjudice > 0 && (
                        <span className="text-yellow-500/70 ml-2 text-xs">( {totalComSub} com subjudice )</span>
                      )}
                    </span>
                    <button
                      onClick={() => printTurmaToPdf(turma.config.id, turma.config.nome)}
                      className="px-3 py-1 bg-yellow-400 text-black rounded font-semibold text-xs hover:bg-yellow-500 transition-colors"
                    >
                      PDF
                    </button>
                  </div>
                </div>

                <div className="text-sm text-yellow-400 mb-4">
                  APF — Ampla: {cont.ampla} | PPP: {cont.ppp} | PCD: {cont.pcd} | SJ: {cont.subjudice}
                </div>

                {(!turmaApfOrdenada || turmaApfOrdenada.length === 0) ? (
                  <div className="text-center py-8 text-yellow-500/60">
                    Nenhum candidato selecionado para esta turma
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="flex items-center justify-between mb-2 text-xs text-yellow-400">
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1">
                          Buscar
                          <input
                            value={t1Search}
                            onChange={(e) => setT1Search(e.target.value)}
                            placeholder="nome ou inscrição"
                            className="bg-black border border-yellow-600/40 text-yellow-200 text-xs rounded px-2 py-1 w-48"
                          />
                        </label>
                      </div>
                    </div>
                    <table className="w-full text-[11px]">
                      <thead className="bg-yellow-400/10 border-b border-yellow-600/30">
                        <tr>
                          <th className="px-2 py-1 text-left font-semibold text-yellow-400">Posição</th>
                          <th className="px-2 py-1 text-left font-semibold text-yellow-400">Inscrição</th>
                          <th className="px-2 py-1 text-left font-semibold text-yellow-400">Nome</th>
                          <th className="px-2 py-1 text-right font-semibold text-yellow-400">Nota Final</th>
                          <th className="px-2 py-1 text-center font-semibold text-yellow-400">Modalidade</th>
                          <th className="px-2 py-1 text-center font-semibold text-yellow-400">Conta em</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-yellow-600/20">
                        {pagedTurmaApf.map((cand: any) => {
                          const mod = ((cand.modalidade_classificacao ?? cand.modalidade) || '').toString();
                          const bucket = cand.subjudice ? 'SJ' : classifyApfT1Bucket(cand);
                          return (
                            <tr key={`${cand.inscricao}-${cand.posicao}`} className="hover:bg-yellow-400/5 transition-colors">
                              <td className="px-2 py-1 text-yellow-300 font-semibold">{cand.posicao}</td>
                              <td className="px-2 py-1 text-yellow-200 font-mono">{cand.inscricao}</td>
                              <td className="px-2 py-1 text-yellow-200">{cand.nome}</td>
                              <td className="px-2 py-1 text-right text-yellow-200">{cand.nota_total ?? '--'}</td>
                              <td className="px-2 py-1 text-center">
                                <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  /PCD/i.test(mod)
                                    ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                                    : /PPP/i.test(mod)
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}>
                                  {mod || 'Ampla'}
                                </span>
                              </td>
                              <td className="px-2 py-1 text-center">
                                <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  bucket === 'SJ'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    : bucket === 'PCD'
                                    ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                                    : bucket === 'PPP'
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}>
                                  {bucket}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between mt-4 text-xs text-yellow-400">
                      <div>
                        Página {t1Page} de {t1TotalPages} — mostrando {pagedTurmaApf.length} de {turmaApfOrdenada?.length || 0}
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1">
                          Page size
                          <select
                          value={t1PageSize}
                          onChange={(e) => setT1PageSize(Number(e.target.value) || 10)}
                          className="bg-black border border-yellow-600/40 text-yellow-200 text-xs rounded px-2 py-1"
                        >
                          {[10, 25, 50].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        </label>
                        <div className="flex gap-1">
                          <button
                            onClick={() => setT1Page((p) => Math.max(1, p - 1))}
                            disabled={t1Page <= 1}
                            className="px-2 py-1 bg-yellow-500/10 text-yellow-200 border border-yellow-600/40 rounded disabled:opacity-40"
                          >
                            ‹
                          </button>
                          <button
                            onClick={() => setT1Page((p) => Math.min(t1TotalPages, p + 1))}
                            disabled={t1Page >= t1TotalPages}
                            className="px-2 py-1 bg-yellow-500/10 text-yellow-200 border border-yellow-600/40 rounded disabled:opacity-40"
                          >
                            ›
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          }

          const totalVagas = Object.values(turma.config.vagasPorCargo).reduce((a, b) => a + b, 0);
          const page = turmaPages[turma.config.id] || 1;
          const pageSize = turmaPageSizes[turma.config.id] || 10;
          const search = turmaSearch[turma.config.id] || '';
          const sort = turmaSort[turma.config.id] || { field: 'pos', dir: 'asc' as const };
          const apfCounts = apfResumoPorTurma[turma.config.id] || { ampla: 0, ppp: 0, pcd: 0, sj: 0 };
          const term = search.trim().toLowerCase();
          // Fonte única da tabela (e dos totalizadores por cargo): garante que os cards contem
          // exatamente o que está sendo exibido na tabela.
          // Usa a seleção original da turma (slots já calculados por cargo).
          // Realternar a lista inteira mistura cargos e sobrescreve `__slot`.
          const tabelaFonte = [...(turma.candidatos || [])];
          const filtered = tabelaFonte.filter((c) => {
            if (!term) return true;
            return c.nome.toLowerCase().includes(term) || (c.inscricao || '').toString().includes(term);
          });

          const sorted = filtered
            .map((c, idx) => ({ c, idx }))
            .sort((a, b) => {
              const dir = sort.dir === 'asc' ? 1 : -1;
              const val = (field: typeof sort.field, obj: typeof a) => {
                switch (field) {
                  case 'pos':
                    return obj.idx;
                  case 'inscricao':
                    return (obj.c.inscricao || '').toString();
                  case 'nome':
                    return (obj.c.nome || '').toString().toLowerCase();
                  case 'nota':
                    return Number((obj.c as any).nota_total ?? obj.c.notaTotal ?? -Infinity);
                  case 'cargo':
                    return getCargoLabel(obj.c.cargo, (obj.c as any).area);
                  case 'modalidade':
                    return getSlotLabel(obj.c);
                  default:
                    return obj.idx;
                }
              };
              const va = val(sort.field, a);
              const vb = val(sort.field, b);
              if (va === vb) return a.idx - b.idx;
              if (typeof va === 'number' && typeof vb === 'number') return dir * (va - vb);
              return dir * String(va).localeCompare(String(vb));
            })
            .map((x) => x.c);

          const start = (page - 1) * pageSize;
          const end = start + pageSize;
          const paged = sorted.slice(start, end);
          const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));

          const toggleSort = (field: typeof sort.field) => {
            setTurmaSort((prev) => {
              const cur = prev[turma.config.id] || { field: 'pos', dir: 'asc' as const };
              const dir = cur.field === field && cur.dir === 'asc' ? 'desc' : 'asc';
              return { ...prev, [turma.config.id]: { field, dir } };
            });
            setTurmaPages((p) => ({ ...p, [turma.config.id]: 1 }));
          };

          return (
            <div id={`turma-print-${turma.config.id}`} key={turma.config.id} className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-yellow-400">{turma.config.nome}</h3>
                <div className="flex items-center gap-4">
                  <span className="text-yellow-500/80">
                    Total: <span className="font-semibold text-yellow-400">{turma.candidatos.length}</span> de {totalVagas} vagas
                  </span>
                  <button
                    onClick={() => printTurmaToPdf(turma.config.id, turma.config.nome)}
                    className="px-3 py-1 bg-yellow-400 text-black rounded font-semibold text-xs hover:bg-yellow-500 transition-colors"
                  >
                    PDF
                  </button>
                </div>
              </div>

              {turma.config.vagasPorCargo['Agente de Polícia Federal'] > 0 && (
                <div className="text-sm text-yellow-400 mb-3">
                  APF — Ampla: {apfCounts.ampla} | PPP: {apfCounts.ppp} | PCD: {apfCounts.pcd} | SJ: {apfCounts.sj}
                </div>
              )}

              {/* Breakdown por cargo */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-4">
                {CARGOS_DISPONIVEIS.map(cargo => {
                  const vagasConfig = turma.config.vagasPorCargo[cargo];
                  // Conta pela mesma base exibida na tabela (cargo já formatado, ex.: PCF-1).
                  const cargoLabel = getCargoLabel(cargo);
                  const listaCargo = tabelaFonte.filter(
                    (c) => getCargoLabel(c.cargo, (c as any).area) === cargoLabel
                  );
                  const preenchidas = listaCargo.length;
                  const composicao = listaCargo.reduce(
                    (acc, c) => {
                      const slot = (c as any).__slot || 'AMPLA';
                      if (slot === 'PCD') acc.pcd += 1;
                      else if (slot === 'PPP') acc.ppp += 1;
                      else acc.ampla += 1;
                      return acc;
                    },
                    { ampla: 0, ppp: 0, pcd: 0 }
                  );
                  
                  if (cargo === 'Agente de Polícia Federal') return null; // já mostramos o resumo de APF acima
                  if (vagasConfig === 0) return null;
                  
                  return (
                    <div 
                      key={cargo}
                      className="p-2 bg-yellow-400/5 border border-yellow-600/30 rounded"
                    >
                      <div className="flex items-center gap-2 whitespace-nowrap text-[10px] leading-none">
                        <span className="text-yellow-500/80 font-medium">{getCargoLabel(cargo)}</span>
                        <span className="text-yellow-500/60">
                          <span className={`font-bold ${preenchidas === vagasConfig ? 'text-green-400' : 'text-yellow-400'}`}>
                            {preenchidas}
                          </span>
                          <span> / {vagasConfig}</span>
                        </span>
                        <span className="text-yellow-300/90">A:{composicao.ampla}</span>
                        <span className="text-yellow-300/90">PPP:{composicao.ppp}</span>
                        <span className="text-yellow-300/90">PCD:{composicao.pcd}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Lista de candidatos em formato de tabela */}
              {turma.candidatos.length === 0 ? (
                <div className="text-center py-8 text-yellow-500/60">
                  Nenhum candidato selecionado para esta turma
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="flex items-center justify-between mb-2 text-xs text-yellow-400">
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1">
                        Buscar
                        <input
                          value={search}
                          onChange={(e) => {
                            setTurmaSearch((p) => ({ ...p, [turma.config.id]: e.target.value }));
                            setTurmaPages((p) => ({ ...p, [turma.config.id]: 1 }));
                          }}
                          placeholder="nome ou inscrição"
                          className="bg-black border border-yellow-600/40 text-yellow-200 text-xs rounded px-2 py-1 w-48"
                        />
                      </label>
                    </div>
                  </div>
                  <table className="w-full text-[11px]">
                    <thead className="bg-yellow-400/10 border-b border-yellow-600/30">
                      <tr>
                        {[
                          { key: 'pos', label: 'Colocação', align: 'text-left' },
                          { key: 'inscricao', label: 'Inscrição', align: 'text-left' },
                          { key: 'nome', label: 'Nome', align: 'text-left' },
                          { key: 'nota', label: 'Nota Final', align: 'text-right' },
                          { key: 'cargo', label: 'Cargo', align: 'text-left' },
                          { key: 'modalidade', label: 'Modalidade', align: 'text-center' },
                          { key: 'contaem', label: 'Conta em', align: 'text-center' },
                        ].map((col) => {
                          const sortable = col.key !== 'contaem';
                          const isActive = sortable && sort.field === col.key;
                          const dirArrow = isActive ? (sort.dir === 'asc' ? '↑' : '↓') : '';
                          const alignClass = col.align;
                          return (
                            <th
                              key={col.key}
                              className={`px-2 py-1 font-semibold text-yellow-400 ${sortable ? 'cursor-pointer select-none' : ''} ${alignClass}`}
                              onClick={sortable ? () => toggleSort(col.key as any) : undefined}
                            >
                              <span className="inline-flex items-center gap-1">
                                {col.label}
                                {sortable && <span className="text-yellow-500/70 text-[10px]">{dirArrow}</span>}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-yellow-600/20">
                      {paged.map((candidate, idx) => (
                        <tr 
                          key={candidate.id}
                          className="hover:bg-yellow-400/5 transition-colors"
                        >
                          <td className="px-2 py-1 text-yellow-300 font-semibold">
                            {(start + idx + 1)}º
                          </td>
                          <td className="px-2 py-1 text-yellow-200 font-mono">{candidate.inscricao}</td>
                          <td className="px-2 py-1 text-yellow-200">{candidate.nome}</td>
                          <td className="px-2 py-1 text-right text-yellow-200">{(candidate as any).nota_total ?? candidate.notaTotal ?? '--'}</td>
                          <td className="px-2 py-1 text-yellow-500/80 text-xs">{getCargoLabel(candidate.cargo, (candidate as any).area)}</td>
                          <td className="px-2 py-1 text-center">
                            {(() => {
                              const rawMod = getModalidadeOriginalLabel(candidate);
                              const rawUpper = rawMod.toUpperCase();
                              const cls =
                                rawUpper.includes('+')
                                  ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
                                  : /(PCD|DEFIC)/.test(rawUpper)
                                  ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                                  : /(PPP|NEGRO|PRET|PARD)/.test(rawUpper)
                                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/30';
                              return (
                                <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold ${cls}`}>
                                  {rawMod}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="px-2 py-1 text-center">
                            {(() => {
                              const slot = getSlotLabel(candidate);
                              const label = slot === 'PCD' ? 'PCD' : slot === 'PPP' ? 'PPP' : 'AMPLA';
                              const cls =
                                slot === 'PCD'
                                  ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                                  : slot === 'PPP'
                                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/30';
                              return (
                                <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold ${cls}`}>
                                  {label}
                                </span>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex items-center justify-between mt-4 text-xs text-yellow-400">
                    <div>
                      Página {page} de {totalPages} — mostrando {paged.length} de {filtered.length}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1">
                        Page size
                        <select
                          value={pageSize}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 10;
                            setTurmaPageSizes((p) => ({ ...p, [turma.config.id]: val }));
                            setTurmaPages((p) => ({ ...p, [turma.config.id]: 1 }));
                          }}
                          className="bg-black border border-yellow-600/40 text-yellow-200 text-xs rounded px-2 py-1"
                        >
                          {[10, 25, 50].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setTurmaPages((p) => ({ ...p, [turma.config.id]: Math.max(1, page - 1) }))} 
                          disabled={page <= 1}
                          className="px-2 py-1 bg-yellow-500/10 text-yellow-200 border border-yellow-600/40 rounded disabled:opacity-40"
                        >
                          ‹
                        </button>
                        <button
                          onClick={() => setTurmaPages((p) => ({ ...p, [turma.config.id]: Math.min(totalPages, page + 1) }))} 
                          disabled={page >= totalPages}
                          className="px-2 py-1 bg-yellow-500/10 text-yellow-200 border border-yellow-600/40 rounded disabled:opacity-40"
                        >
                          ›
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
