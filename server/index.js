import express from 'express';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'app.db');
const connectionString = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS approved_by_cargo (
      id INTEGER PRIMARY KEY,
      cargo TEXT NOT NULL,
      total_aprovados INTEGER NOT NULL,
      cargos_vagos INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_approved_cargo_unique ON approved_by_cargo(cargo);
    CREATE TABLE IF NOT EXISTS news (
      id INTEGER PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      link TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const count = db.prepare('SELECT COUNT(1) as total FROM approved_by_cargo').get().total;
  if (count === 0) {
    const seed = db.prepare(`
      INSERT INTO approved_by_cargo (cargo, total_aprovados, cargos_vagos)
      VALUES (?, ?, ?)
    `);
    const seedData = [
      ['Delegado de Polícia Federal', 190, 350],
      ['Agente de Polícia Federal', 1718, 1486],
      ['Escrivão de Polícia Federal', 543, 466],
      ['Perito Criminal Federal', 358, 102],
      ['Papiloscopista Policial Federal', 71, 38],
    ];
    const transaction = db.transaction((rows) => rows.forEach((row) => seed.run(...row)));
    transaction(seedData);
  }

  const newsCount = db.prepare('SELECT COUNT(1) as total FROM news').get().total;
  if (newsCount === 0) {
    const seedNews = db.prepare(`
      INSERT INTO news (category, title, date, excerpt, link)
      VALUES (?, ?, ?, ?, ?)
    `);
    const seedNewsData = [
      ['Reunião', 'Reunião Associação Nacional dos Peritos Criminais Federais (APCF)', '21/01/2026', 'Reunião produtiva com a APCF, reforçando apoio ao chamamento dos aprovados e a parceria com a comissão.', 'https://www.instagram.com/p/DTxV_0HDubb/'],
      ['Reunião', 'Reunião com Sindicato dos Policiais Federais do Mato Grosso do Sul (SINPEF/MS)', '20/01/2026', 'SINPEF/MS manifesta apoio formal à convocação de todos os aprovados, reforçando a mobilização por mais excedentes.', 'https://www.instagram.com/p/DTvOHrEjcvu/'],
      ['Notícia', 'PF formaliza pedido de excedentes', '19/01/2026', 'Pedido oficial para mais 1.000 excedentes protocolado pela PF; detalhes serão divulgados no blog do Direção.', 'https://www.instagram.com/p/DTsmBNckXhw/'],
      ['Reunião', 'Reunião com Sindicato dos Policiais Federais de Pernambuco (@sinpefpe_oficial)', '16/01/2026', 'Encontro alinhado: apoio à convocação de todos, ampliação de turmas e avanços no decreto presidencial.', 'https://www.instagram.com/p/DTi5beFCRzs/'],
      ['Vídeo Campanha', 'Solicitação do decreto presidencial para convocação de excedentes', '22/01/2026', 'Campanha reforça a urgência de um decreto presidencial diante de 2.400 cargos vagos e promessa de mais 1.000 vagas.', 'https://www.instagram.com/p/DT09SuSia7R/'],
      ['Reunião', 'Reunião com SINPOFESC', '22/01/2026', 'Sinpofesc acolhe pautas da comissão e se compromete a encaminhar demandas; encontro contou com presença de Anderson e Maurício.', 'https://www.instagram.com/p/DT1IXdnCdxf/'],
    ];
    const txNews = db.transaction((rows) => rows.forEach((row) => seedNews.run(...row)));
    txNews(seedNewsData);
  }
}

initDb();

const app = express();
app.use(express.json());

app.get('/api/approved', (_req, res) => {
  const rows = db
    .prepare('SELECT cargo, total_aprovados as totalAprovados, cargos_vagos as cargosVagos FROM approved_by_cargo')
    .all();
  res.json(rows);
});

app.put('/api/approved', (req, res) => {
  const payload = req.body;
  if (!Array.isArray(payload)) {
    return res.status(400).json({ message: 'Envie um array de itens.' });
  }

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
  }

  const upsert = db.prepare(`
    INSERT INTO approved_by_cargo (cargo, total_aprovados, cargos_vagos)
    VALUES (@cargo, @totalAprovados, @cargosVagos)
    ON CONFLICT(cargo) DO UPDATE SET
      total_aprovados = excluded.total_aprovados,
      cargos_vagos = excluded.cargos_vagos
  `);

  const tx = db.transaction((rows) => {
    rows.forEach((row) => upsert.run(row));
  });

  try {
    tx(payload);
    res.json({ message: 'Dados atualizados com sucesso.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erro ao atualizar dados.' });
  }
});

app.get('/api/news', (_req, res) => {
  const rows = db.prepare('SELECT id, category, title, date, excerpt, link FROM news ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/news', (req, res) => {
  const { category, title, date, excerpt, link } = req.body || {};
  if (![category, title, date, excerpt, link].every(Boolean)) {
    return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
  }
  const stmt = db.prepare(`
    INSERT INTO news (category, title, date, excerpt, link)
    VALUES (@category, @title, @date, @excerpt, @link)
  `);
  const info = stmt.run({ category, title, date, excerpt, link });
  res.status(201).json({ id: info.lastInsertRowid, category, title, date, excerpt, link });
});

app.put('/api/news/:id', (req, res) => {
  const id = Number(req.params.id);
  const { category, title, date, excerpt, link } = req.body || {};
  if (!id) return res.status(400).json({ message: 'ID inválido.' });
  if (![category, title, date, excerpt, link].every(Boolean)) {
    return res.status(400).json({ message: 'Campos obrigatórios: category, title, date, excerpt, link' });
  }
  const stmt = db.prepare(`
    UPDATE news
    SET category = @category, title = @title, date = @date, excerpt = @excerpt, link = @link
    WHERE id = @id
  `);
  const info = stmt.run({ id, category, title, date, excerpt, link });
  if (info.changes === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
  res.json({ id, category, title, date, excerpt, link });
});

app.delete('/api/news/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ message: 'ID inválido.' });
  const stmt = db.prepare('DELETE FROM news WHERE id = ?');
  const info = stmt.run(id);
  if (info.changes === 0) return res.status(404).json({ message: 'Notícia não encontrada.' });
  res.json({ message: 'Notícia removida.' });
});

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`API server running on http://localhost:${port}`);
});
