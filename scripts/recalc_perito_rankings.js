import { getNeonSql } from '../api/_utils/neonTurmas.js';

const sql = getNeonSql();
const shouldApply = process.argv.includes('--apply');

const diffQuery = `
WITH new_ac AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_ac ASC, inscricao ASC
    ) AS new_rk_ac
  FROM public.perito_pf
  WHERE COALESCE(rk_ac, 0) > 0
),
new_ppp AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_ppp ASC, inscricao ASC
    ) AS new_rk_ppp
  FROM public.perito_pf
  WHERE COALESCE(rk_ppp, 0) > 0
),
new_pcd AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_pcd ASC, inscricao ASC
    ) AS new_rk_pcd
  FROM public.perito_pf
  WHERE COALESCE(rk_pcd, 0) > 0
)
SELECT
  p.area,
  p.inscricao,
  p.nome,
  p.modalidade,
  p.nota_final,
  p.prova_titulos,
  p.rk_ac,
  COALESCE(a.new_rk_ac, 0) AS new_rk_ac,
  p.rk_ppp,
  COALESCE(ppp.new_rk_ppp, 0) AS new_rk_ppp,
  p.rk_pcd,
  COALESCE(pcd.new_rk_pcd, 0) AS new_rk_pcd
FROM public.perito_pf p
LEFT JOIN new_ac a ON a.inscricao = p.inscricao
LEFT JOIN new_ppp ppp ON ppp.inscricao = p.inscricao
LEFT JOIN new_pcd pcd ON pcd.inscricao = p.inscricao
WHERE p.rk_ac <> COALESCE(a.new_rk_ac, 0)
   OR p.rk_ppp <> COALESCE(ppp.new_rk_ppp, 0)
   OR p.rk_pcd <> COALESCE(pcd.new_rk_pcd, 0)
ORDER BY p.area, COALESCE(a.new_rk_ac, 999999), COALESCE(ppp.new_rk_ppp, 999999), p.inscricao
`;

const updateQuery = `
WITH new_ac AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_ac ASC, inscricao ASC
    ) AS new_rk_ac
  FROM public.perito_pf
  WHERE COALESCE(rk_ac, 0) > 0
),
new_ppp AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_ppp ASC, inscricao ASC
    ) AS new_rk_ppp
  FROM public.perito_pf
  WHERE COALESCE(rk_ppp, 0) > 0
),
new_pcd AS (
  SELECT
    inscricao,
    ROW_NUMBER() OVER (
      PARTITION BY area
      ORDER BY nota_final DESC NULLS LAST, rk_pcd ASC, inscricao ASC
    ) AS new_rk_pcd
  FROM public.perito_pf
  WHERE COALESCE(rk_pcd, 0) > 0
),
merged AS (
  SELECT
    p.inscricao,
    COALESCE(a.new_rk_ac, 0) AS new_rk_ac,
    COALESCE(ppp.new_rk_ppp, 0) AS new_rk_ppp,
    COALESCE(pcd.new_rk_pcd, 0) AS new_rk_pcd
  FROM public.perito_pf p
  LEFT JOIN new_ac a ON a.inscricao = p.inscricao
  LEFT JOIN new_ppp ppp ON ppp.inscricao = p.inscricao
  LEFT JOIN new_pcd pcd ON pcd.inscricao = p.inscricao
)
UPDATE public.perito_pf p
SET
  rk_ac = m.new_rk_ac,
  rk_ppp = m.new_rk_ppp,
  rk_pcd = m.new_rk_pcd
FROM merged m
WHERE p.inscricao = m.inscricao
  AND (
    p.rk_ac <> m.new_rk_ac
    OR p.rk_ppp <> m.new_rk_ppp
    OR p.rk_pcd <> m.new_rk_pcd
  )
RETURNING p.area, p.inscricao, p.nome, p.modalidade, p.nota_final, p.rk_ac, p.rk_ppp, p.rk_pcd
`;

const summarizeByArea = (rows, currentKey, nextKey) => {
  const map = new Map();
  for (const row of rows) {
    const key = String(row.area);
    const bucket = map.get(key) || { area: row.area, changed: 0, movedUp: 0, movedDown: 0 };
    bucket.changed += 1;
    const before = Number(row[currentKey] || 0);
    const after = Number(row[nextKey] || 0);
    if (before > 0 && after > 0 && after < before) bucket.movedUp += 1;
    if (before > 0 && after > 0 && after > before) bucket.movedDown += 1;
    map.set(key, bucket);
  }
  return Array.from(map.values()).sort((a, b) => a.area - b.area);
};

const main = async () => {
  const diffRows = await sql.query(diffQuery);

  console.log(`Perito: ${diffRows.length} registros com ranking alterado.`);
  if (diffRows.length === 0) {
    console.log('Nenhuma mudança necessária.');
    return;
  }

  const acSummary = summarizeByArea(diffRows.filter((row) => Number(row.rk_ac) !== Number(row.new_rk_ac)), 'rk_ac', 'new_rk_ac');
  const pppSummary = summarizeByArea(diffRows.filter((row) => Number(row.rk_ppp) !== Number(row.new_rk_ppp)), 'rk_ppp', 'new_rk_ppp');
  const pcdSummary = summarizeByArea(diffRows.filter((row) => Number(row.rk_pcd) !== Number(row.new_rk_pcd)), 'rk_pcd', 'new_rk_pcd');

  console.log('Resumo AC por área:', JSON.stringify(acSummary, null, 2));
  console.log('Resumo PPP por área:', JSON.stringify(pppSummary, null, 2));
  console.log('Resumo PCD por área:', JSON.stringify(pcdSummary, null, 2));

  console.log('Amostra de mudanças:');
  for (const row of diffRows.slice(0, 20)) {
    console.log(JSON.stringify({
      area: row.area,
      inscricao: row.inscricao,
      nome: row.nome,
      modalidade: row.modalidade,
      nota_final: row.nota_final,
      prova_titulos: row.prova_titulos,
      rk_ac: `${row.rk_ac} -> ${row.new_rk_ac}`,
      rk_ppp: `${row.rk_ppp} -> ${row.new_rk_ppp}`,
      rk_pcd: `${row.rk_pcd} -> ${row.new_rk_pcd}`,
    }));
  }

  if (!shouldApply) {
    console.log('Dry-run concluído. Rode com --apply para gravar no Neon.');
    return;
  }

  const updatedRows = await sql.query(updateQuery);
  console.log(`Atualização aplicada. ${updatedRows.length} linhas gravadas.`);
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
