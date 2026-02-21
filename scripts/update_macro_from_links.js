#!/usr/bin/env node
// Atualiza coluna "macro" em approved_by_cargo somando a quantidade de links coletados por cargo.
// Usa os arquivos gerados pelo macro_dou: links_<CARGO>.txt em scripts/
// Cargos mapeados:
//   AGENTE -> Agente de Polícia Federal
//   DELEGADO -> Delegado de Polícia Federal
//   ESCRIVAO/ESCRIVA -> Escrivão de Polícia Federal
//   PERITO_CRIMINAL -> Perito Criminal Federal
//   PAPILOSCOPISTA -> Papiloscopista Policial Federal

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const root = path.join(process.cwd(), '..');
const scriptsDir = path.join(root, 'scripts');
const dbPath = path.join(root, 'data', 'app.db');

const filesMap = {
  'Agente de Polícia Federal': ['links_AGENTE.txt'],
  'Delegado de Polícia Federal': ['links_DELEGADO.txt'],
  'Escrivão de Polícia Federal': ['links_ESCRIVAO.txt', 'links_ESCRIVA.txt'],
  'Perito Criminal Federal': ['links_PERITO_CRIMINAL.txt'],
  'Papiloscopista Policial Federal': ['links_PAPILOSCOPISTA.txt'],
};

const countLines = (filePath) => {
  if (!fs.existsSync(filePath)) return 0;
  const data = fs.readFileSync(filePath, 'utf-8');
  return data
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#')).length;
};

const db = new Database(dbPath);
const updateStmt = db.prepare(`
  UPDATE approved_by_cargo
  SET macro = macro + @inc,
      cargos_vagos = bi + macro + @inc
  WHERE cargo = @cargo
`);

const results = [];
for (const [cargo, files] of Object.entries(filesMap)) {
  const inc = files.reduce((sum, fname) => sum + countLines(path.join(scriptsDir, fname)), 0);
  if (inc === 0) {
    results.push({ cargo, inc, updated: false, reason: '0 novos links' });
    continue;
  }
  const info = updateStmt.run({ cargo, inc });
  results.push({ cargo, inc, updated: info.changes > 0 });
}

console.table(results);

db.close();
