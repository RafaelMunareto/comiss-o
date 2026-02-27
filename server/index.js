import express from 'express';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { neon } from '@neondatabase/serverless';

// Carrega variáveis de ambiente do arquivo .env (sem depender do pacote dotenv)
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'app.db');
const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
const shouldSeedLocal = process.env.SEED_LOCAL_DB !== 'false' && process.env.DISABLE_SEED !== 'true';

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS approved_by_cargo (
      id INTEGER PRIMARY KEY,
      cargo TEXT NOT NULL,
      total_aprovados INTEGER NOT NULL,
      cargos_vagos INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_approved_cargo_unique ON approved_by_cargo(cargo);
    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      link TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const count = db.prepare('SELECT COUNT(1) as total FROM approved_by_cargo').get().total;
  if (count === 0 && shouldSeedLocal) {
    const seed = db.prepare(`
      INSERT INTO approved_by_cargo (cargo, total_aprovados, cargos_vagos)
      VALUES (?, ?, ?)
    `);
    const seedData = [
      ['Delegado de Polícia Federal', 190, 350],
      ['Agente de Polícia Federal', 1718, 1486],
      ['Escrivão de Polícia Federal', 488, 188],
      ['Perito Criminal Federal', 358, 102],
      ['Papiloscopista Policial Federal', 42, 28],
    ];
    const transaction = db.transaction((rows) => rows.forEach((row) => seed.run(...row)));
    transaction(seedData);
  }

  const newsCount = db.prepare('SELECT COUNT(1) as total FROM news').get().total;
  if (newsCount === 0 && shouldSeedLocal) {
    const seedNews = db.prepare(`
      INSERT INTO news (category, title, date, excerpt, link)
      VALUES (?, ?, ?, ?, ?)
    `);
    const seedNewsData = [
      ['Reunião', 'Reunião Associação Nacional dos Peritos Criminais Federais (APCF)', '21/01/2026', 'Reunião produtiva com a APCF, reforçando apoio ao chamamento dos aprovados e a parceria com a comissão.', 'https://www.instagram.com/p/DTxV_0HDubb/'],
      ['Reunião', 'Reunião com Sindicato dos Policiais Federais do Mato Grosso do Sul (SINPEF/MS)', '20/01/2026', 'SINPEF/MS manifesta apoio formal à convocação de todos os aprovados, reforçando a mobilização por mais excedentes.', 'https://www.instagram.com/p/DTvOHrEjcvu/'],
      ['Notícia', 'PF formaliza pedido de excedentes', '19/01/2026', 'Pedido oficial para mais 1.000 excedentes protocolado pela PF; detalhes serão divulgados no blog do Direção.', 'https://www.instagram.com/p/DTsmBNckXhw/'],
      ['Reunião', 'Reunião com Sindicato dos Policiais Federais de Pernambuco (@sinpefpe_oficial)', '16/01/2026', 'Encontro alinhado: apoio à convocação de todos, ampliação de turmas e avanços no decreto presidencial.', 'https://www.instagram.com/p/DTi5beFCRzs/'],
      ['Vídeo Campanha', 'Solicitação do decreto presidencial para convocação de excedentes', '22/01/2026', 'Campanha reforça a urgência de um decreto presidencial diante de 2.400 cargos vagos e promessa de mais 1.000 vagas.', 'https://www.instagram.com/p/DT09SuSia7R/'],
      ['Reunião', 'Reunião com SINPOFESC', '22/01/2026', 'Sinpofesc acolhe pautas da comissão e se compromete a encaminhar demandas; encontro contou com presença de Anderson e Maurício.', 'https://www.instagram.com/p/DT1IXdnCdxf/'],
    ];
    const txNews = db.transaction((rows) => rows.forEach((row) => seedNews.run(...row)));
    txNews(seedNewsData);
  }
}

initDb();

const app = express();
app.use(express.json());
// CORS básico para dev (libera front em 5173)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Evita cache de respostas da API (browser/CDN/proxy), importante para refletir
// mudanças da classificação e do simulador imediatamente em produção.
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// --- Candidates (Neon) ---
const tableConfigs = [
  { table: 'agente_pf', cargo: 'Agente de Polícia Federal', offset: 0 },
  { table: 'delegado_pf', cargo: 'Delegado de Polícia Federal', offset: 100000 },
  { table: 'escrivao_pf', cargo: 'Escrivão de Polícia Federal', offset: 200000 },
  { table: 'papiloscopista_pf', cargo: 'Papiloscopista Policial Federal', offset: 300000 },
  { table: 'perito_pf', cargo: 'Perito Criminal Federal', offset: 400000 },
];
const approvedCargoTables = [
  { cargo: 'Delegado de Polícia Federal', table: 'delegado_pf' },
  { cargo: 'Agente de Polícia Federal', table: 'agente_pf' },
  { cargo: 'Escrivão de Polícia Federal', table: 'escrivao_pf' },
  { cargo: 'Perito Criminal Federal', table: 'perito_pf' },
  { cargo: 'Papiloscopista Policial Federal', table: 'papiloscopista_pf' },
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
  const cbExpr = hasCbColumn ? 'src.cb::text' : 'NULL::text';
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
      (
        COALESCE(
          (to_jsonb(src) ->> 'nota_discursiva_final')::numeric,
          (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric,
          (to_jsonb(src) ->> 'nota_discursiva')::numeric,
          0
        )
        + COALESCE((to_jsonb(src) ->> 'nota_objetiva')::numeric, 0)
        + COALESCE((to_jsonb(src) ->> 'prova_oral')::numeric, 0)
      ) AS nota_total,
      to_jsonb(src) ->> 'taf' AS taf,
      to_jsonb(src) ->> 'exame_medico' AS exame_medico,
      to_jsonb(src) ->> 'psicotecnico' AS psicotecnico,
      ${table === 'perito_pf' ? "(to_jsonb(src) ->> 'prova_titulos')::numeric AS prova_titulos" : 'NULL::numeric AS prova_titulos'},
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
    taf,
    exame_medico,
    psicotecnico,
    ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area' : ''} ORDER BY ${table === 'delegado_pf' ? 'nota_total DESC, COALESCE(nota_discursiva_final_raw, nota_discursiva, 0) DESC, COALESCE(prova_oral_raw, 0) DESC, nota_objetiva DESC, nome ASC' : 'nota_total DESC, nota_discursiva DESC, nota_objetiva DESC, nome ASC'}) AS classificacao_geral,
    CASE WHEN modalidade_base = 'Ampla' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY ${table === 'delegado_pf' ? 'nota_total DESC, COALESCE(nota_discursiva_final_raw, nota_discursiva, 0) DESC, COALESCE(prova_oral_raw, 0) DESC, nota_objetiva DESC, nome ASC' : 'nota_total DESC, nota_discursiva DESC, nota_objetiva DESC, nome ASC'}) END AS classificacao_ampla,
    CASE WHEN modalidade_base = 'PPP' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY ${table === 'delegado_pf' ? 'nota_total DESC, COALESCE(nota_discursiva_final_raw, nota_discursiva, 0) DESC, COALESCE(prova_oral_raw, 0) DESC, nota_objetiva DESC, nome ASC' : 'nota_total DESC, nota_discursiva DESC, nota_objetiva DESC, nome ASC'}) END AS classificacao_ppp,
    CASE WHEN modalidade_base = 'PCD' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY ${table === 'delegado_pf' ? 'nota_total DESC, COALESCE(nota_discursiva_final_raw, nota_discursiva, 0) DESC, COALESCE(prova_oral_raw, 0) DESC, nota_objetiva DESC, nome ASC' : 'nota_total DESC, nota_discursiva DESC, nota_objetiva DESC, nome ASC'}) END AS classificacao_pcd,
    CASE WHEN modalidade_base = 'Indigena' THEN ROW_NUMBER() OVER (${table === 'perito_pf' ? 'PARTITION BY area, modalidade_base' : 'PARTITION BY modalidade_base'} ORDER BY ${table === 'delegado_pf' ? 'nota_total DESC, COALESCE(nota_discursiva_final_raw, nota_discursiva, 0) DESC, COALESCE(prova_oral_raw, 0) DESC, nota_objetiva DESC, nome ASC' : 'nota_total DESC, nota_discursiva DESC, nota_objetiva DESC, nome ASC'}) END AS classificacao_indigena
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
  const raw = v.toString().trim();
  const n = Number(raw.replace(',', '.'));
  if (Number.isFinite(n)) return n;
  const norm = raw.toLowerCase();
  if (['sim', 's', 'yes', 'y', 'true', '1'].includes(norm)) return 1;
  if (['nao', 'não', 'n', 'no', 'false', '0'].includes(norm)) return 0;
  return null;
};

// Retorna flags de modalidade (considera combinações tipo "PPP+Ampla")
const parseModalidade = (value) => {
  const normalized = (value || 'Ampla').toString().toUpperCase();
  const parts = normalized.split(/[+/]/).map((p) => p.trim()).filter(Boolean);
  const set = new Set(parts);
  return {
    hasAmpla: set.has('AMPLA') || set.has('AC'),
    hasPPP: set.has('PPP') || set.has('NEGRO') || set.has('PRETO') || set.has('PRETA') || set.has('PARDO') || set.has('PARDA'),
    hasPCD: set.has('PCD') || set.has('DEFICIENTE') || set.has('DEFICIENCIA'),
  };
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

const recalcPeritoRanks = (rows) => {
  const isPerito = (c) => (c.cargo || '').toLowerCase().includes('perito');
  const peritos = rows.filter(isPerito);
  const others = rows.filter((c) => !isPerito(c));

  // Zera classificações para recalcular do zero (inclusive geral, pois vamos excluir subjudice do ranking)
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

    // Recalcula listas de modalidade (sem subjudice)
    // Ampla inclui pura e combos (PPP/PCD + Ampla)
    const amplaList = aprovadosSemSub
      .filter((p) => {
        const { hasAmpla, hasPPP, hasPCD } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasAmpla; // combos também concorrem na ampla
      })
      .sort(sortFn);
    amplaList.forEach((p, idx) => {
      p.classificacaoAmpla = idx + 1;
    });

    // PPP inclui puros e combos, desde que tenha PPP
    const pppList = aprovadosSemSub
      .filter((p) => {
        const { hasPPP } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasPPP;
      })
      .sort(sortFn);
    pppList.forEach((p, idx) => {
      p.classificacaoPPP = idx + 1;
    });

    // PCD inclui puros e combos com PCD
    const pcdList = aprovadosSemSub
      .filter((p) => {
        const { hasPCD } = parseModalidade((p.modalidadeOriginal ?? p.modalidade) || '');
        return hasPCD;
      })
      .sort(sortFn);
    pcdList.forEach((p, idx) => {
      p.classificacaoPCD = idx + 1;
    });

    // Reprovados ou subjudice: zera classificações de modalidade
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
    case 'provaoral': return `prova_oral ${d} NULLS LAST`;
    case 'hetero': return `hetero ${d} NULLS LAST`;
    case 'situacao': return `situacao ${d}`;
    case 'geral':
    default:
      return `classificacao_geral ${d}`;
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
  };
};

const toNonNegativeInt = (v, fallback = 0) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.trunc(n));
};

const fetchApprovedTotalsFromClassificacao = async () => {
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
    const tafOk = phaseApproved(c.fases?.taf?.status ?? c.taf);
    const exameOk = phaseApproved(c.fases?.examesMedicos?.status ?? c.exame_medico);
    const { hasAmpla, hasPCD, hasPPP } = parseModalidadeForStats(c.modalidadeOriginal ?? c.modalidade);
    const biopsicoOk = !hasPCD || intFlagToBool(c.biopisico) === true;
    const heteroOk = !hasPPP || intFlagToBool(c.hetero) === true;
    const psicoOk = phaseApproved(c.fases?.psicotecnico?.status ?? c.psicotecnico);
    const subjudiceOk = intFlagToBool(c.subjudice) === true;
    const cbOk = intFlagToBool(c.cb) === true;

    const trilhaPPP = hasPPP && heteroOk && tafOk && exameOk && psicoOk && cbOk;
    const trilhaPCD = hasPCD && biopsicoOk && tafOk && exameOk && psicoOk && cbOk;
    const trilhaAmpla = hasAmpla && tafOk && exameOk && psicoOk && cbOk;

    if (subjudiceOk || trilhaPPP || trilhaPCD || trilhaAmpla) return 'Aprovado';
    return 'Reprovado';
  };

  if (!connectionString) return null;
  const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
  const sql = neon(normalized);
  const tableFlagsByTable = new Map();
  await Promise.all(
    approvedCargoTables.map(async ({ table }) => {
      const flags = await getTableColumnFlags(sql, table);
      tableFlagsByTable.set(table, flags);
    })
  );
  const pairs = await Promise.all(
    approvedCargoTables.map(async ({ cargo, table }) => {
      const flags = tableFlagsByTable.get(table) || { hasCbColumn: false };
      const rows = await sql.query(`SELECT * FROM (${baseQuery(table, flags)}) t`);
      const cfg = tableConfigs.find((c) => c.table === table) || { table, cargo, offset: 0 };
      const aprovados = rows.map((row) => mapRow(row, cfg)).reduce((acc, c) => {
        const isSubjudice = intFlagToBool(c.subjudice) === true;
        if (isSubjudice) return acc;
        return acc + (getDerivedStatusForStats(c) === 'Aprovado' ? 1 : 0);
      }, 0);
      return [cargo, toNonNegativeInt(aprovados)];
    })
  );
  return Object.fromEntries(pairs);
};

const connectionMeta = (url) => {
  if (!url) return null;
  const host = (url.match(/@([^:/?#]+)/) || [])[1] || null;
  const db = (url.match(/\/([^/?#]+)(?:\?|$)/) || [])[1] || null;
  return { host, databaseFromUrl: db };
};

const mapRow = (row, config) => {
  const modalidadeBase = normalizeModalidade(row.modalidade);
  const areaNormalized = config.table === 'perito_pf' ? normalizeArea(row.area) : row.area;
  const rawModalidade = row.modalidade || '';
  const hasAmpla = /(ampla|\bac\b)/i.test(rawModalidade);
  const hasPPP = /(ppp|negro|pret|pard)/i.test(rawModalidade);
  const hasPCD = /(pcd|defic)/i.test(rawModalidade);
  const heteroVal = flagVal(row.hetero);
  const hasPPPComHetero = hasPPP && Number(heteroVal) === 1;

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

  // Usa nota final quando existe, senão provisória, para decidir aprovação
  const notaDiscursivaParaStatus = notaDiscursivaFinalVal ?? notaDiscursivaProvisoriaVal;

  // Aprova TAF/exame se valor é numérico finito e diferente de 0; caso contrário reprova
  const tafValRaw = row.taf;
  const exameValRaw = row.exame_medico;
  const tafVal = tafValRaw === undefined || tafValRaw === null ? null : Number(tafValRaw);
  const exameVal = exameValRaw === undefined || exameValRaw === null ? null : Number(exameValRaw);
  const falhaTaf = !Number.isFinite(tafVal) || tafVal === 0;
  const falhaExame = !Number.isFinite(exameVal) || exameVal === 0;
  // PCD precisa de biopsico = 1; PPP exige hetero = 1
  const falhaBiopsico =
    hasPCD && (biopisicoVal === null || biopisicoVal === undefined || Number(biopisicoVal) !== 1);
  const falhaHetero =
    hasPPP && (heteroVal === null || heteroVal === undefined || Number(heteroVal) !== 1);
  const falhaPsico = !Number.isFinite(psicoVal) || psicoVal === 0;
  const isSubjudice = Number(subjudiceVal) === 1;
  const falhaCb = cbVal === null || cbVal === undefined || Number(cbVal) !== 1;
  const aprovadoPorCb = Number(cbVal) === 1;

  // Regra solicitada: cb = 1 aprova sem exceção.
  // Mantemos as trilhas por modalidade para preservar classificações/lists.
  const trilhaPPP = (hasPPPComHetero && !falhaTaf && !falhaExame && !falhaPsico && !falhaCb) || (aprovadoPorCb && hasPPP) || isSubjudice;
  const trilhaPCD = (hasPCD && !falhaTaf && !falhaExame && !falhaBiopsico && !falhaPsico && !falhaCb) || (aprovadoPorCb && hasPCD) || isSubjudice;
  const trilhaAmpla = (hasAmpla && !falhaTaf && !falhaExame && !falhaPsico && !falhaCb) || (aprovadoPorCb && hasAmpla) || isSubjudice;
  const situacaoCalc = isSubjudice || trilhaPPP || trilhaPCD || trilhaAmpla ? 'Aprovado' : 'Reprovado';

  // Escolhe classificação conforme a trilha válida.
  const classificacaoModalidade =
    (trilhaPPP && row.classificacao_ppp) ||
    (trilhaPCD && row.classificacao_pcd) ||
    (trilhaAmpla && (row.classificacao_ampla ?? row.classificacao_geral)) ||
    row.classificacao_indigena ||
    row.classificacao_geral;

  // Se reprovado, remove posições de classificação para não ranquear
  // Mantém classificação geral original mesmo para reprovados (para não comprimir a numeração)
  const isSubjudiceFlag = Number(subjudiceVal) === 1;
  const classificacaoGeralVal = isSubjudiceFlag ? null : row.classificacao_geral;
  const classificacaoModalidadeVal =
    isSubjudiceFlag ? null : (classificacaoModalidade && situacaoCalc === 'Aprovado' ? classificacaoModalidade : classificacaoGeralVal);
  const classificacaoAmplaVal = isSubjudiceFlag ? null : (
    situacaoCalc === 'Aprovado' && trilhaAmpla
      ? (row.classificacao_ampla ?? row.classificacao_geral)
      : null
  );
  const classificacaoPPPVal = isSubjudiceFlag ? null : (situacaoCalc === 'Aprovado' && trilhaPPP ? row.classificacao_ppp : null);
  const classificacaoPCDVal = isSubjudiceFlag ? null : (situacaoCalc === 'Aprovado' && trilhaPCD ? row.classificacao_pcd : null);
  const classificacaoIndigenaVal = isSubjudiceFlag ? null : (situacaoCalc === 'Aprovado' ? row.classificacao_indigena : null);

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

app.get('/api/candidates', async (_req, res) => {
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

    const cargoQueryRaw = _req.query.cargo?.toString() || '';
    const cargoQuery = normalize(cargoQueryRaw);
    const sortField = _req.query.sortField?.toString() || 'geral';
    const sortDir = _req.query.sortDir?.toString() === 'desc' ? 'desc' : 'asc';
    const order = orderClause(sortField, sortDir);
    const areaFilter = _req.query.area?.toString();
    const modalidadeFilter = _req.query.modalidade?.toString();
    const situacaoFilter = _req.query.situacao?.toString();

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

    const page = Math.max(1, parseInt(_req.query.page || '1', 10));
    // Permitimos carregar mais registros de uma vez para calcular totais no front.
    const pageSize = Math.min(5000, Math.max(1, parseInt(_req.query.pageSize || '50', 10)));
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
        const tableFlags = tableFlagsByTable.get(config.table) || { hasCbColumn: false };
        const whereClauses = [];
        if (areaFilter && areaFilter !== 'Todas') whereClauses.push(`area = '${areaFilter.replace(/'/g, "''")}'`);
        if (modalidadeFilter && modalidadeFilter !== 'Todos') {
          const mod = modalidadeFilter.toLowerCase();
          if (mod === 'ampla') whereClauses.push(`lower(modalidade) like '%ampla%'`);
          if (mod === 'ppp') whereClauses.push(`lower(modalidade) like '%ppp%'`);
          if (mod === 'pcd') whereClauses.push(`lower(modalidade) like '%pcd%'`);
        }
        if (situacaoFilter === 'Reprovado') {
          whereClauses.push(`(nota_discursiva_final_raw IS NULL AND nota_discursiva_final IS NULL)`);
        } else if (situacaoFilter === 'Aprovado') {
          whereClauses.push(`(COALESCE(nota_discursiva_final_raw, nota_discursiva_final) IS NOT NULL)`);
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
    const finalData = recalcPeritoRanks(paged);

    res.json({ data: finalData, total: totalSum });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao carregar candidatos.', detail: err.message });
  }
});

app.get('/api/debug/db-target', async (_req, res) => {
  try {
    if (!connectionString) {
      return res.status(500).json({ message: 'NEON_DATABASE_URL/DATABASE_URL não configurada.' });
    }
    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);

    const runtime = await sql.query(`
      SELECT
        current_database() AS db_name,
        current_schema() AS schema_name,
        current_setting('search_path') AS search_path
    `);
    const columns = await sql.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'agente_pf'
      ORDER BY ordinal_position
    `);
    const sample = await sql.query(`
      SELECT
        to_jsonb(src) ->> 'inscricao' AS inscricao,
        to_jsonb(src) ->> 'nota_discursiva_final' AS nota_discursiva_final,
        to_jsonb(src) ->> 'exame_medico' AS exame_medico,
        to_jsonb(src) ->> 'psicotecnico' AS psicotecnico,
        to_jsonb(src) ->> 'nu_cb' AS nu_cb,
        to_jsonb(src) ->> 'cb' AS cb
      FROM public.agente_pf src
      WHERE to_jsonb(src) ->> 'inscricao' = '10030049'
      LIMIT 1
    `);
    const cbByCargo = {};
    for (const cfg of tableConfigs) {
      const flags = await getTableColumnFlags(sql, cfg.table);
      if (!flags.hasCbColumn) {
        cbByCargo[cfg.table] = { hasCbColumn: false, counts: null };
        continue;
      }
      const counts = await sql.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE cb = 0)::int AS cb0,
          COUNT(*) FILTER (WHERE cb = 1)::int AS cb1,
          COUNT(*) FILTER (WHERE cb IS NULL)::int AS cbnull
        FROM public.${cfg.table}
      `);
      cbByCargo[cfg.table] = { hasCbColumn: true, counts: counts[0] || null };
    }

    const meta = connectionMeta(connectionString);
    const columnNames = columns.map((c) => c.column_name);

    res.json({
      connection: {
        selectedEnv: process.env.NEON_DATABASE_URL ? 'NEON_DATABASE_URL' : 'DATABASE_URL',
        ...meta,
      },
      runtime: runtime[0] || null,
      agentePf: {
        hasCbColumn: columnNames.includes('cb'),
        columns: columnNames,
      },
      cbByCargo,
      sample10030049: sample[0] || null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao diagnosticar conexão.', detail: err.message });
  }
});

app.get('/api/approved', async (_req, res) => {
  const rows = db
    .prepare('SELECT cargo, total_aprovados as totalAprovados, cargos_vagos as cargosVagos FROM approved_by_cargo')
    .all();
  const byCargo = new Map(rows.map((r) => [r.cargo, r]));
  const orderedCargos = Array.from(
    new Set([...approvedCargoTables.map((c) => c.cargo), ...rows.map((r) => r.cargo)])
  );

  let totalsFromClassificacao = null;
  try {
    totalsFromClassificacao = await fetchApprovedTotalsFromClassificacao();
  } catch (err) {
    console.error('[api/approved] falha ao calcular total pela classificação:', err);
  }

  const merged = orderedCargos.map((cargo) => {
    const manual = byCargo.get(cargo) || {};
    const totalAuto = totalsFromClassificacao?.[cargo];
    return {
      cargo,
      totalAprovados:
        totalAuto !== undefined
          ? toNonNegativeInt(totalAuto)
          : toNonNegativeInt(manual.totalAprovados),
      cargosVagos: toNonNegativeInt(manual.cargosVagos),
    };
  });

  res.json(merged);
});

app.put('/api/approved', (req, res) => {
  const payload = req.body;
  if (!Array.isArray(payload)) {
    return res.status(400).json({ message: 'Envie um array de itens.' });
  }

  for (const item of payload) {
    if (
      !item ||
      typeof item.cargo !== 'string' ||
      typeof item.totalAprovados !== 'number' ||
      typeof item.cargosVagos !== 'number'
    ) {
      return res.status(400).json({
        message: 'Formato inválido. Use { cargo: string, totalAprovados: number, cargosVagos: number }',
      });
    }
  }

  const upsert = db.prepare(`
    INSERT INTO approved_by_cargo (cargo, total_aprovados, cargos_vagos)
    VALUES (@cargo, @totalAprovados, @cargosVagos)
    ON CONFLICT(cargo) DO UPDATE SET
      total_aprovados = excluded.total_aprovados,
      cargos_vagos = excluded.cargos_vagos
  `);

  const tx = db.transaction((rows) => {
    rows.forEach((row) => upsert.run(row));
  });

  try {
    tx(payload);
    res.json({ message: 'Dados atualizados com sucesso.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao atualizar dados.' });
  }
});

app.get('/api/news', (_req, res) => {
  const rows = db.prepare('SELECT id, category, title, date, excerpt, link FROM news ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/news', (req, res) => {
  const { category, title, date, excerpt, link } = req.body || {};
  if (![category, title, date, excerpt, link].every(Boolean)) {
    return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
  }
  const stmt = db.prepare(`
    INSERT INTO news (category, title, date, excerpt, link)
    VALUES (@category, @title, @date, @excerpt, @link)
  `);
  const info = stmt.run({ category, title, date, excerpt, link });
  res.status(201).json({ id: info.lastInsertRowid, category, title, date, excerpt, link });
});

app.put('/api/news/:id', (req, res) => {
  const id = Number(req.params.id);
  const { category, title, date, excerpt, link } = req.body || {};
  if (!id) return res.status(400).json({ message: 'ID inválido.' });
  if (![category, title, date, excerpt, link].every(Boolean)) {
    return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
  }
  const stmt = db.prepare(`
    UPDATE news
    SET category = @category, title = @title, date = @date, excerpt = @excerpt, link = @link
    WHERE id = @id
  `);
  const info = stmt.run({ id, category, title, date, excerpt, link });
  if (info.changes === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
  res.json({ id, category, title, date, excerpt, link });
});

app.delete('/api/news/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ message: 'ID inválido.' });
  const stmt = db.prepare('DELETE FROM news WHERE id = ?');
  const info = stmt.run(id);
  if (info.changes === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
  res.json({ message: 'Notícia removida.' });
});

// Turmas (usado no simulador)
app.get('/api/turmas', async (req, res) => {
  try {
    if (!connectionString) {
      return res.status(500).json({ message: 'NEON_DATABASE_URL/DATABASE_URL não configurada.' });
    }
    const turma = req.query.turma ? Number(req.query.turma) : null;
    const cargo = (req.query.cargo ? req.query.cargo.toString() : 'apf').toLowerCase();

    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);

    const where = [];
    if (turma) where.push(`t.turma = ${turma}`);
    if (cargo) where.push(`LOWER(t.cargo) = LOWER('${cargo.replace(/'/g, "''")}')`);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // Apenas APF por enquanto; usa baseQuery para trazer classificações derivadas
    const table = 'agente_pf';
    const base = baseQuery(table);
    const rows = await sql.query(`
      WITH ag AS (${base})
      SELECT
        t.inscricao,
        COALESCE(t.nome, ag.nome) AS nome,
        COALESCE(t.modalidade, ag.modalidade) AS modalidade,
        ag.modalidade AS modalidade_classificacao,
        t.chamada,
        t.subjudice,
        t.final_fila,
        t.eliminado,
        t.turma,
        t.cargo,
        ag.classificacao_ampla,
        ag.classificacao_ppp,
        ag.classificacao_pcd,
        ag.classificacao_geral
      FROM turmas t
      LEFT JOIN ag ON ag.inscricao = t.inscricao::text
      ${whereSql}
    `);

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao carregar turmas.', detail: err.message });
  }
});

// Lista ordenada da turma (aplica proporção 20% PPP, 5% PCD; subjudice vira "SJ")
app.get('/api/turmas/ordenada', async (req, res) => {
  try {
    if (!connectionString) {
      return res.status(500).json({ message: 'NEON_DATABASE_URL/DATABASE_URL não configurada.' });
    }
    const turma = req.query.turma ? Number(req.query.turma) : 1;
    const cargo = (req.query.cargo ? req.query.cargo.toString() : 'apf').toLowerCase();

    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);

    // Carrega turmas + classificações
    const base = baseQuery('agente_pf');
    const rows = await sql.query(`
      WITH ag AS (${base})
      SELECT
        t.inscricao,
        COALESCE(t.nome, ag.nome) AS nome,
        COALESCE(t.modalidade, ag.modalidade) AS modalidade,
        ag.modalidade AS modalidade_classificacao,
        t.chamada,
        t.subjudice,
        t.final_fila,
        t.eliminado,
        t.turma,
        t.cargo,
        ag.classificacao_ampla,
        ag.classificacao_ppp,
        ag.classificacao_pcd,
        ag.classificacao_geral,
        ag.nota_total
      FROM turmas t
      LEFT JOIN ag ON ag.inscricao = t.inscricao::text
      WHERE t.turma = ${turma} AND LOWER(t.cargo) = LOWER('${cargo.replace(/'/g, "''")}')
    `);

    // Helpers
    const modalityFlags = (mod) => {
      const v = (mod || '').toString().toUpperCase();
      return {
        hasAmpla: /(AMPLA|(^|[^A-Z])AC([^A-Z]|$))/.test(v),
        hasPPP: v.includes('PPP'),
        hasPCD: v.includes('PCD'),
      };
    };
    const parseNum = (v) => (v === null || v === undefined ? Number.MAX_SAFE_INTEGER : Number(v));

    // Deduplicate por inscrição
    const seen = new Set();
    const ampla = [];
    const ppp = [];
    const pcd = [];
    const subMap = new Map();

    // Considera apenas não eliminados e não colocados em final de fila
    const vivos = rows.filter((r) => Number(r.eliminado ?? 0) !== 1 && Number(r.final_fila ?? 0) !== 1);

    vivos.forEach((r) => {
      if (seen.has(r.inscricao)) return;
      seen.add(r.inscricao);
      const flags = modalityFlags(r.modalidade);
      const isSub = Number(r.subjudice ?? 0) === 1;
      subMap.set(r.inscricao, isSub);
      // Subjudice não entra nos totalizadores principais (aparece apenas na contagem própria)
      if (isSub) return;
      const baseItem = {
        inscricao: r.inscricao != null ? r.inscricao.toString() : '',
        nome: r.nome,
        modalidade: r.modalidade,
        modalidade_classificacao: r.modalidade_classificacao,
        subjudice: isSub,
        classificacao_ampla: parseNum(r.classificacao_ampla),
        classificacao_ppp: parseNum(r.classificacao_ppp),
        classificacao_pcd: parseNum(r.classificacao_pcd),
        classificacao_geral: parseNum(r.classificacao_geral),
        cargo: r.cargo,
        turma: r.turma,
        nota_total: r.nota_total,
      };

      // Concorrência concomitante: todos entram na lista Ampla também
      ampla.push(baseItem);
      if (flags.hasPCD) {
        pcd.push(baseItem);
      }
      if (flags.hasPPP) {
        ppp.push(baseItem);
      }
    });

    // Ordena cada lista
    const sortBy = (field) => (a, b) => {
      const av = a[field];
      const bv = b[field];
      if (av === bv) return String(a.inscricao || '').localeCompare(String(b.inscricao || ''));
      return av - bv;
    };
    ampla.sort(sortBy('classificacao_ampla'));
    ppp.sort(sortBy('classificacao_ppp'));
    pcd.sort(sortBy('classificacao_pcd'));

    // Alternância oficial: PPP na 3ª, 8ª, 13ª... e PCD na 5ª, 25ª, 45ª...
    const desiredPPPAt = (n) => (n >= 3 ? Math.floor((n - 3) / 5) + 1 : 0); // 3ª, 8ª, 13ª...
    const desiredPCDAt = (n) => (n < 5 ? 0 : n < 25 ? 1 : Math.floor((n - 5) / 20) + 1); // 5ª, 25ª, 45ª...

    const totalTargets = ampla.length;
    const nominalAmplaSlots = Array.from({ length: totalTargets }, (_, i) => i + 1).filter(
      (pos) => desiredPPPAt(pos) === desiredPPPAt(pos - 1) && desiredPCDAt(pos) === desiredPCDAt(pos - 1)
    ).length;
    const entraNaAmplaNominal = (c) => {
      const flags = modalityFlags(c.modalidade_classificacao ?? c.modalidade);
      if (!flags.hasAmpla || (!flags.hasPPP && !flags.hasPCD)) return false;
      const r = Number(c.classificacao_ampla);
      return Number.isFinite(r) && r > 0 && r < Number.MAX_SAFE_INTEGER && r <= nominalAmplaSlots;
    };

    const amplaQueue = [...ampla];
    const pppQueue = ppp.filter((c) => !entraNaAmplaNominal(c));
    const pcdQueue = pcd.filter((c) => !entraNaAmplaNominal(c));

    const ordered = [];
    const used = new Set();
    let calledPPP = 0;
    let calledPCD = 0;

    const pickNext = (list) => {
      while (list.length && used.has(list[0].inscricao)) list.shift();
      if (!list.length) return null;
      const c = list.shift();
      used.add(c.inscricao);
      return c;
    };

    for (let pos = 1; ordered.length < totalTargets; pos++) {
      const reqPPP = desiredPPPAt(pos);
      const reqPCD = desiredPCDAt(pos);

      let cand = null;

      if (calledPPP < reqPPP) {
        cand = pickNext(pppQueue);
        if (cand) calledPPP += 1;
      }

      if (!cand && calledPCD < reqPCD) {
        cand = pickNext(pcdQueue);
        if (cand) calledPCD += 1;
      }

      if (!cand) {
        cand = pickNext(amplaQueue);
      }
      if (!cand) break;

      ordered.push({
        posicao: cand.subjudice ? 'SJ' : ordered.length + 1,
        ...cand,
        nota_total: cand.nota_total,
      });
    }

    // Contagens finais baseadas na lista ordenada (não inclui subjudice nas modalidades)
    const countsOrdered = { ampla: 0, ppp: 0, pcd: 0, subjudice: Array.from(subMap.values()).filter(Boolean).length };
    ordered.forEach((o) => {
      const mod = ((o.modalidade_classificacao ?? o.modalidade) || '').toString().toUpperCase();
      const hasAmpla = mod.includes('AMPLA');
      const hasPPP = mod.includes('PPP');
      const hasPCD = mod.includes('PCD');
      // Para totalizador: combos com AMPLA contam como ampla (PPP+AMPLA, PCD+AMPLA, etc.)
      if (hasAmpla) countsOrdered.ampla += 1;
      else if (hasPPP) countsOrdered.ppp += 1;
      else if (hasPCD) countsOrdered.pcd += 1;
      else countsOrdered.ampla += 1;
    });

    res.json({
      total: ordered.length,
      aprovados: ordered,
      contagens: countsOrdered,
      resumo: {
        configuradas: countsOrdered.ampla + countsOrdered.ppp + countsOrdered.pcd,
        preenchidas: ordered.length,
        vagas_total: rows.length,
        contagens: countsOrdered,
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao montar turma ordenada.', detail: err.message });
  }
});

const port = process.env.PORT || 3001;
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => {
  console.log(`API server running on http://${host}:${port}`);
  if (!connectionString) {
    console.log('NEON_DATABASE_URL/DATABASE_URL não definida - /api/candidates responderá 500 até configurar.');
  } else {
    console.log('Neon conectado? env presente - /api/candidates habilitado.');
  }
});
