export const intFlagToBool = (value: any): boolean | null => {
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

export const phaseApproved = (value: any): boolean => {
  if (value === undefined || value === null) return false;
  if (typeof value === 'boolean') return value;
  const normalized = value.toString().trim().toLowerCase();
  if (normalized === '1' || normalized === 'true') return true;
  if (normalized.includes('aprov')) return true;
  const num = Number(normalized);
  if (Number.isFinite(num) && num !== 0) return true;
  return false;
};

export const parseModalidade = (value: string | null | undefined) => {
  const normalized = (value || 'Ampla').toString().toUpperCase();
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

export const getDerivedStatus = (candidate: any): 'Aprovado' | 'Reprovado' => {
  const explicitStatus = candidate?.situacaoFinal ?? candidate?.situacao;
  if (explicitStatus === 'Aprovado' || explicitStatus === 'Reprovado') return explicitStatus;

  const hasRanking = [
    candidate?.classificacaoGeral,
    candidate?.classificacaoAmpla,
    candidate?.classificacaoPPP,
    candidate?.classificacaoPCD,
    candidate?.classificacao_geral,
    candidate?.classificacao_ampla,
    candidate?.classificacao_ppp,
    candidate?.classificacao_pcd,
    candidate?.rk_ac,
    candidate?.rk_ppp,
    candidate?.rk_pcd,
  ].some((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0;
  });

  const isSubjudice = intFlagToBool(candidate?.subjudice) === true;
  const isGestanteComCb = intFlagToBool(candidate?.gestante) === true && intFlagToBool(candidate?.cb) === true;

  return hasRanking || isSubjudice || isGestanteComCb ? 'Aprovado' : 'Reprovado';
};
