import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Carrega .env sem depender de dotenv
const loadEnv = () => {
  const __dirnameLocal = path.dirname(fileURLToPath(import.meta.url));
  const envPath = path.join(__dirnameLocal, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    if (!line || line.trim().startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
};
loadEnv();

const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('NEON_DATABASE_URL ou DATABASE_URL não configurada para conectar ao Neon.');
}

const tableConfigs = [
  { table: 'agente_pf', cargo: 'Agente de Polícia Federal', offset: 0 },
  { table: 'delegado_pf', cargo: 'Delegado de Polícia Federal', offset: 100000 },
  { table: 'escrivao_pf', cargo: 'Escrivão de Polícia Federal', offset: 200000 },
  { table: 'papiloscopista_pf', cargo: 'Papiloscopista Policial Federal', offset: 300000 },
  { table: 'perito_pf', cargo: 'Perito Criminal Federal', offset: 400000 },
];

const peritoAreaToCargo = {
  'Área 1': 'Perito Criminal Federal – Área 1: Contábil-Financeira',
  'Área 2': 'Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica',
  'Área 3': 'Perito Criminal Federal – Área 3: Informática Forense',
  'Área 5': 'Perito Criminal Federal – Área 5: Geologia Forense',
  'Área 7': 'Perito Criminal Federal – Área 7: Engenharia Civil',
  'Área 11': 'Perito Criminal Federal – Área 11: Engenharia Cartográfica',
  'Área 12': 'Perito Criminal Federal – Área 12: Medicina Legal',
  'Área 16': 'Perito Criminal Federal – Área 16: Física Forense',
  'Área 17': 'Perito Criminal Federal – Área 17: Engenharia de Minas',
  'Área 19': 'Perito Criminal Federal – Área 19: Genética Forense',
  'Área 20': 'Perito Criminal Federal – Área 20: Engenharia Ambiental',
  'Área 21': 'Perito Criminal Federal – Área 21: Antropologia Forense',
  'Área 22': 'Perito Criminal Federal – Área 22: Meio Ambiente',
};

const baseQuery = (table) => `
  WITH base AS (
    SELECT
      COALESCE((to_jsonb(src) ->> 'id')::int, ROW_NUMBER() OVER ()) AS id,
      to_jsonb(src) ->> 'inscricao' AS inscricao,
      to_jsonb(src) ->> 'nome' AS nome,
      ${table === 'perito_pf' ? "jsonb_extract_path_text(to_jsonb(src), 'area') AS area" : 'NULL::text AS area'},
      COALESCE(to_jsonb(src) ->> 'modalidade', 'Ampla') AS modalidade,
      (to_jsonb(src) ->> 'nota_objetiva')::numeric AS nota_objetiva_raw,
      (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric AS nota_discursiva_provisoria_raw,
      (to_jsonb(src) ->> 'nota_discursiva_final')::numeric AS nota_discursiva_final_raw,
      (to_jsonb(src) ->> 'nota_cb')::numeric AS nota_cb,
      (to_jsonb(src) ->> 'nota_esp')::numeric AS nota_esp,
      (to_jsonb(src) ->> 'nota_espe')::numeric AS nota_espe,
      (to_jsonb(src) ->> 'nu_cb')::numeric AS nu_cb,
      (to_jsonb(src) ->> 'nu_esp')::numeric AS nu_esp,
      (to_jsonb(src) ->> 'subjudice')::int AS subjudice_raw,
      (to_jsonb(src) ->> 'sub_judice')::int AS sub_judice_raw,
      (to_jsonb(src) ->> 'biopsico')::int AS biopsico_raw,
      (to_jsonb(src) ->> 'biopisico')::int AS biopisico_raw,
      (to_jsonb(src) ->> 'hetero')::int AS hetero_raw,
      COALESCE((to_jsonb(src) ->> 'gestante')::int, src.gestante::int) AS gestante_raw,
      (to_jsonb(src) ->> 'subjudice')::int AS subjudice,
      (to_jsonb(src) ->> 'biopisico')::int AS biopisico,
      COALESCE(
        (to_jsonb(src) ->> 'nota_discursiva_final')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva')::numeric,
        0
      ) AS nota_discursiva,
      COALESCE((to_jsonb(src) ->> 'nota_objetiva')::numeric, 0) AS nota_objetiva,
      COALESCE(
        (to_jsonb(src) ->> 'nota_discursiva_final')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva')::numeric,
        0
      ) + COALESCE((to_jsonb(src) ->> 'nota_objetiva')::numeric, 0) AS nota_total,
      to_jsonb(src) ->> 'taf' AS taf,
      to_jsonb(src) ->> 'exame_medico' AS exame_medico,
      to_jsonb(src) ->> 'psicotecnico' AS psicotecnico,
      ${table === 'perito_pf' ? "(to_jsonb(src) ->> 'prova_titulos')::numeric AS prova_titulos" : 'NULL::numeric AS prova_titulos'},
      CASE
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%indig%' THEN 'Indigena'
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%pcd%' THEN 'PCD'
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%ppp%' THEN 'PPP'
        ELSE 'Ampla'
      END AS modalidade_base
    FROM ${table} src
  )
  SELECT
    id,
    inscricao,
    nome,
    area,
    modalidade,
    modalidade_base,
    nota_cb,
    nota_esp,
    COALESCE(subjudice_raw, sub_judice_raw) AS subjudice,
    COALESCE(biopsico_raw, biopisico_raw) AS biopisico,
    hetero_raw AS hetero,
    gestante_raw AS gestante,
    nota_discursiva_provisoria_raw AS nota_discursiva_provisoria,
    nota_discursiva_final_raw AS nota_discursiva_final,
    nota_objetiva,
    nota_discursiva,
    nota_total,
    taf,
    exame_medico,
    psicotecnico,
    ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area' : ''} ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) AS classificacao_geral,
    CASE WHEN modalidade_base = 'Ampla' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_ampla,
    CASE WHEN modalidade_base = 'PPP' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_ppp,
    CASE WHEN modalidade_base = 'PCD' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_pcd,
    CASE WHEN modalidade_base = 'Indigena' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_indigena
  FROM base
  ORDER BY classificacao_geral;
`;

const normalizeModalidade = (value) => {
  const normalized = (value || '').toLowerCase();
  if (normalized.includes('indig')) return 'Indigena';
  if (normalized.includes('ppp')) return 'PPP';
  if (normalized.includes('pcd')) return 'PCD';
  return 'Ampla';
};

// Converte flags variados para 1/0/null (aceita 'sim', 'true', 'yes')
const flagVal = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  if (Number.isFinite(n)) return n;
  const norm = v.toString().trim().toLowerCase();
  if (['sim', 's', 'yes', 'y', 'true', '1'].includes(norm)) return 1;
  if (['nao', 'não', 'n', 'no', 'false', '0'].includes(norm)) return 0;
  return null;
};

// Retorna flags de modalidade (suporta combinações tipo "PPP+Ampla")
const parseModalidade = (value) => {
  const normalized = (value || 'Ampla').toString().toUpperCase();
  const parts = normalized.split(/[+/]/).map((p) => p.trim()).filter(Boolean);
  const set = new Set(parts);
  return {
    hasAmpla: set.has('AMPLA'),
    hasPPP: set.has('PPP'),
    hasPCD: set.has('PCD'),
  };
};

const normalizeStatus = (value) => {
  // Regra específica: 1 = Aprovado; 0 ou null = Reprovado
  if (value === null || value === undefined) return 'Reprovado';
  const normalized = value.toString().trim().toLowerCase();
  if (normalized === '1' || normalized === 'true' || normalized.includes('aprov')) return 'Aprovado';
  if (normalized === '0' || normalized === 'false' || normalized.includes('reprov') || normalized.includes('elim')) return 'Reprovado';
  // fallback: reprovado para valores não mapeados
  return 'Reprovado';
};

const mapCargo = (table, area) => {
  if (table !== 'perito_pf') return tableConfigs.find((item) => item.table === table)?.cargo || table;
  return peritoAreaToCargo[area?.trim?.() || ''] || `Perito Criminal Federal – ${area || 'Área'}`;
};

// Normaliza nome de área de Perito para padrão "Área X"
const normalizeArea = (area) => {
  if (!area) return area;
  const cleaned = area.toString().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const match = cleaned.match(/area\s*([0-9]+)/i);
  return match ? `Área ${match[1]}` : area;
};

const recalcPeritoRanks = (rows) => {
  const isPerito = (c) => (c.cargo || '').toLowerCase().includes('perito');
  const peritos = rows.filter(isPerito);
  const others = rows.filter((c) => !isPerito(c));

  // Zera classificações para recalcular do zero (excluindo subjudice do ranking)
  peritos.forEach((p) => {
    p.classificacaoGeral = null;
    p.classificacaoAmpla = null;
    p.classificacaoPPP = null;
    p.classificacaoPCD = null;
    p.classificacaoIndigena = null;
  });

  const areaGroups = new Map();
  peritos.forEach((p) => {
    const key = p.area || 'Sem área';
    if (!areaGroups.has(key)) areaGroups.set(key, []);
    areaGroups.get(key).push(p);
  });

  const sortFn = (a, b) => {
    if (b.notaTotal !== a.notaTotal) return b.notaTotal - a.notaTotal;
    if ((b.notaEsp ?? 0) !== (a.notaEsp ?? 0)) return (b.notaEsp ?? 0) - (a.notaEsp ?? 0);
    if ((b.notaCB ?? 0) !== (a.notaCB ?? 0)) return (b.notaCB ?? 0) - (a.notaCB ?? 0);
    if ((b.notaObjetiva ?? 0) !== (a.notaObjetiva ?? 0)) return (b.notaObjetiva ?? 0) - (a.notaObjetiva ?? 0);
    return (a.nome || '').localeCompare(b.nome || '');
  };

  areaGroups.forEach((list) => {
    const aprovados = list.filter((p) => (p.situacaoFinal || p.situacao) === 'Aprovado');
    const aprovadosSemSub = aprovados.filter((p) => Number(p.subjudice ?? 0) !== 1);

    // Classificação geral excluindo subjudice
    aprovadosSemSub.sort(sortFn).forEach((p, idx) => {
      p.classificacaoGeral = idx + 1;
    });

    const amplaList = aprovadosSemSub
      .filter((p) => {
        const { hasAmpla, hasPPP, hasPCD } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasAmpla && !hasPPP && !hasPCD; // apenas Ampla pura
      })
      .sort(sortFn);
    amplaList.forEach((p, idx) => {
      p.classificacaoAmpla = idx + 1;
    });

    const pppList = aprovadosSemSub
      .filter((p) => {
        const { hasPPP } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasPPP;
      })
      .sort(sortFn);
    pppList.forEach((p, idx) => {
      p.classificacaoPPP = idx + 1;
    });

    const pcdList = aprovadosSemSub
      .filter((p) => {
        const { hasPCD } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasPCD;
      })
      .sort(sortFn);
    pcdList.forEach((p, idx) => {
      p.classificacaoPCD = idx + 1;
    });

    list
      .filter((p) => (p.situacaoFinal || p.situacao) !== 'Aprovado' || Number(p.subjudice ?? 0) === 1)
      .forEach((p) => {
        p.classificacaoGeral = null;
        p.classificacaoModalidade = null;
        p.classificacaoAmpla = null;
        p.classificacaoPPP = null;
        p.classificacaoPCD = null;
        p.classificacaoIndigena = null;
      });
  });

  return [...others, ...peritos];
};

// Nota mínima na discursiva final por cargo
const minDiscursivaFinal = (cargo) => {
  const c = (cargo || '').toLowerCase();
  if (c.includes('delegado')) return 12; // prova valendo 24
  return 10; // demais cargos prova valendo 20
};

const mapRow = (row, config) => {
  const modalidadeBase = normalizeModalidade(row.modalidade);
 const areaNormalized = config.table === 'perito_pf' ? normalizeArea(row.area) : row.area;
  const { hasAmpla, hasPPP, hasPCD } = parseModalidade(row.modalidade);
  const heteroVal = flagVal(row.hetero);
  const hasPPPComHetero = hasPPP && Number(heteroVal) === 1;
  const notaCBVal = (() => {
    const val = row.nota_cb;
    return val !== null && val !== undefined ? Number(val) : null;
  })();
  const notaEspVal = (() => {
    const val = row.nota_esp;
    return val !== null && val !== undefined ? Number(val) : null;
  })();
  const subjudiceVal = (() => flagVal(row.subjudice ?? row.sub_judice))();
  const biopisicoVal = (() => flagVal(row.biopisico ?? row.biopsico))();
  const psicoVal = row.psicotecnico !== null && row.psicotecnico !== undefined ? Number(row.psicotecnico) : null;
  const gestanteVal = row.gestante !== null && row.gestante !== undefined ? Number(row.gestante) : null;
  const isSubjudice = Number(subjudiceVal) === 1;

  const tafValRaw = row.taf;
  const exameValRaw = row.exame_medico;
  const tafVal = tafValRaw === undefined || tafValRaw === null ? null : Number(tafValRaw);
  const exameVal = exameValRaw === undefined || exameValRaw === null ? null : Number(exameValRaw);
  const falhaTaf = !Number.isFinite(tafVal) || tafVal === 0;
  const falhaExame = !Number.isFinite(exameVal) || exameVal === 0;
  const falhaBiopsico = hasPCD && (biopisicoVal === null || biopisicoVal === undefined || Number(biopisicoVal) !== 1);
  const falhaHetero = hasPPP && (heteroVal === null || heteroVal === undefined || Number(heteroVal) !== 1);
  const falhaPsico = !Number.isFinite(psicoVal) || psicoVal === 0;
  const trilhaPPP = (hasPPPComHetero && !falhaTaf && !falhaExame && !falhaPsico) || isSubjudice;
  const trilhaPCD = (hasPCD && !falhaTaf && !falhaExame && !falhaBiopsico && !falhaPsico) || isSubjudice;
  const trilhaAmpla = (hasAmpla && !falhaTaf && !falhaExame && !falhaPsico) || isSubjudice;

  const classificacaoModalidade =
    (trilhaPPP && row.classificacao_ppp) ||
    (trilhaPCD && row.classificacao_pcd) ||
    (trilhaAmpla && (row.classificacao_ampla ?? row.classificacao_geral)) ||
    row.classificacao_indigena ||
    row.classificacao_geral;

  return {
    id: Number(config.offset) + Number(row.id),
    inscricao: String(row.inscricao),
    nome: row.nome,
    cargo: mapCargo(config.table, areaNormalized),
    area: areaNormalized,
    modalidade: modalidadeBase,
    modalidadeOriginal: row.modalidade,
    // Remove posições de reprovados (não ranquear)
    // Mantém classificação geral original (não comprime ao filtrar reprovados)
    classificacaoGeral: isSubjudice ? null : row.classificacao_geral,
    classificacaoModalidade: (() => {
      const min = minDiscursivaFinal(mapCargo(config.table, areaNormalized));
      const finalVal = row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null;
      return isSubjudice ? null : (finalVal !== null && finalVal >= min ? (classificacaoModalidade || row.classificacao_geral) : null);
    })(),
    classificacaoAmpla: (() => {
      const min = minDiscursivaFinal(mapCargo(config.table, areaNormalized));
      const finalVal = row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null;
      if (finalVal === null || finalVal < min) return null;
      return isSubjudice ? null : (trilhaAmpla ? (row.classificacao_ampla ?? row.classificacao_geral) : null);
    })(),
    classificacaoPPP: (() => {
      const min = minDiscursivaFinal(mapCargo(config.table, areaNormalized));
      const finalVal = row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null;
      if (finalVal === null || finalVal < min) return null;
      return isSubjudice ? null : (trilhaPPP ? row.classificacao_ppp : null);
    })(),
    classificacaoPCD: (() => {
      const min = minDiscursivaFinal(mapCargo(config.table, areaNormalized));
      const finalVal = row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null;
      if (finalVal === null || finalVal < min) return null;
      return isSubjudice ? null : (trilhaPCD ? row.classificacao_pcd : null);
    })(),
    classificacaoIndigena: (() => {
      const min = minDiscursivaFinal(mapCargo(config.table, areaNormalized));
      const finalVal = row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null;
      return isSubjudice ? null : (finalVal !== null && finalVal >= min ? row.classificacao_indigena : null);
    })(),
    notaObjetiva: row.nota_objetiva_raw !== null && row.nota_objetiva_raw !== undefined ? Number(row.nota_objetiva_raw) : Number(row.nota_objetiva ?? 0),
    notaDiscursiva: Number(row.nota_discursiva ?? 0),
    notaDiscursivaProvisoria: row.nota_discursiva_provisoria_raw !== null && row.nota_discursiva_provisoria_raw !== undefined ? Number(row.nota_discursiva_provisoria_raw) : null,
    // Nota final só presente se realmente existe valor final; mantemos o campo mas usaremos a provisória como fallback para status
    notaDiscursivaFinal: row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null,
    notaCB: notaCBVal,
    notaEsp: notaEspVal,
    subjudice: subjudiceVal,
    biopisico: biopisicoVal,
    hetero: heteroVal,
    psicotecnico: psicoVal,
    gestante: gestanteVal,
    notaTotal: Number(row.nota_total ?? 0),
    provaTitulos: row.prova_titulos !== null && row.prova_titulos !== undefined ? Number(row.prova_titulos) : null,
    situacao: (() => {
      const tafValRaw = row.taf;
      const exameValRaw = row.exame_medico;
      const tafVal = tafValRaw === undefined || tafValRaw === null ? null : Number(tafValRaw);
      const exameVal = exameValRaw === undefined || exameValRaw === null ? null : Number(exameValRaw);
      const falhaTaf = !Number.isFinite(tafVal) || tafVal === 0;
      const falhaExame = !Number.isFinite(exameVal) || exameVal === 0;
      const falhaBiopsico = hasPCD && (biopisicoVal === null || biopisicoVal === undefined || Number(biopisicoVal) !== 1);
      const falhaHetero = hasPPP && (heteroVal === null || heteroVal === undefined || Number(heteroVal) !== 1);
      const falhaPsico = !Number.isFinite(psicoVal) || psicoVal === 0;
      const trilhaPPP = hasPPPComHetero && !falhaTaf && !falhaExame && !falhaPsico;
      const trilhaPCD = hasPCD && !falhaTaf && !falhaExame && !falhaBiopsico && !falhaPsico;
      const trilhaAmpla = hasAmpla && !falhaTaf && !falhaExame && !falhaPsico;
      return isSubjudice || trilhaPPP || trilhaPCD || trilhaAmpla ? 'Aprovado' : 'Reprovado';
    })(),
    situacaoFinal: (() => {
      const tafValRaw = row.taf;
      const exameValRaw = row.exame_medico;
      const tafVal = tafValRaw === undefined || tafValRaw === null ? null : Number(tafValRaw);
      const exameVal = exameValRaw === undefined || exameValRaw === null ? null : Number(exameValRaw);
      const falhaTaf = !Number.isFinite(tafVal) || tafVal === 0;
      const falhaExame = !Number.isFinite(exameVal) || exameVal === 0;
      const falhaBiopsico = hasPCD && (biopisicoVal === null || biopisicoVal === undefined || Number(biopisicoVal) !== 1);
      const falhaHetero = hasPPP && (heteroVal === null || heteroVal === undefined || Number(heteroVal) !== 1);
      const falhaPsico = !Number.isFinite(psicoVal) || psicoVal === 0;
      const trilhaPPP = hasPPPComHetero && !falhaTaf && !falhaExame && !falhaPsico;
      const trilhaPCD = hasPCD && !falhaTaf && !falhaExame && !falhaBiopsico && !falhaPsico;
      const trilhaAmpla = hasAmpla && !falhaTaf && !falhaExame && !falhaPsico;
      return isSubjudice || trilhaPPP || trilhaPCD || trilhaAmpla ? 'Aprovado' : 'Reprovado';
    })(),
    fases: {
      objetiva: { status: 'Aprovado', nota: Number(row.nota_objetiva ?? 0) },
      discursiva: { status: 'Aprovado', nota: Number(row.nota_discursiva ?? 0) },
      taf: { status: normalizeStatus(row.taf) },
      examesMedicos: { status: normalizeStatus(row.exame_medico) },
      biopsicossocial: { status: normalizeStatus(biopisicoVal) },
      heteroidentificacao: { status: normalizeStatus(heteroVal) },
      psicotecnico: { status: normalizeStatus(row.psicotecnico) },
      provasTitulos: {
        status: row.prova_titulos ? 'Aprovado' : 'Pendente',
        pontos: row.prova_titulos ? Number(row.prova_titulos) : undefined,
      },
      cursoFormacao: { status: 'Pendente' },
    },
  };
};

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  const normalize = (txt) =>
    (txt || '')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '');

  try {
    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);
    const cargoQuery = normalize(req.query.cargo?.toString());

    const selectedConfigs = cargoQuery
      ? tableConfigs.filter((c) => {
          const cargoNorm = normalize(c.cargo);
          const tableNorm = normalize(c.table);
          return cargoNorm === cargoQuery || tableNorm === cargoQuery || cargoNorm.includes(cargoQuery);
        })
      : tableConfigs;

    if (selectedConfigs.length === 0) {
      return res.status(400).json({ message: 'Cargo não encontrado.', cargo: cargoQuery });
    }

    const results = await Promise.all(
      selectedConfigs.map(async (config) => {
        const rows = await sql.query(baseQuery(config.table));
        return rows.map((row) => mapRow(row, config));
      })
    );

    const flattened = results.flat();
    const ranked = recalcPeritoRanks(flattened);
    return res.status(200).json(ranked);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro ao carregar candidatos.', detail: err.message });
  }
}
