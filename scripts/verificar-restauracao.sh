#!/usr/bin/env bash
# Restauração verificada: restaura o último backup num banco temporário e confere os registros.
# Uso: RESTORE_ADMIN_URL=postgres://usuario:senha@host:5432/postgres BACKUP_DIR=./backups scripts/verificar-restauracao.sh
set -euo pipefail
: "${RESTORE_ADMIN_URL:?defina RESTORE_ADMIN_URL (conexão com permissão de criar banco)}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
DUMP="$(ls -1t "$BACKUP_DIR"/cblp-*.dump | head -1)"
TMPDB="cblp_restore_$(date +%s)"
BASE="${RESTORE_ADMIN_URL%/*}"
echo "Verificando $DUMP"
sha256sum --check --ignore-missing "${DUMP%.dump}.sha256" >/dev/null
psql "$RESTORE_ADMIN_URL" -qc "create database $TMPDB"
trap 'psql "$RESTORE_ADMIN_URL" -qc "drop database if exists $TMPDB" >/dev/null' EXIT
psql "$BASE/$TMPDB" -qc "drop schema if exists public cascade"
pg_restore --no-owner --no-acl --dbname="$BASE/$TMPDB" "$DUMP"
psql "$BASE/$TMPDB" -At -c "select collection, count(*) from records group by collection order by 1" | sed 's/|/: /'
PEOPLE=$(psql "$BASE/$TMPDB" -At -c "select count(*) from records where collection = 'people'")
[ "$PEOPLE" -gt 0 ] || { echo "FALHA: backup sem cadastros"; exit 1; }
echo "OK: restauração verificada ($PEOPLE cadastros)."
