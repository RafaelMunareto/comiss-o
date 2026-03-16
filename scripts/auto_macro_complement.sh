#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT_DIR="$(pwd)"
export ROOT_DIR

START_DATE="${START_DATE:-01-02-2026}"
END_DATE="${END_DATE:-$(date +"%d-%m-%Y")}"
TS="$(date +"%Y-%m-%d_%H-%M-%S")"
RUN_DIR="logs/auto_macro_complement_${TS}"
BACKUP_DIR="${RUN_DIR}/backup"
MERGED_DIR="${RUN_DIR}/merged"
mkdir -p "$BACKUP_DIR/root" "$BACKUP_DIR/scripts" "$MERGED_DIR"

cargos=(
  "AGENTE"
  "DELEGADO"
  "ESCRIVAO"
  "ESCRIVA"
  "PAPILOSCOPISTA"
  "PERITO_CRIMINAL"
)

count_lines() {
  local file="$1"
  if [[ ! -f "$file" ]]; then
    echo 0
    return
  fi

  awk 'NF { count++ } END { print count + 0 }' "$file"
}

backup_if_exists() {
  local src="$1"
  local dst="$2"
  if [[ -f "$src" ]]; then
    cp "$src" "$dst"
  fi
}

merge_unique() {
  local output="$1"
  shift

  : > "$output"

  local file
  for file in "$@"; do
    [[ -f "$file" ]] && awk 'NF { print $0 }' "$file" >> "$output"
  done
}

echo "[start] START_DATE=${START_DATE} END_DATE=${END_DATE}"

for cargo in "${cargos[@]}"; do
  backup_if_exists "links_${cargo}.txt" "${BACKUP_DIR}/root/links_${cargo}.txt"
  backup_if_exists "scripts/links_${cargo}.txt" "${BACKUP_DIR}/scripts/links_${cargo}.txt"
done

START_DATE="$START_DATE" END_DATE="$END_DATE" ./scripts/auto_macro_parallel.sh

echo "[merge] complementando txts sem perder links anteriores..."

for cargo in "${cargos[@]}"; do
  merged_file="${MERGED_DIR}/links_${cargo}.txt"
  merge_unique \
    "$merged_file" \
    "links_${cargo}.txt" \
    "${BACKUP_DIR}/root/links_${cargo}.txt" \
    "${BACKUP_DIR}/scripts/links_${cargo}.txt"

done

echo "[dedupe] removendo urls repetidas e pessoas repetidas..."
node ./scripts/dedupe_links_by_nome.js "${MERGED_DIR}"/links_*.txt

for cargo in "${cargos[@]}"; do
  merged_file="${MERGED_DIR}/links_${cargo}.txt"

  cp "$merged_file" "links_${cargo}.txt"
  cp "$merged_file" "scripts/links_${cargo}.txt"

  echo "[ok] ${cargo}: root_before=$(count_lines "${BACKUP_DIR}/root/links_${cargo}.txt") scripts_before=$(count_lines "${BACKUP_DIR}/scripts/links_${cargo}.txt") final=$(count_lines "$merged_file")"
done

echo "[done] pasta de apoio: ${ROOT_DIR}/${RUN_DIR}"
