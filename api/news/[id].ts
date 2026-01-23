import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ObjectId } from 'mongodb';
import { getCollection } from '../_utils/mongo';

type NewsDoc = {
  _id?: ObjectId;
  category: string;
  title: string;
  date: string;
  excerpt: string;
  link: string;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { id } = req.query;
  if (!id || Array.isArray(id)) {
    return res.status(400).json({ message: 'ID inválido.' });
  }

  let objectId: ObjectId;
  try {
    objectId = new ObjectId(id);
  } catch {
    return res.status(400).json({ message: 'ID inválido.' });
  }

  try {
    const collection = await getCollection<NewsDoc>('news');

    if (req.method === 'PUT') {
      const { category, title, date, excerpt, link } = req.body || {};
      if (![category, title, date, excerpt, link].every(Boolean)) {
        return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
      }
      const result = await collection.findOneAndUpdate(
        { _id: objectId },
        { $set: { category, title, date, excerpt, link } },
        { returnDocument: 'after' }
      );
      if (!result.value) return res.status(404).json({ message: 'Notícia não encontrada.' });
      return res.status(200).json(result.value);
    }

    if (req.method === 'DELETE') {
      const result = await collection.deleteOne({ _id: objectId });
      if (result.deletedCount === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
      return res.status(200).json({ message: 'Notícia removida.' });
    }

    res.setHeader('Allow', 'PUT,DELETE');
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
