import { baseQueryAgente, escSql, getNeonSql } from './_utils/neonTurmas.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  try {
    const turma = req.query?.turma ? Number(req.query.turma) : null;
    const cargo = (req.query?.cargo ? req.query.cargo.toString() : 'apf').toLowerCase();
    const sql = getNeonSql();

    const where = [];
    if (Number.isFinite(turma) && turma) where.push(`t.turma = ${turma}`);
    if (cargo) where.push(`LOWER(t.cargo) = LOWER('${escSql(cargo)}')`);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const rows = await sql.query(`
      WITH ag AS (${baseQueryAgente()})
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
      FROM public.turmas t
      LEFT JOIN ag ON ag.inscricao = t.inscricao::text
      ${whereSql}
    `);

    return res.status(200).json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: 'Erro ao carregar turmas.',
      detail: err?.message || 'Erro interno.',
    });
  }
}
