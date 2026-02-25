import { getCollection } from './_utils/mongo.js';

const now = () => new Date();
const shouldSeed = process.env.SEED_MONGO !== 'false' && process.env.DISABLE_SEED !== 'true';

const seedApproved = [
  { cargo: 'Delegado de Polícia Federal', totalAprovados: 190, cargosVagos: 350 },
  { cargo: 'Agente de Polícia Federal', totalAprovados: 1718, cargosVagos: 1486 },
  { cargo: 'Escrivão de Polícia Federal', totalAprovados: 488, cargosVagos: 188 },
  { cargo: 'Perito Criminal Federal', totalAprovados: 358, cargosVagos: 102 },
  { cargo: 'Papiloscopista Policial Federal', totalAprovados: 42, cargosVagos: 28 },
].map((item) => ({ ...item, updatedAt: now() }));

export default async function handler(req, res) {
  try {
    const collection = await getCollection('approved_by_cargo');

    if (req.method === 'GET') {
      const count = await collection.countDocuments();
      if (count === 0 && shouldSeed) {
        await collection.insertMany(seedApproved);
      }
      const docs = await collection.find({}).project({ _id: 0 }).toArray();
      return res.status(200).json(docs);
    }

    if (req.method === 'PUT') {
      const payload = req.body;

      if (!Array.isArray(payload)) {
        return res.status(400).json({ message: 'Envie um array de itens.' });
      }

      const stamp = now();
      const ops = payload.map((item) => {
        if (
          typeof item?.cargo !== 'string' ||
          typeof item?.totalAprovados !== 'number' ||
          typeof item?.cargosVagos !== 'number'
        ) {
          throw new Error(
            'Formato inválido. Use { cargo: string, totalAprovados: number, cargosVagos: number }'
          );
        }

        return {
          updateOne: {
            filter: { cargo: item.cargo },
            update: { $set: { ...item, updatedAt: stamp } },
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
