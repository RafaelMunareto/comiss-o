import { ObjectId } from 'mongodb';
import { getCollection } from '../_utils/mongo.js';

function toDate(value) {
  // suporta formatos DD/MM/AAAA ou ISO; retorna Date ou null
  if (!value || typeof value !== 'string') return null;

  if (value.includes('/')) {
    const [d, m, y] = value.split('/').map(Number);
    if (d && m && y) return new Date(y, m - 1, d);
  }

  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

const seedNews = [
  {
    category: 'Mobilização',
    title: 'Solicitação do decreto presidencial para convocação de excedentes',
    date: '22/01/2026',
    excerpt: 'Campanha reforça a urgência de um decreto presidencial diante de 2.400 cargos vagos e promessa de mais 1.000 vagas.',
    link: 'https://www.instagram.com/p/DT09SuSia7R/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com SINPOFESC',
    date: '22/01/2026',
    excerpt: 'Sinpofesc acolhe pautas da comissão e se compromete a encaminhar demandas; encontro contou com presença de Anderson e Maurício.',
    link: 'https://www.instagram.com/p/DT1IXdnCdxf/',
  },
  {
    category: 'Reunião',
    title: 'Reunião Associação Nacional dos Peritos Criminais Federais (APCF)',
    date: '21/01/2026',
    excerpt: 'Reunião produtiva com a APCF, reforçando apoio ao chamamento dos aprovados e a parceria com a comissão.',
    link: 'https://www.instagram.com/p/DTxV_0HDubb/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Sindicato dos Policiais Federais do Mato Grosso do Sul (SINPEF/MS)',
    date: '20/01/2026',
    excerpt: 'SINPEF/MS manifesta apoio formal à convocação de todos os aprovados, reforçando a mobilização por mais excedentes.',
    link: 'https://www.instagram.com/p/DTvOHrEjcvu/',
  },
  {
    category: 'Notícia',
    title: 'PF formaliza pedido de excedentes',
    date: '19/01/2026',
    excerpt: 'Pedido oficial para mais 1.000 excedentes protocolado pela PF; detalhes serão divulgados no blog do Direção.',
    link: 'https://www.instagram.com/p/DTsmBNckXhw/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Sindicato dos Policiais Federais de Pernambuco (@sinpefpe_oficial)',
    date: '16/01/2026',
    excerpt: 'Encontro alinhado: apoio à convocação de todos, ampliação de turmas e avanços no decreto presidencial.',
    link: 'https://www.instagram.com/p/DTi5beFCRzs/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com o Ministro da Justiça – Ricardo Lewandowski',
    date: '10/12/2025',
    excerpt: 'Comissão reforça necessidade de 2.000 novos policiais; ministro demonstra apoio ao reforço do efetivo.',
    link: 'https://www.instagram.com/p/DSGUYlSiW7Z/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – PT, Reimont',
    date: '03/12/2025',
    excerpt: 'Deputado reafirma apoio à quebra da cláusula de barreira e à convocação de todos os aprovados.',
    link: 'https://www.instagram.com/p/DR0qUh2CQ7y/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – Republicanos, Aluísio Men',
    date: '03/12/2025',
    excerpt: 'Compromisso reforçado com a convocação de aprovados e excedentes; apoio político renovado.',
    link: 'https://www.instagram.com/p/DR0GSirjxRS/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Diretor FENAPEF – Flávio Werneck',
    date: '25/11/2025',
    excerpt: 'Reunião estratégica com a FENAPEF para abrir portas e fortalecer a pauta da comissão junto à PF.',
    link: 'https://www.instagram.com/p/DRnPEA9idBm/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Senador Paulo Paim',
    date: '25/11/2025',
    excerpt: 'Senador declara apoio, oferece ponte com demais parlamentares e aponta cenário favorável à convocação.',
    link: 'https://www.instagram.com/p/DRk4GWZiTPT/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – Romero Rodrigues',
    date: '25/11/2025',
    excerpt: 'Relator da LOA em segurança confirma apoio: previsão de 3 turmas em 2026 e ~2 mil novos policiais.',
    link: 'https://www.instagram.com/p/DRhzUGmiXWL/',
  },
  {
    category: 'Declaração',
    title: 'Declaração do Diretor-Geral da Polícia Federal, Andrei Rodrigues',
    date: '18/11/2025',
    excerpt: 'DG reafirma chamada de 2.000 policiais e reconhece necessidade de cobrir vagas além do previsto.',
    link: 'https://www.instagram.com/p/DRMzFyajWq3/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Delegados',
    date: '14/11/2025',
    excerpt: 'Delegados Helena de Rezende e Anderson Pereira destacam modernização, ética e apoio à formação dos futuros policiais.',
    link: 'https://www.instagram.com/p/DRDW6u7CaQ9/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Coordenação Geral da Diretoria Geral de Pessoal da PF',
    date: '11/11/2025',
    excerpt: 'DGP sinaliza até 2.000 novos policiais até fim de 2026, com 3 turmas previstas e 630 agentes no primeiro CFP.',
    link: 'https://www.instagram.com/p/DQ7lGByiWae/',
  },
];

const shouldSeed = process.env.SEED_MONGO !== 'false' && process.env.DISABLE_SEED !== 'true';

const buildIdFilter = (id) => {
  if (!id) return null;
  // Tenta casar tanto ObjectId quanto string literal para cobrir docs já existentes
  try {
    const objectId = new ObjectId(id);
    return { _id: { $in: [objectId, id] } };
  } catch {
    return { _id: id };
  }
};

export default async function handler(req, res) {
  try {
    const collection = await getCollection('news');

    if (req.method === 'GET') {
      const count = await collection.countDocuments();
      if (count === 0 && shouldSeed) {
        const withSortDate = seedNews.map(n => ({
          ...n,
          sortDate: toDate(n.date) || new Date(),
        }));
        await collection.insertMany(withSortDate);
      }

      const docs = await collection
        .find({})
        .sort({ sortDate: -1, _id: -1 })
        .toArray();

      const mapped = docs.map(({ _id, ...rest }) => ({
        id: _id.toString(),
        ...rest,
      }));

      return res.status(200).json(mapped);
    }

    if (req.method === 'POST') {
      const { category, title, date, excerpt, link } = req.body || {};

      if (![category, title, date, excerpt, link].every(Boolean)) {
        return res.status(400).json({
          message: 'Campos obrigatórios: category, title, date, excerpt, link',
        });
      }

      const sortDate = toDate(date) || new Date();

      const result = await collection.insertOne({
        category,
        title,
        date,
        excerpt,
        link,
        sortDate,
      });

      return res.status(201).json({
        id: result.insertedId.toString(),
        category,
        title,
        date,
        excerpt,
        link,
      });
    }

    if (req.method === 'PUT') {
      const { category, title, date, excerpt, link, id } = req.body || {};
      const targetId = id || req.query.id;

      if (!targetId) {
        return res.status(400).json({ message: 'ID obrigatório' });
      }

      if (![category, title, date, excerpt, link].every(Boolean)) {
        return res.status(400).json({
          message: 'Campos obrigatórios: category, title, date, excerpt, link',
        });
      }

      const filter = buildIdFilter(targetId);
      if (!filter) {
        return res.status(400).json({ message: 'ID inválido.' });
      }

      const sortDate = toDate(date) || new Date();

      // updateOne + findOne para evitar retornos nulos de findOneAndUpdate em providers compatíveis
      const updateResult = await collection.updateOne(filter, {
        $set: { category, title, date, excerpt, link, sortDate },
      });

      if (updateResult.matchedCount === 0) {
        return res.status(404).json({ message: 'Notícia não encontrada.' });
      }

      const updated = await collection.findOne(filter);
      if (!updated) {
        return res.status(200).json({ id: targetId, category, title, date, excerpt, link });
      }

      const { _id, ...rest } = updated;
      return res.status(200).json({ id: _id.toString(), ...rest });
    }

    if (req.method === 'DELETE') {
      const targetId = req.query.id || (req.body && req.body.id);

      if (!targetId) {
        return res.status(400).json({ message: 'ID obrigatório' });
      }

      const filter = buildIdFilter(targetId);
      if (!filter) {
        return res.status(400).json({ message: 'ID inválido.' });
      }

      const result = await collection.deleteOne(filter);

      if (result.deletedCount === 0) {
        return res.status(404).json({ message: 'Notícia não encontrada.' });
      }

      return res.status(200).json({ message: 'Notícia removida.' });
    }

    res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
    return res.status(405).end('Method Not Allowed');
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Erro interno.' });
  }
}
