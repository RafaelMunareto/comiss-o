#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const files = process.argv.slice(2);
const maxConcurrency = Number.parseInt(process.env.DEDUPE_CONCURRENCY || "6", 10);

const nomePatterns = [
  /ocupado\s+pelo\s+servidor\s+(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*matr[ií]culas?/giu,
  /\b(?:a|ao)\s+(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*(?:matr[ií]cula(?:s)?\s+(?:PF\s*n[º°]\s*[\d.\-]+\s+e\s+)?SIAPE|ocupante\s+do\s+cargo|do\s+quadro\s+de\s+pessoal)/giu,
  /(?<nome>[A-ZÀ-Ý][A-ZÀ-Ý'\- ]{5,}?),\s*(?:matr[ií]cula(?:s)?\s+(?:PF\s*n[º°]\s*[\d.\-]+\s+e\s+)?SIAPE|ocupante\s+do\s+cargo|do\s+quadro\s+de\s+pessoal)/giu,
];

const nomeServidorStopTerms = [
  "POLICIA FEDERAL",
  "DIRETORA DE GESTAO",
  "GESTAO DE PESSOAS",
  "MINISTERIO DA JUSTICA",
  "SEGURANCA PUBLICA",
  "QUADRO DE PESSOAL",
  "SERVICO DE MOBILIZACAO",
  "PORTARIA",
  "PROCESSO",
  "CLASSE ESPECIAL",
].map((term) => normalizeForMatch(term).replace(/\s+/g, " ").trim().toUpperCase());

const textCache = new Map();
const nomeCache = new Map();

if (files.length === 0) {
  console.error("Uso: node scripts/dedupe_links_by_nome.js <arquivo...>");
  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exit(1);
});

async function main() {
  for (const file of files) {
    await dedupeFile(file);
  }
}

async function dedupeFile(file) {
  if (!fs.existsSync(file)) {
    console.log(`[skip] ${path.basename(file)} inexistente`);
    return;
  }

  const rawLines = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const orderedLinks = [];
  const seenUrls = new Set();
  let exactRemoved = 0;

  for (const rawUrl of rawLines) {
    const url = normalizeDouUrl(rawUrl);
    if (!url) {
      continue;
    }

    if (seenUrls.has(url)) {
      exactRemoved += 1;
      continue;
    }

    seenUrls.add(url);
    orderedLinks.push(url);
  }

  const nomes = await mapLimit(orderedLinks, Math.max(1, maxConcurrency), extractNomeFromUrl);
  const finalLinks = [];
  const seenNames = new Set();
  let nomeRemoved = 0;

  for (let index = 0; index < orderedLinks.length; index += 1) {
    const url = orderedLinks[index];
    const nome = nomes[index];

    if (nome) {
      const nomeKey = buildNomeKey(nome);
      if (nomeKey && seenNames.has(nomeKey)) {
        nomeRemoved += 1;
        console.log(`[drop-nome] ${path.basename(file)} :: ${nome} :: ${url}`);
        continue;
      }

      if (nomeKey) {
        seenNames.add(nomeKey);
      }
    }

    finalLinks.push(url);
  }

  fs.writeFileSync(file, finalLinks.length > 0 ? `${finalLinks.join("\n")}\n` : "");
  console.log(
    `[ok] ${path.basename(file)} exact_removed=${exactRemoved} nome_removed=${nomeRemoved} final=${finalLinks.length}`
  );
}

function normalizeDouUrl(url) {
  if (!url) {
    return "";
  }

  return url
    .trim()
    .replace(/^https:\/\/www\.in\.gov\.br\//i, "https://in.gov.br/")
    .replace(/^http:\/\/www\.in\.gov\.br\//i, "https://in.gov.br/")
    .replace(/^http:\/\/in\.gov\.br\//i, "https://in.gov.br/");
}

function normalizeForMatch(value) {
  if (!value) {
    return "";
  }

  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function normalizePessoaNome(nome) {
  if (!nome) {
    return "";
  }

  return nome
    .trim()
    .replace(/^[\s"'“”.,;:]+|[\s"'“”.,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function buildNomeKey(nome) {
  return normalizeForMatch(nome).replace(/\s+/g, " ").trim();
}

function isPlausibleServidorNome(nome) {
  if (!nome) {
    return false;
  }

  const nomeKey = buildNomeKey(nome).toUpperCase();
  if (nomeKey.length < 8 || nomeKey.length > 120) {
    return false;
  }

  const parts = nomeKey.split(" ").filter(Boolean);
  if (parts.length < 2 || parts.length > 8) {
    return false;
  }

  if (nomeServidorStopTerms.some((term) => nomeKey.includes(term))) {
    return false;
  }

  return parts.every((part) => /^[A-Z'-]+$/.test(part));
}

function extractServidorNome(texto) {
  if (!texto) {
    return null;
  }

  const textoCompacto = texto.replace(/\s+/g, " ").trim();
  if (!textoCompacto) {
    return null;
  }

  for (const pattern of nomePatterns) {
    pattern.lastIndex = 0;
    for (const match of textoCompacto.matchAll(pattern)) {
      const nome = normalizePessoaNome(match.groups?.nome || "");
      if (isPlausibleServidorNome(nome)) {
        return nome;
      }
    }
  }

  return null;
}

async function extractNomeFromUrl(url) {
  const normalizedUrl = normalizeDouUrl(url);
  if (!normalizedUrl) {
    return null;
  }

  if (!nomeCache.has(normalizedUrl)) {
    nomeCache.set(
      normalizedUrl,
      (async () => {
        const text = await readContentTextFromUrl(normalizedUrl);
        return extractServidorNome(text);
      })()
    );
  }

  return nomeCache.get(normalizedUrl);
}

async function readContentTextFromUrl(url) {
  const normalizedUrl = normalizeDouUrl(url);

  if (!textCache.has(normalizedUrl)) {
    textCache.set(
      normalizedUrl,
      (async () => {
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 10000);

          try {
            const response = await fetch(normalizedUrl, {
              headers: {
                "accept-language": "pt-BR,pt;q=0.9,en;q=0.8",
                "user-agent":
                  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
              },
              signal: controller.signal,
            });

            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }

            const html = (await response.text()).slice(0, 300000);
            if (!html.trim()) {
              continue;
            }

            const semScript = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ");
            const semTags = semScript.replace(/<[^>]+>/g, " ");
            const decoded = decodeHtmlEntities(semTags);
            const texto = decoded.replace(/\s+/g, " ").trim();

            if (texto) {
              return texto;
            }
          } catch {
            // tenta novamente abaixo
          } finally {
            clearTimeout(timeout);
          }

          if (attempt < 3) {
            await sleep(500 * attempt);
          }
        }

        return "";
      })()
    );
  }

  return textCache.get(normalizedUrl);
}

function decodeHtmlEntities(value) {
  const entityMap = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };

  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    const lowerEntity = entity.toLowerCase();

    if (lowerEntity.startsWith("#x")) {
      const codePoint = Number.parseInt(lowerEntity.slice(2), 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }

    if (lowerEntity.startsWith("#")) {
      const codePoint = Number.parseInt(lowerEntity.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }

    return entityMap[lowerEntity] || match;
  });
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const currentIndex = nextIndex;
      nextIndex += 1;

      if (currentIndex >= items.length) {
        return;
      }

      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
