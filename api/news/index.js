const { getCollection } = require('../_utils/mongo');

module.exports = async function handler(req, res) {
  try {
    const collection = await getCollection('news');

    if (req.method === 'GET') {
      const docs = await collection.find({}).sort({ _id: -1 }).toArray();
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
};
