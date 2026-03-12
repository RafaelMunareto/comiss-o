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

  let s = String(v).trim();
  if (!s) return null;

  // remove símbolos comuns: "º", "°", "#", etc
  s = s.replace(/[^\d.,-]/g, '');

  // se tiver os dois (1.234,56) ou (1,234.56) -> remove separador de milhar
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    // assume que o ÚLTIMO separador é decimal
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    const decIsComma = lastComma > lastDot;

    if (decIsComma) {
      // 1.234,56 -> remove pontos e troca vírgula por ponto
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56 -> remove vírgulas
      s = s.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // "52,0" -> decimal com vírgula
    s = s.replace(',', '.');
  }

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return null;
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

const fillMissingWithAmpla = (
  selecionados: Candidate[],
  poolBase: Candidate[],
  vagasNecessarias: number,
  chamadasAntesAtual: number = 0
): Candidate[] => {
  const out = [...(selecionados || [])];

  if (out.length >= vagasNecessarias) return out.slice(0, vagasNecessarias);

  const usedIds = new Set<number>(
    out.map((c: any) => Number((c as any)?.id)).filter((id) => Number.isFinite(id))
  );

  const flagsOf = (c: any) =>
    c.__modCat ?? c.__modalidadeParsed ?? parseModalidadeFlags(c?.modalidadeOriginal ?? c?.modalidade ?? '');

  const amplaPool = (poolBase || [])
    .filter((c: any) => !usedIds.has(Number(c?.id)))
    .filter((c: any) => {
      const f = flagsOf(c);
      return !!f.hasAmpla || (!f.hasPPP && !f.hasPCD);
    })
    .sort((a: any, b: any) => {
      const ra = getRankAc(a);
      const rb = getRankAc(b);
      
      // quem tem rk_ac vem antes
      const aHas = ra !== null;
      const bHas = rb !== null;
      if (aHas !== bHas) return aHas ? -1 : 1;

      // menor rk_ac primeiro
      if (aHas && bHas && ra !== rb) return ra! - rb!;

      // fallback por nota desc
      const na = Number(a?.nota_total ?? a?.notaTotal ?? -Infinity);
      const nb = Number(b?.nota_total ?? b?.notaTotal ?? -Infinity);
      if (na !== nb) return nb - na;

      return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
    });

  while (out.length < vagasNecessarias && amplaPool.length) {
    const next = amplaPool.shift() as any;
    if (!next) break;
    const id = Number(next?.id);
    if (!Number.isFinite(id) || usedIds.has(id)) continue;

    usedIds.add(id);
    out.push({
      ...(next as any),
      __slot: 'AMPLA',
      __slotCompensacaoOrigem: 'AMPLA',
    } as Candidate);
  }

  if (out.length < vagasNecessarias) {
    const missing = vagasNecessarias - out.length;
    const remainingIds = new Set<number>(
      out.map((c: any) => Number((c as any)?.id)).filter((id) => Number.isFinite(id))
    );
    const remainingPool = (poolBase || []).filter((c: any) => {
      const id = Number((c as any)?.id);
      return Number.isFinite(id) && !remainingIds.has(id);
    });

    if (missing > 0 && remainingPool.length > 0) {
      const complemento = orderByAlternancia(
        remainingPool,
        missing,
        Math.max(0, chamadasAntesAtual) + out.length
      ).slice(0, missing);

      complemento.forEach((cand: any) => {
        const id = Number(cand?.id);
        if (!Number.isFinite(id) || remainingIds.has(id)) return;
        remainingIds.add(id);
        out.push({
          ...(cand as any),
          __slotCompensacaoOrigem: (cand as any).__slotCompensacaoOrigem ?? getSlotLabel(cand),
        } as Candidate);
      });
    }
  }

  return out.slice(0, vagasNecessarias);
};

const rebalancePrimeiraTurmaQuotaOverflowToAmpla = (
  selecionados: Candidate[],
  poolBase: Candidate[],
  chamadasAntesAtual: number
): Candidate[] => {
  const out = [...(selecionados || [])];
  const totalAtual = out.filter((c: any) => Number(c?.subjudice ?? 0) !== 1).length;
  if (totalAtual === 0) return out;

  const startOffsetAtual = Math.max(0, chamadasAntesAtual);
  const nominalPPPCount = quotaDelta(desiredPPPAt, startOffsetAtual, totalAtual);
  const nominalPCDCount = quotaDelta(desiredPCDAt, startOffsetAtual, totalAtual);
  const availablePPP = (poolBase || []).filter((c: any) => getRankPPP(c) !== null).length;
  const availablePCD = (poolBase || []).filter((c: any) => getRankPCD(c) !== null).length;
  const targetPPP = Math.min(nominalPPPCount, availablePPP);
  const targetPCD = Math.min(nominalPCDCount, availablePCD);
  const targetAmpla = Math.max(0, totalAtual - targetPPP - targetPCD);

  const countBySlot = (bucket: 'AMPLA' | 'PPP' | 'PCD') =>
    out.filter((c: any) => getSlotLabel(c) === bucket).length;

  let needAmpla = targetAmpla - countBySlot('AMPLA');
  const overflowPPP = Math.max(0, countBySlot('PPP') - targetPPP);
  const overflowPCD = Math.max(0, countBySlot('PCD') - targetPCD);
  if (needAmpla <= 0 || (overflowPPP === 0 && overflowPCD === 0)) return out;

  const usedIds = new Set<number>(
    out.map((c: any) => Number((c as any)?.id)).filter((id) => Number.isFinite(id))
  );

  const flagsOf = (c: any) =>
    c.__modCat ?? c.__modalidadeParsed ?? parseModalidadeFlags(c?.modalidadeOriginal ?? c?.modalidade ?? '');

  const amplaPool = (poolBase || [])
    .filter((c: any) => !usedIds.has(Number((c as any)?.id)))
    .filter((c: any) => {
      const flags = flagsOf(c);
      return !!flags.hasAmpla || (!flags.hasPPP && !flags.hasPCD);
    })
    .sort((a: any, b: any) => {
      const ra = getRankAc(a);
      const rb = getRankAc(b);
      const aHas = ra !== null;
      const bHas = rb !== null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas && ra !== rb) return ra! - rb!;

      const na = Number(a?.nota_total ?? a?.notaTotal ?? -Infinity);
      const nb = Number(b?.nota_total ?? b?.notaTotal ?? -Infinity);
      if (na !== nb) return nb - na;

      return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
    });

  if (amplaPool.length === 0) return out;

  const overflowIdxs = (
    bucket: 'PPP' | 'PCD',
    overflow: number,
    rankGetter: (cand: any) => number | null
  ) =>
    out
      .map((cand: any, idx: number) => ({ cand, idx }))
      .filter(({ cand }) => getSlotLabel(cand) === bucket)
      .sort((a, b) => {
        const ra = rankGetter(a.cand) ?? Number.MAX_SAFE_INTEGER;
        const rb = rankGetter(b.cand) ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return rb - ra;
        return String(b.cand?.inscricao || '').localeCompare(String(a.cand?.inscricao || ''));
      })
      .slice(0, overflow)
      .map(({ idx }) => idx);

  const idxsToReplace = [
    ...overflowIdxs('PPP', overflowPPP, getRankPPP),
    ...overflowIdxs('PCD', overflowPCD, getRankPCD),
  ];

  for (const idx of idxsToReplace) {
    if (needAmpla <= 0) break;
    const next = amplaPool.shift() as any;
    if (!next) break;

    out[idx] = {
      ...(next as any),
      __slot: 'AMPLA',
      __slotCompensacaoOrigem: 'AMPLA',
    } as Candidate;
    needAmpla -= 1;
  }

  return out;
};

const normalizeSelectionBySlotRanking = (list: Candidate[]): Candidate[] => {
  const out = [...(list || [])];
  const normalizeBucket = (
    bucket: 'AMPLA' | 'PPP' | 'PCD',
    rankGetter: (cand: any) => number | null
  ) => {
    const idxs: number[] = [];
    const bucketCandidates: Candidate[] = [];
    for (let i = 0; i < out.length; i++) {
      const cand = out[i] as any;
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
      out[idx] = bucketCandidates[pos] as Candidate;
    });
  };

  normalizeBucket('AMPLA', getRankAc);
  normalizeBucket('PPP', getRankPPP);
  normalizeBucket('PCD', getRankPCD);
  return out;
};

// Regra específica da 1ª turma simulada (T2):
// se candidato concomitante (PPP+AMPLA / PCD+AMPLA) estiver em vaga de cota
// e tiver nota acima do corte do último AMPLA da própria turma,
// ele passa a contar em AMPLA e a vaga de cota desce para o próximo rk_ppp/rk_pcd.
const applyPrimeiraTurmaDualAsAmplaByCut = (
  listaAtualBase: Candidate[],
  poolDisponivel: Candidate[],
  chamadasAntesAtual: number
): Candidate[] => {
  const atualBase = (listaAtualBase || []).map((c: any) => ({ ...(c as any) })) as Candidate[];
  if (atualBase.length === 0) return atualBase;

  const totalAtual = atualBase.filter((c: any) => Number(c?.subjudice ?? 0) !== 1).length;
  if (totalAtual === 0) return atualBase;

  const startOffsetAtual = Math.max(0, chamadasAntesAtual);
  const nominalPPPCount = quotaDelta(desiredPPPAt, startOffsetAtual, totalAtual);
  const nominalPCDCount = quotaDelta(desiredPCDAt, startOffsetAtual, totalAtual);
  const nominalAmplaCount = Math.max(0, totalAtual - nominalPPPCount - nominalPCDCount);

  const amplaNominal = [...atualBase]
    .filter((c: any) => getRankAc(c) !== null)
    .sort((a: any, b: any) => {
      const ra = getRankAc(a) ?? Number.MAX_SAFE_INTEGER;
      const rb = getRankAc(b) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
    })
    .slice(0, nominalAmplaCount);

  let corteNotaAmplaAtual: number | null = null;
  amplaNominal.forEach((c: any) => {
    const nota = toNotaFinal(c);
    if (nota === null) return;
    if (corteNotaAmplaAtual === null || nota < corteNotaAmplaAtual) corteNotaAmplaAtual = nota;
  });
  if (corteNotaAmplaAtual === null) return atualBase;

  const dualAcimaCorte = (cand: any, bucket: 'PPP' | 'PCD') => {
    const nota = toNotaFinal(cand);
    if (nota === null || nota <= corteNotaAmplaAtual!) return false;
    const flags = parseModalidadeFlags((cand as any).modalidadeOriginal ?? (cand as any).modalidade ?? '');
    if (bucket === 'PPP') return !!flags.hasAmpla && !!flags.hasPPP;
    return !!flags.hasAmpla && !!flags.hasPCD;
  };

  const idxTargetsPPP = atualBase
    .map((cand: any, idx: number) => {
      if (getSlotLabel(cand) !== 'PPP') return -1;
      return dualAcimaCorte(cand, 'PPP') ? idx : -1;
    })
    .filter((idx: number) => idx >= 0);
  const idxTargetsPCD = atualBase
    .map((cand: any, idx: number) => {
      if (getSlotLabel(cand) !== 'PCD') return -1;
      return dualAcimaCorte(cand, 'PCD') ? idx : -1;
    })
    .filter((idx: number) => idx >= 0);
  if (idxTargetsPPP.length === 0 && idxTargetsPCD.length === 0) {
    return atualBase;
  }

  const idsBase = new Set<number>(
    atualBase
      .map((c: any) => Number((c as any)?.id))
      .filter((id: number) => Number.isFinite(id))
  );
  const idsReclassSet = new Set<number>(
    [...idxTargetsPPP, ...idxTargetsPCD]
      .map((idx) => Number((atualBase[idx] as any)?.id))
      .filter((id: number) => Number.isFinite(id))
  );
  const idsPoolReservados = new Set<number>();
  const pool = [...(poolDisponivel || [])]
    .filter((cand: any) => !idsBase.has(Number((cand as any)?.id)))
    .map((cand: any) => ({ ...(cand as any) }) as Candidate);

  const pickReposicoes = (bucket: 'PPP' | 'PCD', needed: number) => {
    if (needed <= 0) return [] as Candidate[];
    const rankGetter = bucket === 'PPP' ? getRankPPP : getRankPCD;
    const picked = pool
      .filter((cand: any) => !idsPoolReservados.has(Number((cand as any)?.id)))
      .filter((cand: any) => rankGetter(cand) !== null)
      .filter((cand: any) => {
        const flags = parseModalidadeFlags((cand as any).modalidadeOriginal ?? (cand as any).modalidade ?? '');
        return bucket === 'PPP' ? !!flags.hasPPP : !!flags.hasPCD;
      })
      .filter((cand: any) => !dualAcimaCorte(cand, bucket))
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

  const repsPPP = pickReposicoes('PPP', idxTargetsPPP.length);
  const repsPCD = pickReposicoes('PCD', idxTargetsPCD.length);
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
      for (let i = atualBase.length - 1; i >= 0; i--) {
        if (i === targetIdx) continue;
        if (swapUsado.has(i)) continue;
        const candSwap = atualBase[i] as any;
        if (getSlotLabel(candSwap) !== 'AMPLA') continue;
        const swapId = Number((candSwap as any)?.id);
        if (idsReclassSet.has(swapId)) continue;
        swapIdx = i;
        break;
      }
      if (swapIdx < 0) break;

      const candReclass = atualBase[targetIdx] as any;
      atualBase[targetIdx] = {
        ...(reposicao as any),
        __slot: bucket,
        __slotCompensacaoOrigem: bucket,
      } as Candidate;
      atualBase[swapIdx] = {
        ...(candReclass as any),
        __slot: 'AMPLA',
        __slotCompensacaoOrigem: 'AMPLA',
      } as Candidate;
      swapUsado.add(swapIdx);
      aplicados += 1;
    }
  };

  applyBucket('PPP', idxTargetsPPP, repsPPP);
  applyBucket('PCD', idxTargetsPCD, repsPCD);

  return normalizeSelectionBySlotRanking(atualBase);
};

class AlternatingCaller {
  private ampla: Candidate[] = [];
  private ppp: Candidate[] = [];
  private pcd: Candidate[] = [];
  private total: number;

  constructor(lista: Candidate[]) {
    this.total = (lista || []).length;

    const flagsOrDefault = (c: any) =>
      c.__modCat ?? c.__modalidadeParsed ?? parseModalidadeFlags(c?.modalidadeOriginal ?? c?.modalidade ?? '');

    const notaOrMin = (c: any) => {
      const n = Number(c?.nota_total ?? c?.notaTotal);
      return Number.isFinite(n) ? n : -Infinity;
    };

    const insc = (c: any) => String(c?.inscricao || '');

    // ✅ AMPLA: entra se tem flag ampla (mesmo sem rk_ac)
    // ✅ PPP/PCD: entra se tem flag e ranking de cota (rk_ppp/rk_pcd)
    (lista || []).forEach((c: any) => {
      const flags = flagsOrDefault(c);
      const hasAmpla = !!flags.hasAmpla;
      const hasPPP = !!flags.hasPPP;
      const hasPCD = !!flags.hasPCD;

      const ra = getRankAc(c);   // pode ser null
      const rp = getRankPPP(c);  // pode ser null
      const rd = getRankPCD(c);  // pode ser null

      if (hasAmpla || (!hasPPP && !hasPCD)) {
        this.ampla.push(c);
      }
      if (hasPPP && rp !== null) this.ppp.push(c);
      if (hasPCD && rd !== null) this.pcd.push(c);
    });

    // Ordenação:
    // - AMPLA: primeiro por rk_ac quando existir; senão por nota_total desc; depois inscrição
    this.ampla.sort((a: any, b: any) => {
      const ra = getRankAc(a);
      const rb = getRankAc(b);

      // quem tem rk_ac vem antes de quem não tem
      const aHas = ra !== null;
      const bHas = rb !== null;
      if (aHas && bHas && ra !== rb) return ra! - rb!;
      if (aHas !== bHas) return aHas ? -1 : 1;

      const na = notaOrMin(a);
      const nb = notaOrMin(b);
      if (na !== nb) return nb - na; // maior nota primeiro

      return insc(a).localeCompare(insc(b));
    });

    // - PPP/PCD: estrito por ranking de cota, depois inscrição
    this.ppp.sort((a: any, b: any) => {
      const ra = getRankPPP(a) ?? Number.MAX_SAFE_INTEGER;
      const rb = getRankPPP(b) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return insc(a).localeCompare(insc(b));
    });

    this.pcd.sort((a: any, b: any) => {
      const ra = getRankPCD(a) ?? Number.MAX_SAFE_INTEGER;
      const rb = getRankPCD(b) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return insc(a).localeCompare(insc(b));
    });
  }

 order(limitSlots?: number, startOffset: number = 0): Candidate[] {
  const ordered: Candidate[] = [];
  const used = new Set<number>();

  const isSlotPPP = (pos: number) => pos >= 3 && (pos - 3) % 5 === 0;
  const isSlotPCD = (pos: number) => isPCDSlotPos(pos);

  const startOffsetSafe = Math.max(0, startOffset);
  const totalTargets =
    limitSlots !== undefined ? Math.min(this.total, Math.max(0, limitSlots)) : this.total;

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
  const pickPPP = () => pick(pppQueue);
  const pickPCD = () => pick(pcdQueue);

  const firstGlobalPos = startOffsetSafe + 1;
  const lastGlobalPos = startOffsetSafe + totalTargets;

  for (let pos = firstGlobalPos; ordered.length < totalTargets && pos <= lastGlobalPos; pos++) {
    let cand: Candidate | null = null;
    let slot: 'AMPLA' | 'PPP' | 'PCD' = 'AMPLA';

    if (isSlotPPP(pos)) {
      // Slot PPP: tenta PPP; se esgotar, usa AMPLA e, por último, PCD
      // para não interromper a chamada com candidato ainda disponível.
      cand = pickPPP();
      if (cand) slot = 'PPP';
      if (!cand) {
        cand = pickAmpla();
        if (cand) slot = 'AMPLA';
      }
      if (!cand) {
        cand = pickPCD();
        if (cand) slot = 'PCD';
      }
    } else if (isSlotPCD(pos)) {
      // Slot PCD: tenta PCD; se esgotar, usa AMPLA e, por último, PPP
      // para não interromper a chamada com candidato ainda disponível.
      cand = pickPCD();
      if (cand) slot = 'PCD';
      if (!cand) {
        cand = pickAmpla();
        if (cand) slot = 'AMPLA';
      }
      if (!cand) {
        cand = pickPPP();
        if (cand) slot = 'PPP';
      }
    } else {
      // Slot AMPLA: prioriza AMPLA; se esgotar, usa PPP e depois PCD.
      cand = pickAmpla();
      if (cand) {
        slot = 'AMPLA';
      } else {
        cand = pickPPP();
        if (cand) slot = 'PPP';
        if (!cand) {
          cand = pickPCD();
          if (cand) slot = 'PCD';
        }
        if (!cand) break;
      }
    }

    if (!cand) break;

    ordered.push({
      ...(cand as any),
      __slot: slot,
    } as Candidate);
  }

  // ❌ Removido: qualquer "completar vagas" com PPP/PCD
  // (se faltou AMPLA, vai faltar gente mesmo e você mostra o alerta)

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
const [turmaSort, setTurmaSort] = useState<
  Record<number, { field: 'pos' | 'posTurma' | 'inscricao' | 'nome' | 'nota' | 'cargo' | 'modalidade'; dir: 'asc' | 'desc' }>
>({})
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
       const hasNum = (v: any) => toValidRank(v) !== null;

      if (
  hasNum(c.classificacaoPPP) ||
  hasNum((c as any).classificacao_ppp) ||
  hasNum((c as any).rk_ppp)
) flags.hasPPP = true;

if (
  hasNum(c.classificacaoPCD) ||
  hasNum((c as any).classificacao_pcd) ||
  hasNum((c as any).rk_pcd)
) flags.hasPCD = true;

if (
  hasNum(c.classificacaoAmpla) ||
  hasNum((c as any).classificacao_ampla) ||
  hasNum((c as any).rk_ac)
) flags.hasAmpla = true;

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

// Aplica compensação na turma atual (T3+) baseado na turma anterior e no corte AMPLA da turma atual.
// Marca reposições como __extraCompensacao para NÃO gerar cascata na próxima.
// Aplica compensação na turma atual (T3+) baseado na turma anterior e no corte AMPLA da turma atual.
// Marca reposições como __extraCompensacao para NÃO gerar cascata na próxima.
const applyCompensacaoNaTurmaAtual = (
  turmaAtual: Candidate[],
  turmaAnterior: Candidate[],
  chamadasAntesAtual: number,
  poolDisponivel: Candidate[]
): Candidate[] => {
  const { extraPPP, extraPCD } = analyzeComboCompensacaoByNextAmplaCut(
    turmaAnterior || [],
    turmaAtual || [],
    chamadasAntesAtual
  );

  if (extraPPP <= 0 && extraPCD <= 0) return turmaAtual;

  const out = (turmaAtual || []).map((c: any) => ({ ...(c as any) })) as Candidate[];

  // ====== POOL ÚNICO + RESERVA (evita duplicar candidato) ======
  const usedIds = new Set<number>(
    out.map((c: any) => Number((c as any)?.id)).filter((id: number) => Number.isFinite(id))
  );
  const reservedIds = new Set<number>([...usedIds]);

  const pool = (poolDisponivel || [])
    .map((c: any) => ({ ...(c as any) }))
    .filter((c: any) => Number.isFinite(Number(c?.id)))
    .filter((c: any) => !reservedIds.has(Number(c.id))) as Candidate[];

  const rankGetter = (bucket: 'PPP' | 'PCD') => (bucket === 'PPP' ? getRankPPP : getRankPCD);

  const hasBucketFlag = (bucket: 'PPP' | 'PCD', cand: any) => {
    const flags = parseModalidadeFlags(cand?.modalidadeOriginal ?? cand?.modalidade ?? '');
    return bucket === 'PPP' ? !!flags.hasPPP : !!flags.hasPCD;
  };

  const pickNextUnique = (bucket: 'PPP' | 'PCD'): Candidate | null => {
    const rg = rankGetter(bucket);

    // escolhe o melhor por ranking e REMOVE do pool (mutação) + reserva id
    let bestIdx = -1;
    let bestRank = Number.MAX_SAFE_INTEGER;
    let bestInsc = '';

    for (let i = 0; i < pool.length; i++) {
      const c: any = pool[i];
      const id = Number(c.id);
      if (reservedIds.has(id)) continue;
      if (!hasBucketFlag(bucket, c)) continue;

      const r = rg(c);
      if (r === null) continue;

      const insc = String(c?.inscricao || '');
      if (r < bestRank || (r === bestRank && insc.localeCompare(bestInsc) < 0)) {
        bestRank = r;
        bestIdx = i;
        bestInsc = insc;
      }
    }

    if (bestIdx < 0) return null;

    const picked = pool.splice(bestIdx, 1)[0] as any; // remove do pool de verdade
    reservedIds.add(Number(picked.id));
    return picked as Candidate;
  };

  // ====== ESCOLHE QUAIS AMPLA VÃO SAIR (piores rk_ac) ======
  // Compensação aumenta PPP/PCD => reduz AMPLA na mesma quantidade.
  // Trocar os AMPLA com maior rk_ac (piores).
  const getWorstAmplaIdxs = (count: number): number[] => {
    const candIdxs: Array<{ idx: number; rk: number; insc: string }> = [];
    for (let i = 0; i < out.length; i++) {
      const c: any = out[i];
      if (getSlotLabel(c) !== 'AMPLA') continue;
      if ((c as any).__extraCompensacao) continue;

      const rk = getRankAc(c);
      if (rk === null) continue; // só troca AMPLA "de verdade"
      candIdxs.push({ idx: i, rk, insc: String(c?.inscricao || '') });
    }

    candIdxs.sort((a, b) => {
      // pior rk_ac primeiro (maior número)
      if (a.rk !== b.rk) return b.rk - a.rk;
      return b.insc.localeCompare(a.insc);
    });

    return candIdxs.slice(0, Math.max(0, count)).map(x => x.idx);
  };

  const replaceAtIdxs = (bucket: 'PPP' | 'PCD', idxs: number[]) => {
    for (const idx of idxs) {
      const picked = pickNextUnique(bucket);
      if (!picked) break;

      out[idx] = {
        ...(picked as any),
        __slot: bucket,
        __slotCompensacaoOrigem: bucket,
        __extraCompensacao: true,
      } as any;
    }
  };

  // aplica extras
  if (extraPPP > 0) replaceAtIdxs('PPP', getWorstAmplaIdxs(extraPPP));
  if (extraPCD > 0) replaceAtIdxs('PCD', getWorstAmplaIdxs(extraPCD));

  // ====== DEDUPE FINAL (segurança) ======
  const seen = new Set<number>();
  const deduped: Candidate[] = [];
  for (const c of out) {
    const id = Number((c as any)?.id);
    if (!Number.isFinite(id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(c);
  }

  return normalizeSelectionBySlotRanking(deduped);
};
  // Formar turmas sequencialmente
  const turmasFormadas = useMemo((): TurmaFormada[] => {
  const resultado: TurmaFormada[] = [];
  const candidatosUsados = new Set<number>();
  const chamadasAcumuladasPorCargo = Object.fromEntries(
    CARGOS_DISPONIVEIS.map((c) => [c, 0])
  ) as Record<Cargo, number>;

  turmasConfig.forEach((config) => {
    const turma: TurmaFormada = {
      config,
      candidatos: [],
      porCargo: {} as Record<Cargo, Candidate[]>,
    };

    CARGOS_DISPONIVEIS.forEach((cargo) => {
      const vagasNecessarias = config.vagasPorCargo[cargo];
      if (vagasNecessarias <= 0) {
        turma.porCargo[cargo] = [];
        return;
      }

      const chamadasAnterioresCargo = chamadasAcumuladasPorCargo[cargo] || 0;

      const poolBase = (candidatesByCargo[cargo] || [])
        .filter((c) => !candidatosUsados.has(c.id))
        .filter((c) => {
          if (cargo !== 'Agente de Polícia Federal') return true;
          return !apfExcluidos.has((c.inscricao || '').toString());
        });

      // 1) Seleção base por alternância (edital)
      let selecionados = orderByAlternancia(
        poolBase,
        vagasNecessarias,
        chamadasAnterioresCargo
      ).slice(0, vagasNecessarias);

      // Completa com o restante do pool mantendo a alternância; se ainda couber,
      // a ampla segue prioritária antes de cair para a outra cota disponível.
      selecionados = fillMissingWithAmpla(
        selecionados,
        poolBase,
        vagasNecessarias,
        chamadasAnterioresCargo
      );

      // Slot origem sempre o slot chamado.
      selecionados = selecionados.map((cand: any) => ({
        ...(cand as any),
        __slotCompensacaoOrigem: getSlotLabel(cand),
      })) as Candidate[];

      // 2) T2: regra do dual sobe para AMPLA
      if (config.id === 2) {
        selecionados = applyPrimeiraTurmaDualAsAmplaByCut(
          selecionados,
          poolBase,
          chamadasAnterioresCargo
        ).slice(0, vagasNecessarias);

        // Pode ter reduzido -> completa de novo.
        selecionados = fillMissingWithAmpla(
          selecionados,
          poolBase,
          vagasNecessarias,
          chamadasAnterioresCargo
        );

        selecionados = selecionados.map((cand: any) => ({
          ...(cand as any),
          __slotCompensacaoOrigem: (cand as any).__slotCompensacaoOrigem ?? getSlotLabel(cand),
        })) as Candidate[];
      }

      // 3) T3+ : compensação
      if (config.id >= 3) {
        const turmaAnterior = resultado[resultado.length - 1];
        const prevList = turmaAnterior?.porCargo?.[cargo] || [];

        selecionados = applyCompensacaoNaTurmaAtual(
          selecionados,
          prevList,
          chamadasAnterioresCargo,
          poolBase
        ).slice(0, vagasNecessarias);

        // Compensação pode dedupar/substituir e encurtar -> completa de novo.
        selecionados = fillMissingWithAmpla(
          selecionados,
          poolBase,
          vagasNecessarias,
          chamadasAnterioresCargo
        );

        selecionados = selecionados.map((cand: any) => ({
          ...(cand as any),
          __slotCompensacaoOrigem: (cand as any).__slotCompensacaoOrigem ?? getSlotLabel(cand),
        })) as Candidate[];
      }

      // 4) T2: devolve para AMPLA o excesso de cota que sobrou por fallback.
      if (config.id === 2) {
        selecionados = rebalancePrimeiraTurmaQuotaOverflowToAmpla(
          selecionados,
          poolBase,
          chamadasAnterioresCargo
        );
      }

      // 5) Normaliza dentro de cada slot por ranking correto.
      selecionados = normalizeSelectionBySlotRanking(selecionados);

      // Última garantia: se normalização / dedupe interno reduzir,
      // completa com o restante do pool respeitando a alternância.
      selecionados = fillMissingWithAmpla(
        selecionados,
        poolBase,
        vagasNecessarias,
        chamadasAnterioresCargo
      );
      // 6) Registra usados e atualiza acumulados.
      selecionados.forEach((c) => {
        candidatosUsados.add(c.id);
        turma.candidatos.push(c);
      });

      turma.porCargo[cargo] = selecionados;
      chamadasAcumuladasPorCargo[cargo] = chamadasAnterioresCargo + selecionados.length;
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
    const chamadasAntesPorTurma: Record<number, Record<Cargo, number>> = {};
    const acumuladoPorCargo: Record<Cargo, number> = Object.fromEntries(
      CARGOS_DISPONIVEIS.map((c) => [c, 0])
    ) as Record<Cargo, number>;

    ordered.forEach((turma) => {
      chamadasAntesPorTurma[turma.config.id] = { ...(acumuladoPorCargo as any) };
      CARGOS_DISPONIVEIS.forEach((cargo) => {
        acumuladoPorCargo[cargo] += (turma.porCargo[cargo] || []).length;
      });
    });

    ordered.forEach((turma, idx) => {
      const proxima = ordered[idx + 1];
      let ppp = 0;
      let pcd = 0;

      if (proxima) {
        const computeCorteNominalAmplaProxima = (listaProxima: Candidate[], chamadasAntes: number) => {
          const base = (listaProxima || []).filter((c: any) => Number(c?.subjudice ?? 0) !== 1);
          if (base.length === 0) return null as number | null;
          const total = base.length;
          const nominalPPP = quotaDelta(desiredPPPAt, chamadasAntes, total);
          const nominalPCD = quotaDelta(desiredPCDAt, chamadasAntes, total);
          const nominalAmpla = Math.max(0, total - nominalPPP - nominalPCD);
          if (nominalAmpla <= 0) return null as number | null;

          const amplaNominal = [...base]
            .filter((c: any) => getRankAc(c) !== null)
            .sort((a: any, b: any) => {
              const ra = getRankAc(a) ?? Number.MAX_SAFE_INTEGER;
              const rb = getRankAc(b) ?? Number.MAX_SAFE_INTEGER;
              if (ra !== rb) return ra - rb;
              return String(a?.inscricao || '').localeCompare(String(b?.inscricao || ''));
            })
            .slice(0, nominalAmpla);

          let corte: number | null = null;
          amplaNominal.forEach((c: any) => {
            const nota = toNotaFinal(c);
            if (nota === null) return;
            if (corte === null || nota < corte) corte = nota;
          });
          return corte;
        };

        CARGOS_DISPONIVEIS.forEach((cargo) => {
          const atual = turma.porCargo[cargo] || [];
          const prox = proxima.porCargo[cargo] || [];
          const chamadasAntesProxima = chamadasAntesPorTurma[proxima.config.id]?.[cargo] || 0;
          const corteAmplaProxima = computeCorteNominalAmplaProxima(
            prox as Candidate[],
            chamadasAntesProxima
          );
          if (corteAmplaProxima === null) return;

          atual.forEach((cand: any) => {
            if (Number(cand?.subjudice ?? 0) === 1) return;
            const slot = getSlotLabel(cand);
            if (slot !== 'PPP' && slot !== 'PCD') return;
            const nota = toNotaFinal(cand);
            if (nota === null || nota <= corteAmplaProxima) return;

            const flags = parseModalidadeFlags(cand?.modalidadeOriginal ?? cand?.modalidade ?? '');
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
      const sort = turmaSort[turma.config.id] || { field: 'posTurma', dir: 'asc' as const };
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
      return getClassificacaoBySlot(obj.c) ?? Number.MAX_SAFE_INTEGER;
    case 'posTurma':
      return posicaoTurmaById.get(Number((obj.c as any).id)) ?? Number.MAX_SAFE_INTEGER;

    case 'posTurma':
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
