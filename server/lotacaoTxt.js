import { randomUUID } from 'node:crypto';
import { renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sessionRemaining } from '../api/lotacao.js';

// This route is mounted only by the local Express servers. Never accept a path
// from the browser, and replace the previous report only after a complete write.
export function lotacaoTxt(projectRoot) {
  return (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
      !['127.0.0.1', 'localhost', '::1', '[::1]'].includes(req.hostname) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return res.sendStatus(403);
    if (!process.env.LOTACAO_PASS || !process.env.LOTACAO_DATA_KEY || !sessionRemaining(req))
      return res.sendStatus(401);
    const text = req.body?.text;
    if (
      typeof text !== 'string' ||
      !text.startsWith('DITEC | Simulação de cobertura de lotação\n') ||
      text.includes('\0') ||
      Buffer.byteLength(text) > 240_000
    )
      return res.sendStatus(400);

    const temp = join(projectRoot, '.etc.txt.' + randomUUID() + '.tmp');
    try {
      writeFileSync(temp, text, { flag: 'wx', mode: 0o600 });
      renameSync(temp, join(projectRoot, 'etc.txt'));
      return res.status(204).end();
    } catch {
      try {
        unlinkSync(temp);
      } catch {
        /* a failed open may leave no file */
      }
      return res.status(500).json({ error: 'Falha ao gravar etc.txt na pasta do projeto.' });
    }
  };
}
