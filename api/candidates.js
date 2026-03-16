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

const baseQuery = (table, options = {}) => {
  const tableRef = `public.${table}`;
  const hasCbColumn = options.hasCbColumn === true;
  const hasProvaTitulosColumn = options.hasProvaTitulosColumn === true;
  const cbExpr = hasCbColumn ? 'src.cb::text' : 'NULL::text';
  const provaTitulosExpr = hasProvaTitulosColumn ? "(to_jsonb(src) ->> 'prova_titulos')::numeric" : 'NULL::numeric';
  return `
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
      ${cbExpr} AS cb,
      (to_jsonb(src) ->> 'prova_oral')::numeric AS prova_oral_raw,
      (to_jsonb(src) ->> 'nota_cb')::numeric AS nota_cb,
      (to_jsonb(src) ->> 'nota_esp')::numeric AS nota_esp,
      NULLIF((to_jsonb(src) ->> 'rk_ac')::int, 0) AS rk_ac_raw,
      NULLIF((to_jsonb(src) ->> 'rk_ppp')::int, 0) AS rk_ppp_raw,
      NULLIF((to_jsonb(src) ->> 'rk_pcd')::int, 0) AS rk_pcd_raw,
      (to_jsonb(src) ->> 'subjudice')::int AS subjudice_raw,
      (to_jsonb(src) ->> 'sub_judice')::int AS sub_judice_raw,
      (to_jsonb(src) ->> 'biopsico')::int AS biopsico_raw,
      (to_jsonb(src) ->> 'biopisico')::int AS biopisico_raw,
      (to_jsonb(src) ->> 'hetero')::int AS hetero_raw,
      COALESCE((to_jsonb(src) ->> 'gestante')::int, src.gestante::int) AS gestante_raw,
      COALESCE(
        (to_jsonb(src) ->> 'nota_discursiva_final')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric,
        (to_jsonb(src) ->> 'nota_discursiva')::numeric,
        0
      ) AS nota_discursiva,
      COALESCE((to_jsonb(src) ->> 'nota_objetiva')::numeric, 0) AS nota_objetiva,
      (to_jsonb(src) ->> 'nota_final')::numeric AS nota_total,
      to_jsonb(src) ->> 'taf' AS taf,
      to_jsonb(src) ->> 'exame_medico' AS exame_medico,
      to_jsonb(src) ->> 'psicotecnico' AS psicotecnico,
      ${provaTitulosExpr} AS prova_titulos,
      CASE
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%indig%' THEN 'Indigena'
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%pcd%'
          OR LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%defic%' THEN 'PCD'
        WHEN LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%ppp%'
          OR LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%negro%'
          OR LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%pret%'
          OR LOWER(COALESCE(to_jsonb(src) ->> 'modalidade', '')) LIKE '%pard%' THEN 'PPP'
        ELSE 'Ampla'
      END AS modalidade_base
    FROM ${tableRef} src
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
    nota_objetiva,
    nota_discursiva_provisoria_raw AS nota_discursiva_provisoria,
    nota_discursiva_final_raw AS nota_discursiva_final,
    cb,
    prova_oral_raw AS prova_oral,
    nota_discursiva,
    nota_total,
    prova_titulos,
    taf,
    exame_medico,
    psicotecnico,
    rk_ac_raw AS classificacao_geral,
    rk_ac_raw AS classificacao_ampla,
    rk_ppp_raw AS classificacao_ppp,
    rk_pcd_raw AS classificacao_pcd,
    NULL::int AS classificacao_indigena
  FROM base
`;
};

const normalizeModalidade = (value) => {
  const normalized = (value || '').toLowerCase();
  if (normalized.includes('indig')) return 'Indigena';
  if (normalized.includes('ppp') || normalized.includes('negro') || normalized.includes('pret') || normalized.includes('pard')) return 'PPP';
  if (normalized.includes('pcd') || normalized.includes('defic')) return 'PCD';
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

const normalizeStatus = (value) => {
  // Regra específica: 1 = Aprovado; 0 ou null = Reprovado
  if (value === null || value === undefined) return 'Reprovado';
  const normalized = value.toString().trim().toLowerCase();
  if (normalized === '1' || normalized === 'true' || normalized.includes('aprov')) return 'Aprovado';
  if (normalized === '0' || normalized === 'false' || normalized.includes('reprov') || normalized.includes('elim')) return 'Reprovado';
  // fallback: se não reconheceu, considera reprovado para ser conservador
  return 'Reprovado';
};

const mapCargo = (table, area) => {
  if (table !== 'perito_pf') return tableConfigs.find((item) => item.table === table)?.cargo || table;
  return peritoAreaToCargo[area?.trim?.() || ''] || `Perito Criminal Federal – ${area || 'Área'}`;
};

const hasAmpla = (mod) => /ampla/i.test(mod || '');
const hasPPP = (mod) => /(ppp|negro|pret|pard)/i.test(mod || '');
const hasPCD = (mod) => /(pcd|defic)/i.test(mod || '');

// Normaliza nome de área de Perito para padrão "Área X"
const normalizeArea = (area) => {
  if (!area) return area;
  const cleaned = area.toString().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const match = cleaned.match(/area\s*([0-9]+)/i);
  return match ? `Área ${match[1]}` : area;
};

// Nota mínima na discursiva final por cargo
const minDiscursivaFinal = (cargo) => {
  const c = (cargo || '').toLowerCase();
  if (c.includes('delegado')) return 12; // prova valendo 24
  return 10; // demais cargos prova valendo 20
};

const orderClause = (field, dir) => {
  const d = dir === 'desc' ? 'DESC' : 'ASC';
  switch ((field || '').toLowerCase()) {
    case 'inscricao': return `inscricao ${d}`;
    case 'nome': return `nome ${d}`;
    case 'area': return `area ${d}`;
    case 'modalidade': return `modalidade ${d}`;
    case 'ampla': return `classificacao_ampla ${d} NULLS LAST`;
    case 'ppp': return `classificacao_ppp ${d} NULLS LAST`;
    case 'pcd': return `classificacao_pcd ${d} NULLS LAST`;
    case 'notatotal': return `nota_total ${d} NULLS LAST`;
    case 'notaobj': return `nota_objetiva ${d} NULLS LAST`;
    case 'notadiscprov': return `nota_discursiva_provisoria ${d} NULLS LAST`;
    case 'notadiscfinal': return `nota_discursiva_final ${d} NULLS LAST`;
    case 'titulos': return `prova_titulos ${d} NULLS LAST`;
    case 'provaoral': return `prova_oral ${d} NULLS LAST`;
    case 'hetero': return `hetero ${d} NULLS LAST`;
    case 'situacao': return `situacao ${d}`;
    case 'geral':
    default:
      return `classificacao_geral ${d} NULLS LAST`;
  }
};

const getTableColumnFlags = async (sql, table) => {
  const safeTable = table.replace(/'/g, "''");
  const rows = await sql.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = '${safeTable}'
  `);
  const set = new Set(rows.map((r) => (r.column_name || '').toLowerCase()));
  return {
    hasCbColumn: set.has('cb'),
    hasProvaTitulosColumn: set.has('prova_titulos'),
  };
};

export const countAprovadosByCargoFromClassificacao = async (sql) => {
  const intFlagToBool = (value) => {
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
  const phaseApproved = (v) => {
    if (v === undefined || v === null) return false;
    if (typeof v === 'boolean') return v;
    const normalized = v.toString().trim().toLowerCase();
    if (normalized === '1' || normalized === 'true') return true;
    if (normalized.includes('aprov')) return true;
    const num = Number(normalized);
    if (Number.isFinite(num) && num !== 0) return true;
    return false;
  };
  const parseModalidadeForStats = (value) => {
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
    };
  };
  const getDerivedStatusForStats = (c) => {
    const hasRanking = [
      c.classificacaoGeral,
      c.classificacaoAmpla,
      c.classificacaoPPP,
      c.classificacaoPCD,
      c.classificacao_geral,
      c.classificacao_ampla,
      c.classificacao_ppp,
      c.classificacao_pcd,
      c.rk_ac,
      c.rk_ppp,
      c.rk_pcd,
    ].some((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0;
    });

    const isSubjudice = intFlagToBool(c.subjudice) === true;
    const isGestanteComCb = intFlagToBool(c.gestante) === true && intFlagToBool(c.cb) === true;
    return hasRanking || isSubjudice || isGestanteComCb ? 'Aprovado' : 'Reprovado';
  };

  const approvedCargoTables = [
    { cargo: 'Delegado de Polícia Federal', table: 'delegado_pf' },
    { cargo: 'Agente de Polícia Federal', table: 'agente_pf' },
    { cargo: 'Escrivão de Polícia Federal', table: 'escrivao_pf' },
    { cargo: 'Perito Criminal Federal', table: 'perito_pf' },
    { cargo: 'Papiloscopista Policial Federal', table: 'papiloscopista_pf' },
  ];

  const tableFlagsByTable = new Map();
  await Promise.all(
    approvedCargoTables.map(async ({ table }) => {
      const flags = await getTableColumnFlags(sql, table);
      tableFlagsByTable.set(table, flags);
    })
  );

  const pairs = await Promise.all(
    approvedCargoTables.map(async ({ cargo, table }) => {
      const flags = tableFlagsByTable.get(table) || { hasCbColumn: false, hasProvaTitulosColumn: false };
      const rows = await sql.query(`SELECT * FROM (${baseQuery(table, flags)}) t`);
      const cfg = tableConfigs.find((c) => c.table === table) || { table, cargo, offset: 0 };
      const aprovados = rows.map((row) => mapRow(row, cfg)).reduce((acc, c) => {
        const isSubjudice = intFlagToBool(c.subjudice) === true;
        if (isSubjudice) return acc;
        return acc + (getDerivedStatusForStats(c) === 'Aprovado' ? 1 : 0);
      }, 0);
      return [cargo, aprovados];
    })
  );

  return Object.fromEntries(pairs);
};

const mapRow = (row, config) => {
  const modalidadeBase = normalizeModalidade(row.modalidade);
  const areaNormalized = config.table === 'perito_pf' ? normalizeArea(row.area) : row.area;
  const heteroVal = flagVal(row.hetero);

  const notaDiscursivaProvisoriaVal = (() => {
    const val =
      row.nota_discursiva_provisoria_raw ??
      row.nota_discursiva_provisoria ??
      row.nota_discursiva;
    return val !== null && val !== undefined ? Number(val) : null;
  })();

  const notaDiscursivaFinalVal = (() => {
    const val =
      row.nota_discursiva_final_raw ??
      row.nota_discursiva_final;
    return val !== null && val !== undefined ? Number(val) : null;
  })();

  const notaCBVal = (() => {
    const val = row.nota_cb;
    return val !== null && val !== undefined ? Number(val) : null;
  })();

  const notaEspVal = (() => {
    const val = row.nota_esp;
    return val !== null && val !== undefined ? Number(val) : null;
  })();
  const provaOralVal = (() => {
    const val = row.prova_oral;
    return val !== null && val !== undefined ? Number(val) : null;
  })();
  const subjudiceVal = (() => {
    return flagVal(row.subjudice ?? row.sub_judice);
  })();
  const cbVal = flagVal(row.cb);
  const biopisicoVal = (() => {
    return flagVal(row.biopisico ?? row.biopsico);
  })();
  const psicoVal = row.psicotecnico !== null && row.psicotecnico !== undefined ? Number(row.psicotecnico) : null;
  const gestanteVal = row.gestante !== null && row.gestante !== undefined ? Number(row.gestante) : null;

  const hasRanking = [
    row.classificacao_geral,
    row.classificacao_ampla,
    row.classificacao_ppp,
    row.classificacao_pcd,
  ].some((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0;
  });
  const isSubjudiceFlag = Number(subjudiceVal) === 1;
  const isGestanteFlag = Number(gestanteVal) === 1;
  const cbAprovadoFlag = Number(cbVal) === 1;
  const situacaoCalc = hasRanking || isSubjudiceFlag || (isGestanteFlag && cbAprovadoFlag) ? 'Aprovado' : 'Reprovado';

  // Se reprovado, remove posições de classificação para não ranquear
  // Mantém classificação geral original mesmo para reprovados (para não comprimir a numeração)
  const classificacaoGeralVal = isSubjudiceFlag ? null : (row.classificacao_geral ?? null);
  const classificacaoAmplaVal = isSubjudiceFlag ? null : (row.classificacao_ampla ?? null);
  const classificacaoPPPVal = isSubjudiceFlag ? null : (row.classificacao_ppp ?? null);
  const classificacaoPCDVal = isSubjudiceFlag ? null : (row.classificacao_pcd ?? null);
  const classificacaoIndigenaVal = isSubjudiceFlag ? null : (row.classificacao_indigena ?? null);
  const classificacaoModalidadeVal = isSubjudiceFlag
    ? null
    : (classificacaoPPPVal ?? classificacaoPCDVal ?? classificacaoAmplaVal ?? classificacaoGeralVal);

  return {
    id: Number(config.offset) + Number(row.id),
    inscricao: String(row.inscricao),
    nome: row.nome,
    cargo: mapCargo(config.table, areaNormalized),
    area: areaNormalized,
    modalidade: modalidadeBase,
    modalidadeOriginal: row.modalidade,
    classificacaoGeral: classificacaoGeralVal,
    classificacaoModalidade: classificacaoModalidadeVal,
    classificacaoAmpla: classificacaoAmplaVal,
    classificacaoPPP: classificacaoPPPVal,
    classificacaoPCD: classificacaoPCDVal,
    classificacaoIndigena: classificacaoIndigenaVal,
    notaObjetiva: row.nota_objetiva_raw !== null && row.nota_objetiva_raw !== undefined ? Number(row.nota_objetiva_raw) : Number(row.nota_objetiva ?? 0),
    notaDiscursiva: Number(row.nota_discursiva ?? 0),
    notaDiscursivaProvisoria: notaDiscursivaProvisoriaVal,
    // Nota final só presente se realmente existe valor final; não usar fallback para provisória/base
    notaDiscursivaFinal: notaDiscursivaFinalVal,
    notaTotal: Number(row.nota_total ?? 0),
    notaCB: notaCBVal,
    notaEsp: notaEspVal,
    provaOral: provaOralVal,
    cb: cbVal,
    subjudice: subjudiceVal,
    biopisico: biopisicoVal,
    hetero: heteroVal,
    psicotecnico: psicoVal,
    gestante: gestanteVal,
    provaTitulos: row.prova_titulos !== null && row.prova_titulos !== undefined ? Number(row.prova_titulos) : null,
    situacao: situacaoCalc,
    situacaoFinal: situacaoCalc,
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
  try {
    if (!connectionString) {
      return res.status(500).json({ message: 'NEON_DATABASE_URL/DATABASE_URL não configurada.' });
    }

    const normalize = (txt) =>
      (txt || '')
        .toString()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '');

    const cargoQueryRaw = req.query.cargo?.toString() || '';
    const cargoQuery = normalize(cargoQueryRaw);
    const sortField = req.query.sortField?.toString() || 'geral';
    const sortDir = req.query.sortDir?.toString() === 'desc' ? 'desc' : 'asc';
    const order = orderClause(sortField, sortDir);
    const areaFilter = req.query.area?.toString();
    const modalidadeFilter = req.query.modalidade?.toString();
    const situacaoFilter = req.query.situacao?.toString();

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

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    // Permitimos carregar mais registros de uma vez para calcular totais no front.
    const pageSize = Math.min(5000, Math.max(1, parseInt(req.query.pageSize || '50', 10)));
    const offset = (page - 1) * pageSize;
    const singleCargo = selectedConfigs.length === 1;

    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);
    const tableFlagsByTable = new Map();
    await Promise.all(
      selectedConfigs.map(async (config) => {
        const flags = await getTableColumnFlags(sql, config.table);
        tableFlagsByTable.set(config.table, flags);
      })
    );
    const results = await Promise.all(
      selectedConfigs.map(async (config) => {
        const tableFlags = tableFlagsByTable.get(config.table) || { hasCbColumn: false, hasProvaTitulosColumn: false };
        const whereClauses = [];
        if (areaFilter && areaFilter !== 'Todas') whereClauses.push(`area = '${areaFilter.replace(/'/g, "''")}'`);
        if (modalidadeFilter && modalidadeFilter !== 'Todos') {
          const mod = modalidadeFilter.toLowerCase();
          if (mod === 'ampla') whereClauses.push(`lower(modalidade) like '%ampla%'`);
          if (mod === 'ppp') whereClauses.push(`lower(modalidade) like '%ppp%'`);
          if (mod === 'pcd') whereClauses.push(`lower(modalidade) like '%pcd%'`);
        }
        if (situacaoFilter === 'Reprovado') {
          whereClauses.push(`(classificacao_geral IS NULL AND classificacao_ppp IS NULL AND classificacao_pcd IS NULL AND COALESCE(subjudice, 0) <> 1 AND NOT (COALESCE(gestante, 0) = 1 AND COALESCE(cb, 0) = 1))`);
        } else if (situacaoFilter === 'Aprovado') {
          whereClauses.push(`(classificacao_geral IS NOT NULL OR classificacao_ppp IS NOT NULL OR classificacao_pcd IS NOT NULL OR COALESCE(subjudice, 0) = 1 OR (COALESCE(gestante, 0) = 1 AND COALESCE(cb, 0) = 1))`);
        }
        const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

        const totalResult = await sql.query(`SELECT COUNT(*)::int AS count FROM (${baseQuery(config.table, tableFlags)}) t ${whereSql}`);
        const total = totalResult[0]?.count ?? 0;

        const query = singleCargo
          ? `SELECT * FROM (${baseQuery(config.table, tableFlags)}) t ${whereSql} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${offset}`
          : `SELECT * FROM (${baseQuery(config.table, tableFlags)}) t ${whereSql} ORDER BY ${order}`;

        const rows = await sql.query(query);
        const mapped = rows.map((row) => mapRow(row, config));
        return { data: mapped, total };
      })
    );

    const flattened = results.flatMap((r) => r.data);
    const totalSum = results.reduce((acc, r) => acc + r.total, 0);
    const paged = singleCargo ? flattened : flattened.slice(offset, offset + pageSize);
    const finalData = paged;

    res.json({ data: finalData, total: totalSum });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao carregar candidatos.', detail: err.message });
  }
}
