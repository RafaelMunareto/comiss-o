#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT_DIR="$(pwd)"
export ROOT_DIR

LOG_DIR="logs"
mkdir -p "$LOG_DIR"
TS=$(date +"%Y-%m-%d_%H-%M-%S")
LOG="$LOG_DIR/auto_macro_parallel_$TS.log"
RUN_DIR="$LOG_DIR/auto_macro_parallel_$TS"
mkdir -p "$RUN_DIR"
RUN_DIR_ABS="$ROOT_DIR/$RUN_DIR"
MACRO_PROJECT="$ROOT_DIR/scripts/MacroDouTmp.csproj"
SYNC_APPROVED_TO_PROD="${SYNC_APPROVED_TO_PROD:-false}"
APPROVED_API_URL="${APPROVED_API_URL:-https://www.comissaoaprovadospf.com.br/api/approved}"

# Quantos cargos em paralelo.
# Default = 5 para manter 1 browser por cargo "principal"
# (PERITO / ESCRIVAO / AGENTE / DELEGADO / PAPILOSCOPISTA).
# Quando ONLY_CARGO=ESCRIVAO, a macro também gera ESCRIVA.
PARALLEL_JOBS="${PARALLEL_JOBS:-5}"

# Respeita override do chamador; se vazio, a macro usa o padrão interno (ontem -> hoje).
START_DATE="${START_DATE:-}"
END_DATE="${END_DATE:-}"

cargos=(
  "PERITO_CRIMINAL"
  "ESCRIVAO"
  "AGENTE"
  "DELEGADO"
  "PAPILOSCOPISTA"
)

summary_cargos=(
  "PERITO_CRIMINAL"
  "ESCRIVAO"
  "ESCRIVA"
  "AGENTE"
  "DELEGADO"
  "PAPILOSCOPISTA"
)

{
  echo "[$(date)] início"
  echo "PARALLEL_JOBS=$PARALLEL_JOBS"
  if [[ -n "$START_DATE" || -n "$END_DATE" ]]; then
    echo "Período (env): START_DATE=${START_DATE:-<macro default>} END_DATE=${END_DATE:-<macro default>}"
  fi

  echo "[build] compilando macro..."
  dotnet build "$MACRO_PROJECT" || echo "dotnet build falhou" >&2
  DLL="$ROOT_DIR/scripts/bin/Debug/net9.0/MacroDouTmp.dll"
  if [[ ! -f "$DLL" ]]; then
    echo "macro_dou (dll) não encontrada em $DLL" >&2
  else
    declare -a pids=()
    declare -a names=()

    launch_cargo() {
      local cargo="$1"
      local cargo_log="$RUN_DIR_ABS/${cargo}.log"
      local pid
      rm -f "$ROOT_DIR/links_${cargo}.txt"
      if [[ "$cargo" == "ESCRIVAO" ]]; then
        rm -f "$ROOT_DIR/links_ESCRIVA.txt"
      fi
      echo "[run] iniciando $cargo -> $cargo_log"
      (
        cd "$ROOT_DIR"
        export ONLY_CARGO="$cargo"
        [[ -n "$START_DATE" ]] && export START_DATE
        [[ -n "$END_DATE" ]] && export END_DATE
        dotnet "$DLL"
      ) >"$cargo_log" 2>&1 &
      pid="$!"
      pids+=("$pid")
      names+=("$cargo")
    }

    cargo_finished_ok() {
      local cargo="$1"
      local cargo_log="$2"
      if [[ ! -f "$cargo_log" ]]; then
        return 1
      fi

      if [[ "$cargo" == "ESCRIVAO" ]]; then
        grep -Fq "✅ Finalizado para ESCRIVAO" "$cargo_log" \
          && grep -Fq "✅ Finalizado para ESCRIVA" "$cargo_log"
        return
      fi

      grep -Fq "✅ Finalizado para ${cargo}" "$cargo_log"
    }

    for cargo in "${cargos[@]}"; do
      while true; do
        running=$(jobs -rp | wc -l | tr -d ' ')
        if [[ "${running:-0}" -lt "$PARALLEL_JOBS" ]]; then
          break
        fi
        sleep 1
      done
      launch_cargo "$cargo"
    done

    fail_count=0
    declare -a failed_cargos=()
    for i in "${!pids[@]}"; do
      pid="${pids[$i]}"
      cargo="${names[$i]}"
      cargo_log="$RUN_DIR_ABS/${cargo}.log"
      if wait "$pid" && cargo_finished_ok "$cargo" "$cargo_log"; then
        count=0
        [[ -f "$ROOT_DIR/links_${cargo}.txt" ]] && count=$(wc -l < "$ROOT_DIR/links_${cargo}.txt" | tr -d ' ')
        echo "[ok] $cargo concluído (links=${count})"
      else
        echo "[falha] $cargo (ver $cargo_log)" >&2
        fail_count=$((fail_count + 1))
        failed_cargos+=("$cargo")
      fi
    done

    # Retry simples para falhas de WebDriver/timeout sem perder o ganho do paralelo.
    RETRY_FAILED_CARGOS="${RETRY_FAILED_CARGOS:-1}"
    if [[ "$fail_count" -gt 0 && "$RETRY_FAILED_CARGOS" -gt 0 ]]; then
      echo "[retry] tentando novamente cargos com falha (x${RETRY_FAILED_CARGOS})..."
      remaining_failed=()
      for cargo in "${failed_cargos[@]}"; do
        ok_retry=0
        for attempt in $(seq 1 "$RETRY_FAILED_CARGOS"); do
          retry_log="$RUN_DIR_ABS/${cargo}.retry${attempt}.log"
          echo "[retry] $cargo tentativa $attempt -> $retry_log"
          rm -f "$ROOT_DIR/links_${cargo}.txt"
          if [[ "$cargo" == "ESCRIVAO" ]]; then
            rm -f "$ROOT_DIR/links_ESCRIVA.txt"
          fi
          (
            cd "$ROOT_DIR"
            export ONLY_CARGO="$cargo"
            [[ -n "$START_DATE" ]] && export START_DATE
            [[ -n "$END_DATE" ]] && export END_DATE
            dotnet "$DLL"
          ) >"$retry_log" 2>&1 || true

          if cargo_finished_ok "$cargo" "$retry_log"; then
            count=0
            [[ -f "$ROOT_DIR/links_${cargo}.txt" ]] && count=$(wc -l < "$ROOT_DIR/links_${cargo}.txt" | tr -d ' ')
            echo "[ok] $cargo concluído no retry (links=${count})"
            ok_retry=1
            fail_count=$((fail_count - 1))
            break
          fi
        done
        if [[ "$ok_retry" -ne 1 ]]; then
          remaining_failed+=("$cargo")
        fi
      done
      if [[ ${#remaining_failed[@]} -gt 0 ]]; then
        failed_cargos=("${remaining_failed[@]}")
      else
        failed_cargos=()
      fi
    fi

    echo "[resumo] links gerados:"
    for cargo in "${summary_cargos[@]}"; do
      if [[ -f "$ROOT_DIR/links_${cargo}.txt" ]]; then
        count=$(wc -l < "$ROOT_DIR/links_${cargo}.txt" | tr -d ' ')
        echo "  - $cargo: $count"
      else
        echo "  - $cargo: (sem arquivo)"
      fi
    done

    if [[ "$fail_count" -gt 0 ]]; then
      echo "[aviso] ${fail_count} cargo(s) falharam na execução paralela." >&2
    fi
  fi

  # Mantém atualização local e só sincroniza produção com opt-in explícito.
  macro_update_ok=0
  if npm run macro:update; then
    macro_update_ok=1
  else
    echo "macro:update falhou" >&2
  fi

  if [[ "$SYNC_APPROVED_TO_PROD" == "true" ]]; then
    if [[ "$macro_update_ok" -ne 1 ]]; then
      echo "[skip] sync de /api/approved ignorado porque macro:update falhou" >&2
    else
      curl -s -X PUT "$APPROVED_API_URL" -H 'Content-Type: application/json' \
      -d @<(node - <<'JS'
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
