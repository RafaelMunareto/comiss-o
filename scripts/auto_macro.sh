#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT_DIR="$(pwd)"
export ROOT_DIR

LOG_DIR="logs"
mkdir -p "$LOG_DIR"
TS=$(date +"%Y-%m-%d_%H-%M-%S")
LOG="$LOG_DIR/auto_macro_$TS.log"
MACRO_PROJECT="$ROOT_DIR/scripts/MacroDouTmp.csproj"
SYNC_APPROVED_TO_PROD="${SYNC_APPROVED_TO_PROD:-false}"
APPROVED_API_URL="${APPROVED_API_URL:-https://www.comissaoaprovadospf.com.br/api/approved}"

{
  echo "[$(date)] início"
  # 1) Rodar coleta DOU (janela ontem->hoje)
  (
    cd "$ROOT_DIR"
    dotnet run --project "$MACRO_PROJECT"
  ) || echo "macro_dou falhou" >&2
  # 2) Atualizar MACRO no SQLite
  macro_update_ok=0
  if npm run macro:update; then
    macro_update_ok=1
  else
    echo "macro:update falhou" >&2
  fi
  # 3) Enviar PUT para API externa (opt-in para evitar sobrescrever admin sem querer)
  if [[ "$SYNC_APPROVED_TO_PROD" == "true" ]]; then
    if [[ "$macro_update_ok" -ne 1 ]]; then
      echo "[skip] sync de /api/approved ignorado porque macro:update falhou" >&2
    else
      curl -s -X PUT "$APPROVED_API_URL" -H 'Content-Type: application/json' \
      -d @<(node - <<'JS'
const fs = require('fs');
const path = require('path');
const db = new (require('better-sqlite3'))(path.join(process.env.ROOT_DIR, 'data', 'app.db'));
const rows = db.prepare('SELECT cargo, total_aprovados as totalAprovados, cargos_vagos as cargosVagos, bi, macro FROM approved_by_cargo').all();
console.log(JSON.stringify(rows));
JS
      ) || echo "curl PUT falhou" >&2
    fi
  else
    echo "[skip] sync de /api/approved desativado (SYNC_APPROVED_TO_PROD=false)"
  fi
  echo "[$(date)] fim"
} | tee "$LOG"
