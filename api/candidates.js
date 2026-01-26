import { neon } from '@neondatabase/serverless';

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
      to_jsonb(src) ->> 'piscotecnico' AS piscotecnico,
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
    nota_objetiva,
    nota_discursiva,
    nota_total,
    taf,
    exame_medico,
    piscotecnico,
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

const normalizeStatus = (value) => {
  if (!value) return 'Pendente';
  const normalized = value.toString().toLowerCase();
  if (normalized.includes('aprov')) return 'Aprovado';
  if (normalized.includes('reprov') || normalized.includes('elim')) return 'Reprovado';
  return value;
};

const mapCargo = (table, area) => {
  if (table !== 'perito_pf') return tableConfigs.find((item) => item.table === table)?.cargo || table;
  return peritoAreaToCargo[area?.trim?.() || ''] || `Perito Criminal Federal – ${area || 'Área'}`;
};

const mapRow = (row, config) => {
  const modalidadeBase = normalizeModalidade(row.modalidade);
  const classificacaoModalidade =
    modalidadeBase === 'Ampla'
      ? row.classificacao_ampla
      : modalidadeBase === 'PPP'
      ? row.classificacao_ppp
      : modalidadeBase === 'PCD'
      ? row.classificacao_pcd
      : row.classificacao_indigena;

  return {
    id: Number(config.offset) + Number(row.id),
    inscricao: String(row.inscricao),
    nome: row.nome,
    cargo: mapCargo(config.table, row.area),
    area: row.area,
    modalidade: modalidadeBase,
    modalidadeOriginal: row.modalidade,
    classificacaoGeral: row.classificacao_geral,
    classificacaoModalidade: classificacaoModalidade || row.classificacao_geral,
    classificacaoAmpla: row.classificacao_ampla || null,
    classificacaoPPP: row.classificacao_ppp || null,
    classificacaoPCD: row.classificacao_pcd || null,
    classificacaoIndigena: row.classificacao_indigena || null,
    notaObjetiva: row.nota_objetiva_raw !== null && row.nota_objetiva_raw !== undefined ? Number(row.nota_objetiva_raw) : Number(row.nota_objetiva ?? 0),
    notaDiscursiva: Number(row.nota_discursiva ?? 0),
    notaDiscursivaProvisoria: row.nota_discursiva_provisoria_raw !== null && row.nota_discursiva_provisoria_raw !== undefined ? Number(row.nota_discursiva_provisoria_raw) : null,
    notaDiscursivaFinal: row.nota_discursiva_final_raw !== null && row.nota_discursiva_final_raw !== undefined ? Number(row.nota_discursiva_final_raw) : null,
    notaTotal: Number(row.nota_total ?? 0),
    provaTitulos: row.prova_titulos !== null && row.prova_titulos !== undefined ? Number(row.prova_titulos) : null,
    situacao: 'Aprovado',
    situacaoFinal: 'Aprovado',
    fases: {
      objetiva: { status: 'Aprovado', nota: Number(row.nota_objetiva ?? 0) },
      discursiva: { status: 'Aprovado', nota: Number(row.nota_discursiva ?? 0) },
      taf: { status: normalizeStatus(row.taf) },
      examesMedicos: { status: normalizeStatus(row.exame_medico) },
      biopsicossocial: { status: 'Pendente' },
      heteroidentificacao: { status: 'Pendente' },
      psicotecnico: { status: normalizeStatus(row.piscotecnico) },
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
    const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
    const sql = neon(normalized);
    const cargoQuery = req.query.cargo?.toString().toLowerCase();

    const selectedConfigs = cargoQuery
      ? tableConfigs.filter(
          (c) =>
            c.cargo.toLowerCase() === cargoQuery ||
            c.table.toLowerCase() === cargoQuery ||
            c.cargo.toLowerCase().includes(cargoQuery)
        )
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
    return res.status(200).json(flattened);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro ao carregar candidatos.', detail: err.message });
  }
}
