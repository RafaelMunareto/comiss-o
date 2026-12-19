import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { lotacaoTxt } from '../server/lotacaoTxt.js';
import login from '../api/lotacao.js';
import { emptyFilters } from '../src/app/lotacao/model.ts';
import { simulate } from '../src/app/lotacao/coverage.ts';
import { simulationText } from '../src/app/lotacao/simulationTxt.ts';

const base = {
  snapshot: '18/12/2026 21:14',
  areas: ['Área 1 - Contábil'],
  units: ['Belém/PA — SETEC'],
  rows: [[0, 'Sim', 'Não', 'Não', 0, 0, 3]],
};
const format = (n) => {
  const offers = { '0/-1': n };
  return simulationText(
    base,
    emptyFilters,
    { offers, example: true },
    'A',
    true,
    simulate(base, emptyFilters, offers, true),
  );
};
test('O TXT inclui o cenário e a cobertura sem contar a preferência repetida duas vezes', () => {
  const txt = format(2);
  assert.match(txt, /Cenário A .*Exemplo hipotético/);
  assert.match(txt, /Atendidos \| 2 de 3 \(66,7%\)/);
  assert.match(txt, /Belém\/PA · SETEC \| Gerais \| 2/);
  assert.match(txt, /Sem atendimento \| 1 de 3/);
});
test('Somente a sessão local autenticada grava o último relatório no arquivo fixo', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'lotacao-txt-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const save = lotacaoTxt(folder);
  process.env.LOTACAO_DATA_KEY = randomBytes(32).toString('base64');
  process.env.LOTACAO_PASS = randomBytes(20).toString('hex');
  process.env.LOTACAO_BASE = gzipSync(JSON.stringify({ ...base, rows: [base.rows[0].slice(0, 6)] })).toString(
    'base64',
  );
  delete process.env.MONGODB_URI;
  const req = {
    method: 'POST',
    socket: { remoteAddress: '127.0.0.1' },
    hostname: '127.0.0.1',
    headers: { 'content-type': 'application/json' },
    body: { password: process.env.LOTACAO_PASS },
  };
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.code = n;
      return this;
    },
    sendStatus(n) {
      this.code = n;
    },
    json() {},
    end() {},
  };
  save(req, res);
  assert.equal(res.code, 401);
  await login(req, res);
  req.headers.cookie = res.headers['Set-Cookie'].split(';')[0];
  req.body = { text: 'qualquer conteúdo' };
  save(req, res);
  assert.equal(res.code, 400);
  req.body = { text: format(1), path: 'outro.txt' };
  req.headers['sec-fetch-site'] = 'cross-site';
  save(req, res);
  assert.equal(res.code, 403);
  assert.deepEqual(readdirSync(folder), []);
  req.headers['sec-fetch-site'] = 'same-origin';
  for (const n of [1, 2]) {
    req.body.text = format(n);
    save(req, res);
    assert.equal(res.code, 204);
    assert.deepEqual(readdirSync(folder), ['etc.txt']);
    assert.equal(readFileSync(join(folder, 'etc.txt'), 'utf8'), req.body.text);
  }
  if (process.platform !== 'win32') assert.equal(statSync(join(folder, 'etc.txt')).mode & 0o777, 0o600);
});
