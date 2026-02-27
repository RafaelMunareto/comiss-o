import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

let envLoaded = false;

function loadEnv() {
  if (envLoaded) return;
  envLoaded = true;
  const __dirnameLocal = path.dirname(fileURLToPath(import.meta.url));
  const envPath = path.join(__dirnameLocal, '..', '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    if (!line || line.trim().startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

export function getNeonSql() {
  loadEnv();
  const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('NEON_DATABASE_URL ou DATABASE_URL não configurada para conectar ao Neon.');
  }
  const normalized = connectionString.replace(/^postgresql:\/\//i, 'postgres://');
  return neon(normalized);
}

// Base usada nas rotas de turmas (APF). Mantida alinhada ao server/index.js.
export const baseQueryAgente = () => `
  WITH base AS (
    SELECT
      COALESCE((to_jsonb(src) ->> 'id')::int, ROW_NUMBER() OVER ()) AS id,
      to_jsonb(src) ->> 'inscricao' AS inscricao,
      to_jsonb(src) ->> 'nome' AS nome,
      COALESCE(to_jsonb(src) ->> 'modalidade', 'Ampla') AS modalidade,
      (to_jsonb(src) ->> 'nota_objetiva')::numeric AS nota_objetiva_raw,
      (to_jsonb(src) ->> 'nota_discursiva_provisoria')::numeric AS nota_discursiva_provisoria_raw,
      (to_jsonb(src) ->> 'nota_discursiva_final')::numeric AS nota_discursiva_final_raw,
      (to_jsonb(src) ->> 'subjudice')::int AS subjudice_raw,
      (to_jsonb(src) ->> 'sub_judice')::int AS sub_judice_raw,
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
    FROM public.agente_pf src
  )
  SELECT
    id,
    inscricao,
    nome,
    modalidade,
    COALESCE(subjudice_raw, sub_judice_raw) AS subjudice,
    nota_total,
    ROW_NUMBER() OVER (ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) AS classificacao_geral,
    CASE WHEN modalidade_base = 'Ampla' THEN ROW_NUMBER() OVER (PARTITION BY modalidade_base ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_ampla,
    CASE WHEN modalidade_base = 'PPP' THEN ROW_NUMBER() OVER (PARTITION BY modalidade_base ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_ppp,
    CASE WHEN modalidade_base = 'PCD' THEN ROW_NUMBER() OVER (PARTITION BY modalidade_base ORDER BY nota_total DESC, nota_objetiva DESC, nome ASC) END AS classificacao_pcd
  FROM base
  ORDER BY classificacao_geral
`;

export const escSql = (v) => String(v ?? '').replace(/'/g, "''");

export const numOrHuge = (v) => (v === null || v === undefined ? Number.MAX_SAFE_INTEGER : Number(v));
