import { getCollection } from './_utils/mongo.js';
import { getNeonSql } from './_utils/neonTurmas.js';
import { countAprovadosByCargoFromClassificacao } from './candidates.js';

const now = () => new Date();
const shouldSeed = process.env.SEED_MONGO !== 'false' && process.env.DISABLE_SEED !== 'true';
const toNonNegativeInt = (v, fallback = 0) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.trunc(n));
};
const CARGO_TABLES = [
  { cargo: 'Delegado de Polícia Federal', table: 'delegado_pf' },
  { cargo: 'Agente de Polícia Federal', table: 'agente_pf' },
  { cargo: 'Escrivão de Polícia Federal', table: 'escrivao_pf' },
  { cargo: 'Perito Criminal Federal', table: 'perito_pf' },
  { cargo: 'Papiloscopista Policial Federal', table: 'papiloscopista_pf' },
];

const seedApproved = [
  { cargo: 'Delegado de Polícia Federal', totalAprovados: 190, cargosVagos: 350 },
  { cargo: 'Agente de Polícia Federal', totalAprovados: 1718, cargosVagos: 1486 },
  { cargo: 'Escrivão de Polícia Federal', totalAprovados: 488, cargosVagos: 188 },
  { cargo: 'Perito Criminal Federal', totalAprovados: 358, cargosVagos: 102 },
  { cargo: 'Papiloscopista Policial Federal', totalAprovados: 42, cargosVagos: 28 },
].map((item) => ({ ...item, updatedAt: now() }));
const seedByCargo = new Map(seedApproved.map((item) => [item.cargo, item]));

const loadTotalsFromClassificacao = async () => {
  try {
    const sql = getNeonSql();
    const totals = await countAprovadosByCargoFromClassificacao(sql);
    return Object.fromEntries(
      Object.entries(totals || {}).map(([cargo, total]) => [cargo, toNonNegativeInt(total)])
    );
  } catch (err) {
    console.error('[api/approved] falha ao calcular total pela classificação:', err);
    return null;
  }
};

export default async function handler(req, res) {
  try {
    const collection = await getCollection('approved_by_cargo');

    if (req.method === 'GET') {
      const count = await collection.countDocuments();
      if (count === 0 && shouldSeed) {
        await collection.insertMany(seedApproved);
      }
      const docs = await collection.find({}).project({ _id: 0 }).toArray();
      const docsByCargo = new Map(docs.map((doc) => [doc.cargo, doc]));
      const totalsFromClassificacao = await loadTotalsFromClassificacao();
      const cargos = Array.from(
        new Set([...CARGO_TABLES.map((item) => item.cargo), ...docs.map((doc) => doc.cargo)])
      );

      const merged = cargos.map((cargo) => {
        const doc = docsByCargo.get(cargo) || {};
        const seed = seedByCargo.get(cargo) || {};
        const totalAuto = totalsFromClassificacao?.[cargo];
        const totalAprovados =
          totalAuto !== undefined
            ? toNonNegativeInt(totalAuto)
            : toNonNegativeInt(doc.totalAprovados, toNonNegativeInt(seed.totalAprovados));
        const cargosVagos = toNonNegativeInt(doc.cargosVagos, toNonNegativeInt(seed.cargosVagos));
        const bi = doc.bi !== undefined ? toNonNegativeInt(doc.bi) : undefined;
        const macro = doc.macro !== undefined ? toNonNegativeInt(doc.macro) : undefined;

        return {
          cargo,
          totalAprovados,
          cargosVagos,
          ...(bi !== undefined ? { bi } : {}),
          ...(macro !== undefined ? { macro } : {}),
          ...(doc.updatedAt ? { updatedAt: doc.updatedAt } : {}),
        };
      });

      return res.status(200).json(merged);
    }

    if (req.method === 'PUT') {
      const payload = req.body;

      if (!Array.isArray(payload)) {
        return res.status(400).json({ message: 'Envie um array de itens.' });
      }

      const stamp = now();
      const ops = payload.map((item) => {
        if (typeof item?.cargo !== 'string' || item.cargo.trim() === '') {
          throw new Error('Formato inválido. `cargo` é obrigatório.');
        }

        const bi = item?.bi !== undefined ? toNonNegativeInt(item.bi) : undefined;
        const macro = item?.macro !== undefined ? toNonNegativeInt(item.macro) : undefined;
        const cargosVagos =
          item?.cargosVagos !== undefined
            ? toNonNegativeInt(item.cargosVagos)
            : toNonNegativeInt((bi ?? 0) + (macro ?? 0));
        const totalAprovados =
          item?.totalAprovados !== undefined ? toNonNegativeInt(item.totalAprovados) : undefined;

        if (!Number.isFinite(cargosVagos)) {
          throw new Error(
            'Formato inválido. Use { cargo: string, cargosVagos: number } (totalAprovados é automático).'
          );
        }

        const updateDoc = {
          cargo: item.cargo,
          cargosVagos,
          updatedAt: stamp,
        };
        if (bi !== undefined) updateDoc.bi = bi;
        if (macro !== undefined) updateDoc.macro = macro;
        // Mantido por compatibilidade, mas no GET o valor é sobrescrito pelo total automático.
        if (totalAprovados !== undefined) updateDoc.totalAprovados = totalAprovados;

        return {
          updateOne: {
            filter: { cargo: item.cargo },
            update: { $set: updateDoc },
            upsert: true,
          },
        };
      });

      if (ops.length) {
        await collection.bulkWrite(ops);
      }

      return res.status(200).json({ message: 'Dados atualizados com sucesso.' });
    }

    res.setHeader('Allow', ['GET', 'PUT']);
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
