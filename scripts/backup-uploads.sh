#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/lib/backup-common.sh"

BACKUP_NOTIFY_NAME="Backup de uploads"
UPLOADS_DIR="${UPLOADS_DIR:-/app/uploads}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
STAMP="${BACKUP_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"

[ -d "$UPLOADS_DIR" ] || die "No existe el directorio de uploads: $UPLOADS_DIR (ajusta UPLOADS_DIR)."

mkdir -p "$BACKUP_DIR"
umask 077
acquire_backup_lock "$BACKUP_DIR"

require_cmd tar

TMP_TAR="$(mktemp "$BACKUP_DIR/.poli-erp-uploads-$STAMP.XXXXXX")"
add_temp_file "$TMP_TAR"

log "Empaquetando uploads desde $UPLOADS_DIR"
tar -C "$UPLOADS_DIR" -czf "$TMP_TAR" .
chmod 600 "$TMP_TAR"

FINAL="$BACKUP_DIR/poli-erp-uploads-$STAMP.tar.gz"
if encryption_enabled; then
  TMP_ENC="$(mktemp "$BACKUP_DIR/.poli-erp-uploads-$STAMP.XXXXXX.enc")"
  add_temp_file "$TMP_ENC"
  encrypt_file "$TMP_TAR" "$TMP_ENC"
  chmod 600 "$TMP_ENC"
  FINAL="${FINAL}.enc"
  mv "$TMP_ENC" "$FINAL"
  rm -f "$TMP_TAR"
else
  mv "$TMP_TAR" "$FINAL"
fi

write_checksum "$FINAL"
upload_backup_file "$FINAL"
upload_backup_file "${FINAL}.sha256"
apply_local_retention "$BACKUP_DIR" 'poli-erp-uploads-*.tar.gz*'

BACKUP_NOTIFY_SUCCESS_MESSAGE="Backup de uploads completado: $FINAL"
log "Backup de uploads completado: $FINAL"
