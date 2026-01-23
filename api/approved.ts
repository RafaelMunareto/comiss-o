import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getCollection } from './_utils/mongo';

type ApprovedDoc = {
  cargo: string;
  totalAprovados: number;
  cargosVagos: number;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const collection = await getCollection<ApprovedDoc>('approved_by_cargo');

    if (req.method === 'GET') {
      const docs = await collection.find({}).project({ _id: 0 }).toArray();
      return res.status(200).json(docs);
    }

    if (req.method === 'PUT') {
      const payload = req.body;
      if (!Array.isArray(payload)) {
        return res.status(400).json({ message: 'Envie um array de itens.' });
      }

      const ops = [];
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
        ops.push({
          updateOne: {
            filter: { cargo: item.cargo },
            update: { $set: item },
            upsert: true,
          },
        });
      }

      if (ops.length) {
        await collection.bulkWrite(ops);
      }

      return res.status(200).json({ message: 'Dados atualizados com sucesso.' });
    }

    res.setHeader('Allow', 'GET,PUT');
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
