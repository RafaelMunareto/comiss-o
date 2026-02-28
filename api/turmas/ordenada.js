import { baseQueryAgente, escSql, getNeonSql, numOrHuge } from '../_utils/neonTurmas.js';

const modalityFlags = (mod) => {
  const v = (mod || '').toString().toUpperCase();
  return {
    hasAmpla: /(AMPLA|(^|[^A-Z])AC([^A-Z]|$))/.test(v),
    hasPPP: /(PPP|NEGRO|PRET|PARD)/.test(v),
    hasPCD: /(PCD|DEFIC)/.test(v),
  };
};

const desiredPPPAt = (n) => (n >= 3 ? Math.floor((n - 3) / 5) + 1 : 0); // 3ª, 8ª, 13ª...
const desiredPCDAt = (n) => (n < 5 ? 0 : n < 25 ? 1 : Math.floor((n - 5) / 20) + 1); // 5ª, 25ª, 45ª...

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
        t.rk AS rk_simulador,
        ag.classificacao_ampla,
        ag.classificacao_ppp,
        ag.classificacao_pcd,
        ag.classificacao_geral,
        ag.nota_total
      FROM public.turmas t
      LEFT JOIN ag ON ag.inscricao = t.inscricao::text
      WHERE t.turma = ${Number.isFinite(turma) ? turma : 1}
        AND LOWER(t.cargo) = LOWER('${escSql(cargo)}')
    `);

    const ampla = [];
    const ppp = [];
    const pcd = [];
    const subMap = new Map();

    const vivos = rows.filter((r) => Number(r.eliminado ?? 0) !== 1 && Number(r.final_fila ?? 0) !== 1);

    const rowsByInscricao = new Map();
    for (const r of vivos) {
      const insc = r.inscricao != null ? r.inscricao.toString() : '';
      if (!insc) continue;
      if (!rowsByInscricao.has(insc)) rowsByInscricao.set(insc, []);
      rowsByInscricao.get(insc).push(r);
    }

    const rkFromSim = (candidateRows, matcher) => {
      let best = null;
      for (const r of candidateRows) {
        if (!matcher((r.modalidade || '').toString().toUpperCase())) continue;
        const rk = Number(r.rk_simulador);
        if (!Number.isFinite(rk) || rk <= 0) continue;
        if (best === null || rk < best) best = rk;
      }
      return best;
    };

    for (const [insc, candidateRows] of rowsByInscricao.entries()) {
      const baseRow = candidateRows[0];
      const flags = modalityFlags(baseRow.modalidade_classificacao ?? baseRow.modalidade);
      const isSub = candidateRows.some((r) => Number(r.subjudice ?? 0) === 1);
      subMap.set(insc, isSub);
      if (isSub) continue; // subjudice fora dos totalizadores principais

      const rkAmplaSim = rkFromSim(candidateRows, (m) => /(AMPLA|(^|[^A-Z])AC([^A-Z]|$))/.test(m));
      const rkPPPSim = rkFromSim(candidateRows, (m) => /(PPP|NEGRO|PRET|PARD)/.test(m));
      const rkPCDSim = rkFromSim(candidateRows, (m) => /(PCD|DEFIC)/.test(m));
      const rkAnySim = rkFromSim(candidateRows, () => true);

      const item = {
        inscricao: insc,
        nome: baseRow.nome,
        modalidade: baseRow.modalidade,
        modalidade_classificacao: baseRow.modalidade_classificacao,
        subjudice: isSub,
        classificacao_ampla: numOrHuge(rkAmplaSim ?? baseRow.classificacao_ampla),
        classificacao_ppp: numOrHuge(rkPPPSim ?? baseRow.classificacao_ppp),
        classificacao_pcd: numOrHuge(rkPCDSim ?? baseRow.classificacao_pcd),
        classificacao_geral: numOrHuge(rkAmplaSim ?? rkAnySim ?? baseRow.classificacao_geral),
        cargo: baseRow.cargo,
        turma: baseRow.turma,
        nota_total: baseRow.nota_total,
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
      if (!cand) cand = pickNext(amplaQueue);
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
      // Na T1 ordenada, `modalidade` é a lista/slot efetivamente chamada (AMPLA/PPP/PCD).
      const slot = (o.modalidade || '').toString().toUpperCase();
      if (slot === 'PPP') countsOrdered.ppp += 1;
      else if (slot === 'PCD') countsOrdered.pcd += 1;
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
