#!/usr/bin/env bash
# Cópia de segurança do App CBLP: banco (pg_dump) + arquivos enviados.
# Uso: DATABASE_URL=... UPLOAD_DIR=/data/uploads BACKUP_DIR=/backups scripts/backup.sh
# Só o schema public (dados do app): funciona igual no Supabase e num Postgres comum.
set -euo pipefail
: "${DATABASE_URL:?defina DATABASE_URL}"
UPLOAD_DIR="${UPLOAD_DIR:-/data/uploads}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
pg_dump --format=custom --no-owner --no-acl --schema=public --dbname="$DATABASE_URL" --file="$BACKUP_DIR/cblp-$STAMP.dump"
if [ -d "$UPLOAD_DIR" ]; then tar -czf "$BACKUP_DIR/cblp-arquivos-$STAMP.tar.gz" -C "$UPLOAD_DIR" .; fi
sha256sum "$BACKUP_DIR"/cblp-*"$STAMP"* > "$BACKUP_DIR/cblp-$STAMP.sha256"
# Mantém os últimos 30 backups locais (envie a pasta para um armazenamento isolado: S3, B2, Drive...)
ls -1t "$BACKUP_DIR"/cblp-*.dump 2>/dev/null | tail -n +31 | xargs -r rm -f
echo "Backup criado: $BACKUP_DIR/cblp-$STAMP.dump"
