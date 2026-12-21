#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/lib/backup-common.sh"

: "${DATABASE_URL:?Defina DATABASE_URL con la cadena de conexión de PostgreSQL}"

BACKUP_NOTIFY_NAME="Backup PostgreSQL"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
STAMP="${BACKUP_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"

mkdir -p "$BACKUP_DIR"
umask 077
acquire_backup_lock "$BACKUP_DIR"

require_cmd pg_dump
PG_URL="$(sanitize_database_url "$DATABASE_URL")"

TMP_DUMP="$(mktemp "$BACKUP_DIR/.poli-erp-$STAMP.XXXXXX")"
add_temp_file "$TMP_DUMP"

log "Creando backup de PostgreSQL: $BACKUP_DIR/poli-erp-$STAMP.dump"
pg_dump \
  --format=custom \
  --compress=6 \
  --no-owner \
  --no-privileges \
  --dbname="$PG_URL" \
  --file="$TMP_DUMP"

[ -s "$TMP_DUMP" ] || die "pg_dump generó un archivo vacío."
chmod 600 "$TMP_DUMP"

FINAL="$BACKUP_DIR/poli-erp-$STAMP.dump"
if encryption_enabled; then
  TMP_ENC="$(mktemp "$BACKUP_DIR/.poli-erp-$STAMP.XXXXXX.enc")"
  add_temp_file "$TMP_ENC"
  encrypt_file "$TMP_DUMP" "$TMP_ENC"
  chmod 600 "$TMP_ENC"
  FINAL="${FINAL}.enc"
  mv "$TMP_ENC" "$FINAL"
  rm -f "$TMP_DUMP"
else
  mv "$TMP_DUMP" "$FINAL"
fi

write_checksum "$FINAL"
upload_backup_file "$FINAL"
upload_backup_file "${FINAL}.sha256"
apply_local_retention "$BACKUP_DIR" 'poli-erp-*.dump*'

BACKUP_NOTIFY_SUCCESS_MESSAGE="Backup PostgreSQL completado: $FINAL"
log "Backup completado: $FINAL"
