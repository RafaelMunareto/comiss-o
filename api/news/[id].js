import { ObjectId } from 'mongodb';
import { getCollection } from '../_utils/mongo.js';

function toDate(value) {
  if (!value || typeof value !== 'string') return null;
  if (value.includes('/')) {
    const [d, m, y] = value.split('/').map(Number);
    if (d && m && y) return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export default async function handler(req, res) {
  const method = (req.method || '').toUpperCase();
  let { id } = req.query;
  if (Array.isArray(id)) id = id[0];
  if (!id) return res.status(400).json({ message: 'ID inválido.' });

  try {
    const collection = await getCollection('news');

    if (method === 'OPTIONS') {
      res.setHeader('Allow', ['PUT', 'DELETE', 'OPTIONS']);
      return res.status(200).end();
    }

    if (method === 'PUT') {
      const { category, title, date, excerpt, link } = req.body || {};
      if (![category, title, date, excerpt, link].every(Boolean)) {
        return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
      }
      const sortDate = toDate(date) || new Date();
      const result = await collection.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { category, title, date, excerpt, link, sortDate } },
        { returnDocument: 'after' }
      );
      if (!result.value) return res.status(404).json({ message: 'Notícia não encontrada.' });
      const { _id, ...rest } = result.value;
      return res.status(200).json({ id: _id.toString(), ...rest });
    }

    if (method === 'DELETE') {
      const result = await collection.deleteOne({ _id: new ObjectId(id) });
      if (result.deletedCount === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
      return res.status(200).json({ message: 'Notícia removida.' });
    }

    res.setHeader('Allow', ['PUT', 'DELETE', 'OPTIONS']);
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
