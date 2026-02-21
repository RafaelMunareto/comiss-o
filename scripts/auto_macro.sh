#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

LOG_DIR="logs"
mkdir -p "$LOG_DIR"
TS=$(date +"%Y-%m-%d_%H-%M-%S")
LOG="$LOG_DIR/auto_macro_$TS.log"

{
  echo "[$(date)] início"
  cd scripts
  # 1) Rodar coleta DOU (janela ontem->hoje)
  dotnet run --project /tmp/macro_dou_proj || echo "macro_dou falhou" >&2
  # 2) Atualizar MACRO no SQLite
  npm run macro:update || echo "macro:update falhou" >&2
  # 3) Enviar PUT para API externa
  curl -s -X PUT https://www.comissaoaprovadospf.com.br/api/approved -H 'Content-Type: application/json' \
    -d @<(node - <<'JS'
const fs = require('fs');
const path = require('path');
const db = new (require('better-sqlite3'))(path.join(__dirname, '..', 'data', 'app.db'));
const rows = db.prepare('SELECT cargo, total_aprovados as totalAprovados, cargos_vagos as cargosVagos, bi, macro FROM approved_by_cargo').all();
console.log(JSON.stringify(rows));
JS
    ) || echo "curl PUT falhou" >&2
  echo "[$(date)] fim"
} | tee "$LOG"
