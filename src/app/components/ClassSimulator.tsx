import { useState, useMemo, useEffect } from 'react';
import { Candidate, Cargo, vagasPorCargo } from '../App';
import { Users, Settings, ListOrdered, AlertCircle, Plus, Minus, GraduationCap, Lock } from 'lucide-react';
import { ClassificationLists } from './ClassificationLists';
import { getDerivedStatus } from '@/app/utils/candidateStatus';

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

const isPPPSlotPos = (pos: number) => pos >= 3 && (pos - 3) % 5 === 0;
// PCD: 5a chamada e, depois, 21a, 41a, 61a...
// (regra de arredondamento para cima em turmas "quebradas")
const isPCDSlotPos = (pos: number) => pos === 5 || (pos >= 21 && (pos - 21) % 20 === 0);
const desiredPPPAt = (n: number) => (n >= 3 ? Math.floor((n - 3) / 5) + 1 : 0);
const desiredPCDAt = (n: number) => (n < 5 ? 0 : n < 21 ? 1 : Math.floor((n - 21) / 20) + 2);
const quotaDelta = (fn: (n: number) => number, startOffset: number, chunkSize: number) =>
  Math.max(0, fn(Math.max(0, startOffset) + Math.max(0, chunkSize)) - fn(Math.max(0, startOffset)));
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
    const pppRank = toRank(cand?.rk_ppp ?? cand?.classificacaoPPP ?? cand?.classificacao_ppp);
    const pcdRank = toRank(cand?.rk_pcd ?? cand?.classificacaoPCD ?? cand?.classificacao_pcd);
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

const analyzeComboCompensacaoByNextAmplaCut = (
  listaAnterior: any[],
  listaAtualBase: any[],
  chamadasAntesAtual: number = 0
) => {
  const atualBase = (listaAtualBase || []).filter((c: any) => Number(c?.subjudice ?? 0) !== 1);
  if (atualBase.length === 0) {
    return {
      extraPPP: 0,
      extraPCD: 0,
      idsPPP: [] as number[],
      idsPCD: [] as number[],
      corteNotaAmplaAtual: null as number | null,
    };
  }

  // Para definir o corte da próxima turma, usa a AMPLA nominal (por rk_ac),
  // não a AMPLA "já ocupada" no base, evitando inflar compensação quando
  // a turma base veio momentaneamente carregada de cotas.
  const totalAtual = atualBase.length;
  const startOffsetAtual = Math.max(0, chamadasAntesAtual);
  const nominalPPPCount = quotaDelta(desiredPPPAt, startOffsetAtual, totalAtual);
  const nominalPCDCount = quotaDelta(desiredPCDAt, startOffsetAtual, totalAtual);
  const nominalAmplaCount = Math.max(
    0,
    totalAtual - nominalPPPCount - nominalPCDCount
  );
  const amplaNominal = [...atualBase]
    .filter((c: any) => getRankAc(c) !== null)
    .sort((a: any, b: any) => {
      const ra = getRankAc(a) ?? Number.MAX_SAFE_INTEGER;
      const rb = getRankAc(b) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
    })
    .slice(0, nominalAmplaCount);
  if (amplaNominal.length === 0) {
    return {
      extraPPP: 0,
      extraPCD: 0,
      idsPPP: [] as number[],
      idsPCD: [] as number[],
      corteNotaAmplaAtual: null as number | null,
    };
  }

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
  // Para compensação, considera SOMENTE concomitantes explícitos na modalidade original
  // (ex.: PPP+AMPLA / PCD+AMPLA), sem usar flags derivadas por ranking.
  const flagsCompensacao = (c: any) =>
    parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');
  const slotOrigemCompensacao = (c: any): 'AMPLA' | 'PPP' | 'PCD' => {
    const origem = (c as any)?.__slotCompensacaoOrigem;
    if (origem === 'PPP' || origem === 'PCD' || origem === 'AMPLA') return origem;
    return getSlotLabel(c);
  };

  // Regra da compensação sequencial:
  // a turma atual paga a turma anterior.
  // Conta dual usado em cota na turma anterior (PPP+AMPLA em PPP / PCD+AMPLA em PCD)
  // quando sua nota é MAIOR que a nota do último AMPLA da turma atual.
  const corteNotaAmplaAtual = (() => {
    let menor: number | null = null;
    for (const c of amplaNominal) {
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
    if (!(flags.hasAmpla && flags.hasPPP && slotOrigemCompensacao(c) === 'PPP')) return false;
    return tinhaNotaParaAmplaNaAtual(c);
  });

  const elegiveisPCD = anteriores.filter((c: any) => {
    const flags = flagsCompensacao(c);
    if (!(flags.hasAmpla && flags.hasPCD && slotOrigemCompensacao(c) === 'PCD')) return false;
    return tinhaNotaParaAmplaNaAtual(c);
  });

  // A reversão é gerada pelos concomitantes que ocuparam slot de cota
  // na turma anterior (PPP/PCD + AMPLA). A turma seguinte "paga" essa
  // quantidade nas respectivas cotas.
  const extraPPP = elegiveisPPP.length;
  const extraPCD = elegiveisPCD.length;
  const idsPPP = elegiveisPPP
    .map((c: any) => Number((c as any)?.id))
    .filter((id: number) => Number.isFinite(id));
  const idsPCD = elegiveisPCD
    .map((c: any) => Number((c as any)?.id))
    .filter((id: number) => Number.isFinite(id));

  return { extraPPP, extraPCD, idsPPP, idsPCD, corteNotaAmplaAtual };
};

const getSlotLabel = (cand: any): 'AMPLA' | 'PPP' | 'PCD' => {
  const slot = (cand as any)?.__slot || 'AMPLA';
  return slot === 'PCD' ? 'PCD' : slot === 'PPP' ? 'PPP' : 'AMPLA';
};

const getModalidadeOriginalLabel = (cand: any): string => {
  const raw = ((cand as any)?.modalidadeOriginal ?? (cand as any)?.modalidade ?? '').toString().trim();
  return raw || 'Ampla';
};

const pickFirstValidRank = (...values: any[]): number | null => {
  for (const value of values) {
    const rank = toValidRank(value);
    if (rank !== null) return rank;
  }
  return null;
};

const getClassificacaoBySlot = (cand: any): number | null => {
  const slot = getSlotLabel(cand);
  // Regra explícita por slot:
  // AMPLA -> rk_ac, PPP -> rk_ppp, PCD -> rk_pcd.
  // Campos `classificacao*` entram apenas como fallback equivalente do mesmo ranking.
  const rankAc = pickFirstValidRank(cand?.rk_ac, cand?.classificacaoAmpla, cand?.classificacao_ampla);
  const rankPPP = pickFirstValidRank(cand?.rk_ppp, cand?.classificacaoPPP, cand?.classificacao_ppp);
  const rankPCD = pickFirstValidRank(cand?.rk_pcd, cand?.classificacaoPCD, cand?.classificacao_pcd);

  if (slot === 'PPP') return rankPPP;
  if (slot === 'PCD') return rankPCD;
  return rankAc;
};

const getRankAc = (cand: any): number | null =>
  pickFirstValidRank(cand?.rk_ac, cand?.classificacaoAmpla, cand?.classificacao_ampla);
const getRankPPP = (cand: any): number | null =>
  pickFirstValidRank(cand?.rk_ppp, cand?.classificacaoPPP, cand?.classificacao_ppp);
const getRankPCD = (cand: any): number | null =>
  pickFirstValidRank(cand?.rk_pcd, cand?.classificacaoPCD, cand?.classificacao_pcd);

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
      const hasAmplaRank =
        pickFirstValidRank((c as any).rk_ac, (c as any).classificacaoAmpla, (c as any).classificacao_ampla) !== null;
      const hasPPPRank =
        pickFirstValidRank((c as any).rk_ppp, (c as any).classificacaoPPP, (c as any).classificacao_ppp) !== null;
      const hasPCDRank =
        pickFirstValidRank((c as any).rk_pcd, (c as any).classificacaoPCD, (c as any).classificacao_pcd) !== null;

      if ((flags.hasAmpla || (!hasP && !hasD)) && hasAmplaRank) this.ampla.push(c);
      if (hasP && hasPPPRank) this.ppp.push(c);
      if (hasD && hasPCDRank) this.pcd.push(c);
    });

    const rankOrHuge = (cand: any, fields: string | string[]) => {
      const list = Array.isArray(fields) ? fields : [fields];
      const rank = pickFirstValidRank(...list.map((f) => cand?.[f]));
      return rank === null ? Number.MAX_SAFE_INTEGER : rank;
    };
    const sortBy = (arr: Candidate[], campos: Array<string | string[]>) => {
      arr.sort((a: any, b: any) => {
        for (const campo of campos) {
          const va = rankOrHuge(a, campo);
          const vb = rankOrHuge(b, campo);
          if (va !== vb) return va - vb;
        }
        const inscCmp = String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
        if (inscCmp !== 0) return inscCmp;
        return Number(a?.id || 0) - Number(b?.id || 0);
      });
    };

    sortBy(this.ampla, [['rk_ac', 'classificacaoAmpla', 'classificacao_ampla']]);
    sortBy(this.ppp, [['rk_ppp', 'classificacaoPPP', 'classificacao_ppp']]);
    sortBy(this.pcd, [['rk_pcd', 'classificacaoPCD', 'classificacao_pcd']]);
    // flex removido
  }

  order(limitSlots?: number, startOffset: number = 0): Candidate[] {
    const ordered: Candidate[] = [];
    const used = new Set<number>();
    const isSlotPPP = (pos: number) => pos >= 3 && (pos - 3) % 5 === 0;
    const isSlotPCD = (pos: number) => isPCDSlotPos(pos);
    const startOffsetSafe = Math.max(0, startOffset);
    const totalTargets =
      limitSlots !== undefined ? Math.min(this.total, Math.max(0, limitSlots)) : this.total;
    const targetPPP = quotaDelta(desiredPPPAt, startOffsetSafe, totalTargets);
    const targetPCD = quotaDelta(desiredPCDAt, startOffsetSafe, totalTargets);
    const slotCounts: Record<'AMPLA' | 'PPP' | 'PCD', number> = { AMPLA: 0, PPP: 0, PCD: 0 };

    const amplaQueue = [...this.ampla];
    const pppQueue = [...this.ppp];
    const pcdQueue = [...this.pcd];

    const pick = (arr: Candidate[]) => {
      while (arr.length && used.has(arr[0].id)) arr.shift();
      if (!arr.length) return null;
      const it = arr.shift()!;
      used.add(it.id);
      return it;
    };
    const pickAmpla = () => pick(amplaQueue);
    // Respeita estritamente a ordem de ranking da cota (rk_ppp/rk_pcd), sem priorizar "puro" vs "combo".
    const pickPPPOnly = () => pick(pppQueue);
    const pickPCDOnly = () => pick(pcdQueue);
    const firstGlobalPos = startOffsetSafe + 1;
    const lastGlobalPos = startOffsetSafe + totalTargets;

    for (let pos = firstGlobalPos; ordered.length < totalTargets && pos <= lastGlobalPos; pos++) {
      let cand: Candidate | null = null;
      let slot: 'AMPLA' | 'PPP' | 'PCD' = 'AMPLA';

      if (isSlotPPP(pos)) {
        // Slot PPP: tenta PPP; fallback em AMPLA e depois PCD para não quebrar a sequência global.
        cand = pickPPPOnly();
        if (cand) {
          slot = 'PPP';
        }
        if (!cand) {
          cand = pickAmpla();
          if (cand) slot = 'AMPLA';
        }
        if (!cand) {
          cand = pickPCDOnly();
          if (cand) slot = 'PCD';
        }
      } else if (isSlotPCD(pos)) {
        // Slot PCD: tenta PCD; fallback em AMPLA e depois PPP para não quebrar a sequência global.
        cand = pickPCDOnly();
        if (cand) {
          slot = 'PCD';
        }
        if (!cand) {
          cand = pickAmpla();
          if (cand) slot = 'AMPLA';
        }
        if (!cand) {
          cand = pickPPPOnly();
          if (cand) slot = 'PPP';
        }
      } else {
        // Slot de AMPLA: tenta AMPLA; se não houver, usa PPP e depois PCD
        // para manter o tamanho da turma sem pular posições da chamada.
        cand = pickAmpla();
        if (cand) slot = 'AMPLA';
        if (!cand) {
          cand = pickPPPOnly();
          if (cand) slot = 'PPP';
        }
        if (!cand) {
          cand = pickPCDOnly();
          if (cand) slot = 'PCD';
        }
      }

      if (!cand) {
        break;
      }
      ordered.push({
        ...(cand as any),
        __slot: slot,
      } as Candidate);
      slotCounts[slot] += 1;
    }

    // Completa eventuais vagas remanescentes:
    // 1) tenta AMPLA
    // 2) tenta atingir as metas de PPP/PCD do padrão da turma
    // 3) se ainda faltar gente, usa qualquer cota disponível para fechar o tamanho da turma
    // (o teto final de cota é ajustado depois, no rebalanceamento da turma).
    while (ordered.length < totalTargets) {
      const candAmpla = pickAmpla();
      if (candAmpla) {
        ordered.push({
          ...(candAmpla as any),
          __slot: 'AMPLA',
        } as Candidate);
        slotCounts.AMPLA += 1;
        continue;
      }

      let cand: Candidate | null = null;
      let slot: 'PPP' | 'PCD' = 'PPP';

      if (slotCounts.PPP < targetPPP) {
        cand = pickPPPOnly();
        slot = 'PPP';
      }
      if (!cand && slotCounts.PCD < targetPCD) {
        cand = pickPCDOnly();
        slot = 'PCD';
      }
      if (!cand) {
        cand = pickPPPOnly();
        slot = 'PPP';
      }
      if (!cand) {
        cand = pickPCDOnly();
        slot = 'PCD';
      }
      if (cand) {
        ordered.push({
          ...(cand as any),
          __slot: slot,
        } as Candidate);
        slotCounts[slot] += 1;
        continue;
      }
      break;
    }

    return ordered;
  }
}

const orderByAlternancia = (
  lista: Candidate[],
  limitSlots?: number,
  startOffset: number = 0
): Candidate[] => new AlternatingCaller(lista).order(limitSlots, startOffset);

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

      if (hasNum(c.classificacaoPPP) || hasNum((c as any).rk_ppp)) flags.hasPPP = true;
      if (hasNum(c.classificacaoPCD) || hasNum((c as any).rk_pcd)) flags.hasPCD = true;
      if (hasNum(c.classificacaoAmpla) || hasNum((c as any).rk_ac)) flags.hasAmpla = true;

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

    const isAprov = (c: any) => getDerivedStatus(c) === 'Aprovado';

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

      const pos = Number(item.posicao);
      const reqPPP = desiredPPPAt(pos);
      const reqPCD = desiredPCDAt(pos);

      let bucket: 'AMPLA' | 'PPP' | 'PCD' = 'AMPLA';
      if (calledPPP < reqPPP && hasPPP) {
        bucket = 'PPP';
        calledPPP += 1;
      } else if (calledPCD < reqPCD && hasPCD) {
        bucket = 'PCD';
        calledPCD += 1;
      }

      out.set(apfT1RowKey(item), bucket);
    });

    return out;
  }, [turmaApfOrdenada, apfCandidatesByInscricao]);

  const classifyApfT1Bucket = (item: any, fallbackCand?: any): 'AMPLA' | 'PPP' | 'PCD' =>
    apfT1ContaMap.get(apfT1RowKey(item)) ?? classifyT1Bucket(item, fallbackCand);

  const apfT1Rows = useMemo(() => {
    const rows = [...(turmaApfOrdenada || [])]
      .filter((item: any) => item != null)
      .sort((a: any, b: any) => {
        const pa = Number(a?.posicao);
        const pb = Number(b?.posicao);
        const aOk = Number.isFinite(pa);
        const bOk = Number.isFinite(pb);
        if (aOk && bOk && pa !== pb) return pa - pb;
        if (aOk && !bOk) return -1;
        if (!aOk && bOk) return 1;
        return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
      });

    let calledAmpla = 0;
    let calledPPP = 0;
    let calledPCD = 0;

    return rows.map((item: any) => {
      const fallbackCand = apfCandidatesByInscricao.get((item?.inscricao || '').toString()) || null;
      const contaEm: 'AMPLA' | 'PPP' | 'PCD' | 'SJ' =
        Number(item?.subjudice ?? 0) === 1 ? 'SJ' : classifyApfT1Bucket(item, fallbackCand);
      let colocacao: number | null = null;
      if (contaEm === 'PPP') {
        calledPPP += 1;
        colocacao = calledPPP;
      } else if (contaEm === 'PCD') {
        calledPCD += 1;
        colocacao = calledPCD;
      } else if (contaEm === 'AMPLA') {
        calledAmpla += 1;
        colocacao = calledAmpla;
      }

      return {
        ...item,
        __contaEm: contaEm,
        __colocacao: colocacao,
      };
    });
  }, [turmaApfOrdenada, apfCandidatesByInscricao, classifyApfT1Bucket]);

  const apfT1ReferenciaSimulada = useMemo(() => {
    const base = (candidatesByCargo['Agente de Polícia Federal'] || []).map((c: any) => ({ ...c }));
    return orderByAlternancia(base as any[]);
  }, [candidatesByCargo]);

  // Formar turmas sequencialmente
  const turmasFormadas = useMemo((): TurmaFormada[] => {
    const resultado: TurmaFormada[] = [];
    const candidatosUsados = new Set<number>();
    // Guarda a turma imediatamente anterior por cargo para calcular compensação na próxima.
    const ultimaTurmaPorCargo = Object.fromEntries(
      CARGOS_DISPONIVEIS.map((c) => [c, [] as Candidate[]])
    ) as Record<Cargo, Candidate[]>;
    const chamadasAcumuladasPorCargo = Object.fromEntries(
      CARGOS_DISPONIVEIS.map((c) => [c, 0])
    ) as Record<Cargo, number>;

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
          const chamadasAnterioresCargo = chamadasAcumuladasPorCargo[cargo] || 0;
          const listarDisponiveisOrdenados = () =>
            orderByAlternancia(
              candidatesByCargo[cargo]
                .filter(c => !candidatosUsados.has(c.id))
                .filter(c => {
                  if (cargo !== 'Agente de Polícia Federal') return true;
                  return !apfExcluidos.has((c.inscricao || '').toString());
                }),
              vagasNecessarias,
              chamadasAnterioresCargo
            );

          let candidatosDisponiveis = listarDisponiveisOrdenados();
          let selecionadosBase = candidatosDisponiveis.slice(0, vagasNecessarias);
          let selecionados = [...selecionadosBase];
          let extrasAplicadosPPP = 0;
          let extrasAplicadosPCD = 0;
          let extrasSolicitadosPPP = 0;
          let extrasSolicitadosPCD = 0;

          if (config.id >= 2) {
            const listaAnterior = ultimaTurmaPorCargo[cargo] || [];
            const compensacao = analyzeComboCompensacaoByNextAmplaCut(
              listaAnterior as any[],
              selecionadosBase as any[],
              chamadasAnterioresCargo
            );
            const idsPPPSet = new Set<number>(
              (compensacao.idsPPP || [])
                .map((id: any) => Number(id))
                .filter((id: number) => Number.isFinite(id))
            );
            const idsPCDSet = new Set<number>(
              (compensacao.idsPCD || [])
                .map((id: any) => Number(id))
                .filter((id: number) => Number.isFinite(id))
            );
            const idsReclassSet = new Set<number>([...idsPPPSet, ...idsPCDSet]);
            let deficitPPP = idsPPPSet.size;
            let deficitPCD = idsPCDSet.size;

            // Regra: se PPP+AMPLA / PCD+AMPLA foi usado em cota e tem nota acima
            // do último AMPLA da próxima turma, ele passa a contar em AMPLA.
            // Em seguida, tenta preencher a vaga de cota na própria turma anterior
            // descendo rk_ppp/rk_pcd.
            if (idsReclassSet.size > 0) {
              const corteNotaAmplaAtual = compensacao.corteNotaAmplaAtual ?? null;
              const flagsCompensacao = (cand: any) =>
                parseModalidadeFlags((cand as any).modalidadeOriginal ?? (cand as any).modalidade ?? '');
              const deveFicarEmAmpla = (cand: any, bucket: 'PPP' | 'PCD') => {
                if (corteNotaAmplaAtual === null) return false;
                const nota = toNotaFinal(cand);
                if (nota === null) return false;
                const flags = flagsCompensacao(cand);
                if (bucket === 'PPP') return !!flags.hasAmpla && !!flags.hasPPP && nota > corteNotaAmplaAtual;
                return !!flags.hasAmpla && !!flags.hasPCD && nota > corteNotaAmplaAtual;
              };

              const turmaAnterior = resultado.find((t) => t.config.id === config.id - 1);
              const anteriorOriginal = (turmaAnterior?.porCargo[cargo] || ultimaTurmaPorCargo[cargo] || [])
                .map((cand: any) => ({ ...(cand as any) })) as Candidate[];

              if (anteriorOriginal.length > 0) {
                const idxTargetsPPP = anteriorOriginal
                  .map((cand: any, idx: number) =>
                    idsPPPSet.has(Number((cand as any)?.id)) ? idx : -1
                  )
                  .filter((idx: number) => idx >= 0);
                const idxTargetsPCD = anteriorOriginal
                  .map((cand: any, idx: number) =>
                    idsPCDSet.has(Number((cand as any)?.id)) ? idx : -1
                  )
                  .filter((idx: number) => idx >= 0);

                let anteriorAjustada = anteriorOriginal.map((cand: any) => {
                  const idNum = Number((cand as any)?.id);
                  if (!idsReclassSet.has(idNum)) return cand as Candidate;
                  return {
                    ...(cand as any),
                    __slot: 'AMPLA',
                    __slotCompensacaoOrigem: 'AMPLA',
                    __reclassificadoCompensacao: true,
                  } as Candidate;
                });

                const idsAnteriorOrig = new Set<number>(
                  anteriorOriginal
                    .map((cand: any) => Number((cand as any)?.id))
                    .filter((id: number) => Number.isFinite(id))
                );
                const idsPoolReservados = new Set<number>();
                const poolGlobal = [...candidatesByCargo[cargo]]
                  .filter((cand: any) => !candidatosUsados.has(cand.id))
                  .filter((cand: any) => !idsAnteriorOrig.has(Number((cand as any)?.id)))
                  .filter((cand: any) => {
                    if (cargo !== 'Agente de Polícia Federal') return true;
                    return !apfExcluidos.has((cand.inscricao || '').toString());
                  });

                const pickReposicoes = (bucket: 'PPP' | 'PCD', needed: number) => {
                  if (needed <= 0) return [] as Candidate[];
                  const rankGetter = bucket === 'PPP' ? getRankPPP : getRankPCD;
                  const picked = poolGlobal
                    .filter((cand: any) => !idsPoolReservados.has(Number((cand as any)?.id)))
                    .filter((cand: any) => rankGetter(cand) !== null)
                    .filter((cand: any) => !deveFicarEmAmpla(cand, bucket))
                    .sort((a: any, b: any) => {
                      const ra = rankGetter(a) ?? Number.MAX_SAFE_INTEGER;
                      const rb = rankGetter(b) ?? Number.MAX_SAFE_INTEGER;
                      if (ra !== rb) return ra - rb;
                      return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
                    })
                    .slice(0, needed)
                    .map((cand: any) => ({ ...(cand as any) }) as Candidate);
                  picked.forEach((cand: any) => idsPoolReservados.add(Number((cand as any)?.id)));
                  return picked;
                };

                const repsPCD = pickReposicoes('PCD', idxTargetsPCD.length);
                const repsPPP = pickReposicoes('PPP', idxTargetsPPP.length);
                const idsRemovidosAnterior = new Set<number>();
                const idsAdicionadosAnterior = new Set<number>();
                const swapUsado = new Set<number>();

                const applyBucket = (
                  bucket: 'PPP' | 'PCD',
                  targetIdxs: number[],
                  reposicoes: Candidate[]
                ) => {
                  let aplicados = 0;
                  const targets = [...targetIdxs].sort((a, b) => a - b);
                  for (let t = 0; t < targets.length; t++) {
                    const targetIdx = targets[t];
                    const reposicao = reposicoes[aplicados];
                    if (!reposicao) break;

                    let swapIdx = -1;
                    for (let i = anteriorAjustada.length - 1; i >= 0; i--) {
                      if (i === targetIdx) continue;
                      if (swapUsado.has(i)) continue;
                      const candSwap = anteriorAjustada[i] as any;
                      if (getSlotLabel(candSwap) !== 'AMPLA') continue;
                      const swapId = Number((candSwap as any)?.id);
                      if (idsReclassSet.has(swapId)) continue;
                      swapIdx = i;
                      break;
                    }
                    if (swapIdx < 0) break;

                    const candReclass = anteriorAjustada[targetIdx] as any;
                    const candSai = anteriorAjustada[swapIdx] as any;
                    const reposicaoId = Number((reposicao as any)?.id);
                    const saidaId = Number((candSai as any)?.id);

                    anteriorAjustada[targetIdx] = {
                      ...(reposicao as any),
                      __slot: bucket,
                      __slotCompensacaoOrigem: bucket,
                    } as Candidate;
                    anteriorAjustada[swapIdx] = {
                      ...(candReclass as any),
                      __slot: 'AMPLA',
                      __slotCompensacaoOrigem: 'AMPLA',
                      __reclassificadoCompensacao: true,
                    } as Candidate;

                    if (Number.isFinite(reposicaoId)) idsAdicionadosAnterior.add(reposicaoId);
                    if (Number.isFinite(saidaId)) idsRemovidosAnterior.add(saidaId);
                    swapUsado.add(swapIdx);
                    aplicados += 1;
                  }
                  return aplicados;
                };

                const aplicadosPCD = applyBucket('PCD', idxTargetsPCD, repsPCD);
                const aplicadosPPP = applyBucket('PPP', idxTargetsPPP, repsPPP);
                deficitPCD = Math.max(0, idxTargetsPCD.length - aplicadosPCD);
                deficitPPP = Math.max(0, idxTargetsPPP.length - aplicadosPPP);

                // Atualiza candidatos usados: os reposicionados para a turma anterior
                // passam a ser usados; os ampla removidos voltam para o pool.
                idsAdicionadosAnterior.forEach((id) => candidatosUsados.add(id));
                idsRemovidosAnterior.forEach((id) => candidatosUsados.delete(id));

                if (turmaAnterior) {
                  const oldCargoList = turmaAnterior.porCargo[cargo] || [];
                  const oldCargoIds = new Set<number>(
                    oldCargoList
                      .map((cand: any) => Number((cand as any)?.id))
                      .filter((id: number) => Number.isFinite(id))
                  );
                  turmaAnterior.porCargo[cargo] = anteriorAjustada.map((cand: any) => ({ ...(cand as any) }));
                  const filaAtualizada = [...turmaAnterior.porCargo[cargo]];
                  turmaAnterior.candidatos = (turmaAnterior.candidatos || []).map((cand: any) => {
                    const idNum = Number((cand as any)?.id);
                    if (!oldCargoIds.has(idNum)) return cand as Candidate;
                    const next = filaAtualizada.shift();
                    return (next ? { ...(next as any) } : cand) as Candidate;
                  });
                  if (filaAtualizada.length > 0) {
                    turmaAnterior.candidatos.push(
                      ...filaAtualizada.map((cand: any) => ({ ...(cand as any) } as Candidate))
                    );
                  }
                }
                ultimaTurmaPorCargo[cargo] = anteriorAjustada.map((cand: any) => ({ ...(cand as any) }));

                // Recalcula base da turma atual após mexer no pool (desceu ranking da anterior).
                candidatosDisponiveis = listarDisponiveisOrdenados();
                selecionadosBase = candidatosDisponiveis.slice(0, vagasNecessarias);
                selecionados = [...selecionadosBase];
              }
            }

            // Só compensa na turma atual o que não conseguiu repor na própria turma anterior.
            extrasSolicitadosPPP += Math.max(0, deficitPPP);
            extrasSolicitadosPCD += Math.max(0, deficitPCD);
          }

          if (extrasSolicitadosPPP > 0 || extrasSolicitadosPCD > 0) {
            // Compensação substitui vagas de AMPLA em-place (mesma posição da turma),
            // preservando a ordem de chamada acumulada e evitando deslocar slots já definidos.
            const posGlobalOf = (idx0: number) => chamadasAnterioresCargo + idx0 + 1;
            const isStructuralSlot = (idx0: number) => {
              const pos = posGlobalOf(idx0);
              return isPPPSlotPos(pos) || isPCDSlotPos(pos);
            };
            const lastStructuralIdx = (() => {
              for (let i = selecionadosBase.length - 1; i >= 0; i--) {
                if (isStructuralSlot(i)) return i;
              }
              return -1;
            })();

            const tailAfterStructural: number[] = [];
            for (let i = selecionadosBase.length - 1; i > lastStructuralIdx; i--) {
              if (getSlotLabel(selecionadosBase[i] as any) === 'AMPLA') tailAfterStructural.push(i);
            }

            // Em turmas curtas onde o último slot estrutural é o último candidato (ex.: 5º PCD),
            // permite substituir apenas o bloco AMPLA imediatamente anterior ao último estrutural.
            const tailBeforeLastStructural: number[] = [];
            if (tailAfterStructural.length === 0 && lastStructuralIdx > 0) {
              for (let i = lastStructuralIdx - 1; i >= 0; i--) {
                if (getSlotLabel(selecionadosBase[i] as any) !== 'AMPLA') break;
                tailBeforeLastStructural.push(i);
              }
            }

            let replaceableAmplaIdxDesc =
              tailAfterStructural.length > 0 ? tailAfterStructural : tailBeforeLastStructural;

            // Se o bloco preferencial não comportar toda a compensação, amplia a busca
            // para qualquer AMPLA da turma (do fim para o início), garantindo que
            // a sequência de cotas seja preenchida com o próximo rk_ppp/rk_pcd.
            const demandaTotalExtras = extrasSolicitadosPPP + extrasSolicitadosPCD;
            if (replaceableAmplaIdxDesc.length < demandaTotalExtras) {
              const jaIncluidos = new Set<number>(replaceableAmplaIdxDesc);
              for (let i = selecionadosBase.length - 1; i >= 0; i--) {
                if (jaIncluidos.has(i)) continue;
                if (getSlotLabel(selecionadosBase[i] as any) !== 'AMPLA') continue;
                replaceableAmplaIdxDesc.push(i);
                jaIncluidos.add(i);
                if (replaceableAmplaIdxDesc.length >= demandaTotalExtras) break;
              }
            }
            const capacidadeSubstituicao = replaceableAmplaIdxDesc.length;

            let alvoExtraPPP = extrasSolicitadosPPP;
            let alvoExtraPCD = extrasSolicitadosPCD;
            const excessoExtras = alvoExtraPPP + alvoExtraPCD - capacidadeSubstituicao;
            if (excessoExtras > 0) {
              let restante = excessoExtras;
              while (restante > 0 && (alvoExtraPPP > 0 || alvoExtraPCD > 0)) {
                if (alvoExtraPCD > alvoExtraPPP && alvoExtraPCD > 0) {
                  alvoExtraPCD -= 1;
                } else if (alvoExtraPPP > 0) {
                  alvoExtraPPP -= 1;
                } else if (alvoExtraPCD > 0) {
                  alvoExtraPCD -= 1;
                }
                restante -= 1;
              }
            }

            const idsJaSelecionados = new Set(selecionadosBase.map((c) => c.id));
            const extrasBase = candidatesByCargo[cargo].filter((c: any) => {
              if (candidatosUsados.has(c.id)) return false;
              if (idsJaSelecionados.has(c.id)) return false;
              if (cargo === 'Agente de Polícia Federal' && apfExcluidos.has((c.inscricao || '').toString())) return false;
              return true;
            });

            const rankVal = (v: any) => {
              const rank = toValidRank(v);
              return rank === null ? Number.MAX_SAFE_INTEGER : rank;
            };

            const rankPPP = (c: any) =>
              pickFirstValidRank(c?.rk_ppp, c?.classificacaoPPP, c?.classificacao_ppp);
            const rankPCD = (c: any) =>
              pickFirstValidRank(c?.rk_pcd, c?.classificacaoPCD, c?.classificacao_pcd);

            const sortByCota = (bucket: 'PPP' | 'PCD') =>
              [...extrasBase].sort((a: any, b: any) => {
                const av = rankVal(bucket === 'PPP' ? rankPPP(a) : rankPCD(a));
                const bv = rankVal(bucket === 'PPP' ? rankPPP(b) : rankPCD(b));
                if (av !== bv) return av - bv;
                return String(a.inscricao || '').localeCompare(String(b.inscricao || ''));
              });

            const pcdOrdenados = sortByCota('PCD').filter((c: any) => {
              const flags =
                (c as any)?.__modCat ??
                parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');
              return !!flags.hasPCD && rankPCD(c) !== null;
            });
            const extrasPCD = pcdOrdenados
              .slice(0, alvoExtraPCD)
              .map((c: any) => ({ ...c, __slot: 'PCD', __extraCompensacao: true } as Candidate));

            const idsExtrasPCD = new Set(extrasPCD.map((c) => c.id));
            const pppOrdenados = sortByCota('PPP')
              .filter((c: any) => !idsExtrasPCD.has(c.id))
              .filter((c: any) => {
                const flags =
                  (c as any)?.__modCat ??
                  parseModalidadeFlags((c as any).modalidadeOriginal ?? (c as any).modalidade ?? '');
                return !!flags.hasPPP && rankPPP(c) !== null;
              });
            const extrasPPP = pppOrdenados
              .slice(0, alvoExtraPPP)
              .map((c: any) => ({ ...c, __slot: 'PPP', __extraCompensacao: true } as Candidate));

            const totalExtras = extrasPPP.length + extrasPCD.length;
            if (totalExtras > 0) {
              const baseAjustados = [...selecionadosBase];
              // `replaceableAmplaIdxDesc` é montado em ordem decrescente (fim -> início).
              // Para preservar a ordem da chamada, aplicamos as substituições
              // do menor índice para o maior.
              const idxSubstituicao = replaceableAmplaIdxDesc
                .slice(0, totalExtras)
                .sort((a, b) => a - b);
              const extrasOrdenados = [...extrasPPP, ...extrasPCD];
              idxSubstituicao.forEach((idx, pos) => {
                const extra = extrasOrdenados[pos];
                if (extra) baseAjustados[idx] = extra;
              });
              // Turma permanece com o mesmo tamanho e com as mesmas posições da chamada.
              selecionados = baseAjustados;
              extrasAplicadosPPP = extrasPPP.length;
              extrasAplicadosPCD = extrasPCD.length;
            }
          }

          // Rebalanceia a turma para respeitar o teto de cotas:
          // padrão da turma (proporção) + compensações aplicadas.
          // Isso evita "estouro" de PPP/PCD por fallback e recompõe com rk_ac.
          const alvoPPP =
            quotaDelta(desiredPPPAt, chamadasAnterioresCargo, vagasNecessarias) + extrasAplicadosPPP;
          const alvoPCD =
            quotaDelta(desiredPCDAt, chamadasAnterioresCargo, vagasNecessarias) + extrasAplicadosPCD;
          const idsSelecionados = new Set<number>(selecionados.map((c) => c.id));
          const amplaReposicaoPool = [...candidatesByCargo[cargo]]
            .filter((c: any) => !candidatosUsados.has(c.id))
            .filter((c: any) => !idsSelecionados.has(c.id))
            .filter((c: any) => {
              if (cargo !== 'Agente de Polícia Federal') return true;
              return !apfExcluidos.has((c.inscricao || '').toString());
            })
            .filter((c: any) => getRankAc(c) !== null)
            .sort((a: any, b: any) => {
              const ra = getRankAc(a) ?? Number.MAX_SAFE_INTEGER;
              const rb = getRankAc(b) ?? Number.MAX_SAFE_INTEGER;
              if (ra !== rb) return ra - rb;
              return String(a.inscricao || '').localeCompare(String(b.inscricao || ''));
            });

          const hasAmplaElegivel = (cand: any) => {
            const flags =
              (cand as any)?.__modCat ??
              parseModalidadeFlags((cand as any).modalidadeOriginal ?? (cand as any).modalidade ?? '');
            return !!flags.hasAmpla && getRankAc(cand) !== null;
          };

          const pickAmplaReposicao = () => {
            while (amplaReposicaoPool.length) {
              const cand = amplaReposicaoPool.shift() as Candidate;
              if (idsSelecionados.has(cand.id)) continue;
              if (candidatosUsados.has(cand.id)) continue;
              if (
                cargo === 'Agente de Polícia Federal' &&
                apfExcluidos.has((cand.inscricao || '').toString())
              ) {
                continue;
              }
              idsSelecionados.add(cand.id);
              return { ...(cand as any), __slot: 'AMPLA' } as Candidate;
            }
            return null;
          };

          const rebalanceBucket = (bucket: 'PPP' | 'PCD', limite: number) => {
            const getCount = () => selecionados.filter((c: any) => getSlotLabel(c) === bucket).length;

            while (getCount() > limite) {
              // Primeiro tenta só reclassificar concomitante para AMPLA.
              let idx = -1;
              for (let i = selecionados.length - 1; i >= 0; i--) {
                const cand: any = selecionados[i];
                if (getSlotLabel(cand) !== bucket) continue;
                if ((cand as any).__extraCompensacao) continue;
                if (hasAmplaElegivel(cand)) {
                  idx = i;
                  break;
                }
              }
              if (idx < 0) {
                for (let i = selecionados.length - 1; i >= 0; i--) {
                  const cand: any = selecionados[i];
                  if (getSlotLabel(cand) !== bucket) continue;
                  if (hasAmplaElegivel(cand)) {
                    idx = i;
                    break;
                  }
                }
              }
              if (idx >= 0) {
                selecionados[idx] = {
                  ...(selecionados[idx] as any),
                  __slot: 'AMPLA',
                } as Candidate;
                continue;
              }

              // Se não houver concomitante convertível, remove excesso da cota e repõe por rk_ac.
              let removeIdx = -1;
              for (let i = selecionados.length - 1; i >= 0; i--) {
                const cand: any = selecionados[i];
                if (getSlotLabel(cand) !== bucket) continue;
                if ((cand as any).__extraCompensacao) continue;
                removeIdx = i;
                break;
              }
              if (removeIdx < 0) {
                for (let i = selecionados.length - 1; i >= 0; i--) {
                  const cand: any = selecionados[i];
                  if (getSlotLabel(cand) !== bucket) continue;
                  removeIdx = i;
                  break;
                }
              }
              if (removeIdx < 0) break;

              const removido = selecionados[removeIdx] as Candidate;
              idsSelecionados.delete(removido.id);
              const reposicao = pickAmplaReposicao();
              if (reposicao) {
                // Reposição em-place para não deslocar a ordem de chamada.
                selecionados[removeIdx] = reposicao;
              } else if (hasAmplaElegivel(removido as any)) {
                // Sem reposição externa, pelo menos evita manter o excesso em cota.
                // Também mantém a posição original na turma.
                selecionados[removeIdx] = { ...(removido as any), __slot: 'AMPLA' } as Candidate;
                idsSelecionados.add(removido.id);
              } else {
                // Último fallback: mantém para não reduzir o tamanho da turma.
                selecionados[removeIdx] = removido;
                idsSelecionados.add(removido.id);
                break;
              }
            }
          };

          rebalanceBucket('PPP', alvoPPP);
          rebalanceBucket('PCD', alvoPCD);

          // Garante ordem crescente de ranking dentro de cada bucket de chamada.
          // Isso evita saltos/inversões (ex.: rk 14 antes de rk 11) quando há
          // substituições por compensação perto do fim da turma.
          const normalizeBucketOrder = (
            bucket: 'PPP' | 'PCD',
            rankGetter: (cand: any) => number | null
          ) => {
            const idxs: number[] = [];
            const bucketCandidates: Candidate[] = [];
            for (let i = 0; i < selecionados.length; i++) {
              const cand = selecionados[i] as any;
              if (getSlotLabel(cand) !== bucket) continue;
              idxs.push(i);
              bucketCandidates.push(cand as Candidate);
            }
            if (idxs.length <= 1) return;

            bucketCandidates.sort((a: any, b: any) => {
              const ra = rankGetter(a) ?? Number.MAX_SAFE_INTEGER;
              const rb = rankGetter(b) ?? Number.MAX_SAFE_INTEGER;
              if (ra !== rb) return ra - rb;
              return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
            });

            idxs.forEach((idx, pos) => {
              selecionados[idx] = bucketCandidates[pos] as Candidate;
            });
          };

          normalizeBucketOrder('PPP', getRankPPP);
          normalizeBucketOrder('PCD', getRankPCD);

          // Congela o bucket efetivo desta turma para cálculo de compensação da próxima.
          // Mesmo que depois exista reclassificação visual para AMPLA, este campo preserva
          // a origem de uso em cota que gerou a compensação.
          selecionados = selecionados.map((cand: any) => {
            const origem = (cand as any)?.__slotCompensacaoOrigem;
            const origemValida =
              origem === 'PPP' || origem === 'PCD' || origem === 'AMPLA';
            return {
              ...(cand as any),
              __slotCompensacaoOrigem: origemValida ? origem : getSlotLabel(cand),
            } as Candidate;
          });

          selecionados.forEach(c => {
            candidatosUsados.add(c.id);
            turma.candidatos.push(c);
          });
          
          turma.porCargo[cargo] = selecionados;
          ultimaTurmaPorCargo[cargo] = selecionados.map((c) => ({ ...(c as any) }));
          chamadasAcumuladasPorCargo[cargo] = chamadasAnterioresCargo + selecionados.length;
        } else {
          turma.porCargo[cargo] = [];
          ultimaTurmaPorCargo[cargo] = [];
        }
      });

      resultado.push(turma);
    });

    return resultado;
  }, [turmasConfig, candidatesByCargo, apfExcluidos]);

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

  // Contador por turma: quantos concomitantes (PPP+AMPLA / PCD+AMPLA) usados em cota
  // teriam nota maior que o último AMPLA da turma seguinte.
  const reversaoPotencialPorTurma = useMemo(() => {
    const out: Record<number, { ppp: number; pcd: number; total: number }> = {};
    const ordered = [...turmasFormadas].sort((a, b) => a.config.id - b.config.id);

    ordered.forEach((turma, idx) => {
      const proxima = ordered[idx + 1];
      let ppp = 0;
      let pcd = 0;

      if (proxima) {
        CARGOS_DISPONIVEIS.forEach((cargo) => {
          const atual = turma.porCargo[cargo] || [];
          const prox = proxima.porCargo[cargo] || [];

          let corteAmplaProxima: number | null = null;
          prox.forEach((cand: any) => {
            if (getSlotLabel(cand) !== 'AMPLA') return;
            if (Number(cand?.subjudice ?? 0) === 1) return;
            const nota = toNotaFinal(cand);
            if (nota === null) return;
            if (corteAmplaProxima === null || nota < corteAmplaProxima) corteAmplaProxima = nota;
          });

          if (corteAmplaProxima === null) return;

          atual.forEach((cand: any) => {
            if (Number(cand?.subjudice ?? 0) === 1) return;
            const slot = getSlotLabel(cand);
            if (slot !== 'PPP' && slot !== 'PCD') return;

            const flags = parseModalidadeFlags(cand?.modalidadeOriginal ?? cand?.modalidade ?? '');
            const nota = toNotaFinal(cand);
            if (nota === null || nota <= corteAmplaProxima) return;

            if (slot === 'PPP' && flags.hasAmpla && flags.hasPPP) ppp += 1;
            if (slot === 'PCD' && flags.hasAmpla && flags.hasPCD) pcd += 1;
          });
        });
      }

      out[turma.config.id] = { ppp, pcd, total: ppp + pcd };
    });

    return out;
  }, [turmasFormadas]);

  // Paginação da T1
  useEffect(() => {
    setT1Page(1);
  }, [turmaApfOrdenada, t1PageSize]);

  const filteredTurmaApf = useMemo(() => {
    const term = t1Search.trim().toLowerCase();
    if (!term) return apfT1Rows || [];
    return (apfT1Rows || []).filter((c: any) => {
      const nome = (c.nome || '').toLowerCase();
      const insc = (c.inscricao || '').toString();
      return nome.includes(term) || insc.includes(term);
    });
  }, [apfT1Rows, t1Search]);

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

      const rows = (apfT1Rows || [])
        .map((cand: any) => {
          const mod = ((cand.modalidade_classificacao ?? cand.modalidade) || '').toString();
          const bucket = cand.__contaEm || (cand.subjudice ? 'SJ' : classifyApfT1Bucket(cand));
          const colocacao = cand.__colocacao;
          return `
            <tr>
              <td>${escapeHtml(colocacao !== null && colocacao !== undefined ? `${colocacao}º` : '--')}</td>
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
              <th>Colocacao</th>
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
      const posicaoTurmaById = new Map<number, number>();
      ordered.forEach((cand: any, idx) => {
        const idNum = Number(cand?.id);
        if (Number.isFinite(idNum)) posicaoTurmaById.set(idNum, idx + 1);
      });
      const sorted = ordered
        .map((c, idx) => ({ c, idx }))
        .sort((a, b) => {
          const dir = sort.dir === 'asc' ? 1 : -1;
          const val = (field: typeof sort.field, obj: typeof a) => {
            switch (field) {
              case 'pos':
                return posicaoTurmaById.get(Number((obj.c as any).id)) ?? Number.MAX_SAFE_INTEGER;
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
      const reversao = reversaoPotencialPorTurma[turmaId] || { ppp: 0, pcd: 0, total: 0 };

      const rows = sorted
        .map((candidate) => {
          const modalidadeLabel = getModalidadeOriginalLabel(candidate);
          const contaEm = getSlotLabel(candidate);
          const colocacao = getClassificacaoBySlot(candidate);
          const colocacaoTurma = posicaoTurmaById.get(Number((candidate as any).id));
          return `
            <tr>
              <td>${escapeHtml(colocacao !== undefined ? `${colocacao}º` : '--')}</td>
              <td>${escapeHtml(colocacaoTurma ? `${colocacaoTurma}º` : '--')}</td>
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
        <p><strong>Contador próxima turma</strong> - PPP+AMPLA em PPP: ${reversao.ppp} | PCD+AMPLA em PCD: ${reversao.pcd}</p>
        ${selectedCargoBlocks ? `<ul>${selectedCargoBlocks}</ul>` : ''}
        <table>
          <thead>
            <tr>
              <th>Colocacao</th>
              <th>Colocacao Turma</th>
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
                          <th className="px-2 py-1 text-left font-semibold text-yellow-400">Colocação</th>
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
                          const bucket = cand.__contaEm || (cand.subjudice ? 'SJ' : classifyApfT1Bucket(cand));
                          const colocacao = cand.__colocacao;
                          return (
                            <tr key={`${cand.inscricao}-${cand.posicao}`} className="hover:bg-yellow-400/5 transition-colors">
                              <td className="px-2 py-1 text-yellow-300 font-semibold">
                                {colocacao !== null && colocacao !== undefined ? `${colocacao}º` : '--'}
                              </td>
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
          const reversao = reversaoPotencialPorTurma[turma.config.id] || { ppp: 0, pcd: 0, total: 0 };
          const term = search.trim().toLowerCase();
          // Fonte única da tabela (e dos totalizadores por cargo): garante que os cards contem
          // exatamente o que está sendo exibido na tabela.
          // Usa a seleção original da turma (slots já calculados por cargo).
          // Realternar a lista inteira mistura cargos e sobrescreve `__slot`.
          const tabelaFonte = [...(turma.candidatos || [])];
          const posicaoTurmaById = new Map<number, number>();
          tabelaFonte.forEach((cand: any, idx) => {
            const idNum = Number(cand?.id);
            if (Number.isFinite(idNum)) posicaoTurmaById.set(idNum, idx + 1);
          });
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
                    return posicaoTurmaById.get(Number((obj.c as any).id)) ?? Number.MAX_SAFE_INTEGER;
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
              <div className="text-xs text-amber-300 mb-3">
                Contador próxima turma — PPP+AMPLA em PPP: {reversao.ppp} | PCD+AMPLA em PCD: {reversao.pcd}
              </div>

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
                          { key: 'posTurma', label: 'Colocação Turma', align: 'text-left' },
                          { key: 'inscricao', label: 'Inscrição', align: 'text-left' },
                          { key: 'nome', label: 'Nome', align: 'text-left' },
                          { key: 'nota', label: 'Nota Final', align: 'text-right' },
                          { key: 'cargo', label: 'Cargo', align: 'text-left' },
                          { key: 'modalidade', label: 'Modalidade', align: 'text-center' },
                          { key: 'contaem', label: 'Conta em', align: 'text-center' },
                        ].map((col) => {
                          const sortable = col.key !== 'contaem' && col.key !== 'posTurma';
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
                      {paged.map((candidate) => (
                        <tr 
                          key={candidate.id}
                          className="hover:bg-yellow-400/5 transition-colors"
                        >
                          <td className="px-2 py-1 text-yellow-300 font-semibold">
                            {(() => {
                              const colocacao = getClassificacaoBySlot(candidate);
                              return colocacao !== null ? `${colocacao}º` : '--';
                            })()}
                          </td>
                          <td className="px-2 py-1 text-yellow-300 font-semibold">
                            {(() => {
                              const colocacaoTurma = posicaoTurmaById.get(Number((candidate as any).id));
                              return colocacaoTurma ? `${colocacaoTurma}º` : '--';
                            })()}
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
