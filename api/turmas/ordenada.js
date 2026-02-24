import { baseQueryAgente, escSql, getNeonSql, numOrHuge } from '../_utils/neonTurmas.js';

const modalityFlags = (mod) => {
  const v = (mod || '').toString().toUpperCase();
  return {
    hasPPP: /(PPP|NEGRO|PRET|PARD)/.test(v),
    hasPCD: /(PCD|DEFIC)/.test(v),
  };
};

const desiredPPPAt = (n) => (n >= 3 ? Math.floor((n - 3) / 5) + 1 : 0); // 3ª, 8ª, 13ª...
const desiredPCDAt = (n) => (n < 5 ? 0 : n < 21 ? 1 : Math.floor((n - 1) / 20) + 1); // 5ª, 21ª, 41ª...

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  try {
    const turma = req.query?.turma ? Number(req.query.turma) : 1;
    const cargo = (req.query?.cargo ? req.query.cargo.toString() : 'apf').toLowerCase();
    const sql = getNeonSql();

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
        ag.classificacao_geral,
        ag.nota_total
      FROM turmas t
      LEFT JOIN ag ON ag.inscricao = t.inscricao::text
      WHERE t.turma = ${Number.isFinite(turma) ? turma : 1}
        AND LOWER(t.cargo) = LOWER('${escSql(cargo)}')
    `);

    const seen = new Set();
    const ampla = [];
    const ppp = [];
    const pcd = [];
    const subMap = new Map();

    const vivos = rows.filter((r) => Number(r.eliminado ?? 0) !== 1 && Number(r.final_fila ?? 0) !== 1);

    for (const r of vivos) {
      const insc = r.inscricao != null ? r.inscricao.toString() : '';
      if (!insc || seen.has(insc)) continue;
      seen.add(insc);

      const flags = modalityFlags(r.modalidade_classificacao ?? r.modalidade);
      const isSub = Number(r.subjudice ?? 0) === 1;
      subMap.set(insc, isSub);
      if (isSub) continue; // subjudice fora dos totalizadores principais

      const item = {
        inscricao: insc,
        nome: r.nome,
        modalidade: r.modalidade,
        modalidade_classificacao: r.modalidade_classificacao,
        subjudice: isSub,
        classificacao_ampla: numOrHuge(r.classificacao_ampla),
        classificacao_ppp: numOrHuge(r.classificacao_ppp),
        classificacao_pcd: numOrHuge(r.classificacao_pcd),
        classificacao_geral: numOrHuge(r.classificacao_geral),
        cargo: r.cargo,
        turma: r.turma,
        nota_total: r.nota_total,
      };

      // Concomitância: todos entram na fila ampla; cotistas também entram em suas filas.
      ampla.push(item);
      if (flags.hasPPP) ppp.push(item);
      if (flags.hasPCD) pcd.push(item);
    }

    const sortBy = (field) => (a, b) => {
      const av = a[field];
      const bv = b[field];
      if (av === bv) return String(a.inscricao || '').localeCompare(String(b.inscricao || ''));
      return av - bv;
    };
    ampla.sort(sortBy('classificacao_ampla'));
    ppp.sort(sortBy('classificacao_ppp'));
    pcd.sort(sortBy('classificacao_pcd'));

    const totalTargets = ampla.length + ppp.length + pcd.length;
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
        cand = pickNext(ppp);
        if (cand) calledPPP += 1;
      }
      if (!cand && calledPCD < reqPCD) {
        cand = pickNext(pcd);
        if (cand) calledPCD += 1;
      }
      if (!cand) cand = pickNext(ampla) || pickNext(ppp) || pickNext(pcd);
      if (!cand) break;

      ordered.push({
        posicao: ordered.length + 1,
        ...cand,
      });
    }

    const countsOrdered = {
      ampla: 0,
      ppp: 0,
      pcd: 0,
      subjudice: Array.from(subMap.values()).filter(Boolean).length,
    };

    for (const o of ordered) {
      const mod = ((o.modalidade_classificacao ?? o.modalidade) || '').toString().toUpperCase();
      const hasAmpla = mod.includes('AMPLA') || /\bAC\b/.test(mod);
      const hasPPP = /(PPP|NEGRO|PRET|PARD)/.test(mod);
      const hasPCD = /(PCD|DEFIC)/.test(mod);
      if (hasAmpla) countsOrdered.ampla += 1;
      else if (hasPPP) countsOrdered.ppp += 1;
      else if (hasPCD) countsOrdered.pcd += 1;
      else countsOrdered.ampla += 1;
    }

    return res.status(200).json({
      total: ordered.length,
      aprovados: ordered,
      contagens: countsOrdered,
      resumo: {
        configuradas: countsOrdered.ampla + countsOrdered.ppp + countsOrdered.pcd,
        preenchidas: ordered.length,
        vagas_total: rows.length,
        contagens: countsOrdered,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: 'Erro ao montar turma ordenada.',
      detail: err?.message || 'Erro interno.',
    });
  }
}

