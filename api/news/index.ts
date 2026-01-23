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
  try {
    const collection = await getCollection<NewsDoc>('news');

    if (req.method === 'GET') {
      const docs = await collection.find({}).sort({ _id: -1 }).project({ }).toArray();
      return res.status(200).json(docs);
    }

    if (req.method === 'POST') {
      const { category, title, date, excerpt, link } = req.body || {};
      if (![category, title, date, excerpt, link].every(Boolean)) {
        return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
      }
      const result = await collection.insertOne({ category, title, date, excerpt, link });
      return res.status(201).json({ _id: result.insertedId, category, title, date, excerpt, link });
    }

    res.setHeader('Allow', 'GET,POST');
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
