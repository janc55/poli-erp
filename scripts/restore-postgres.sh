#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/lib/backup-common.sh"

: "${DATABASE_URL:?Defina DATABASE_URL de la base destino}"
: "${1:?Uso: CONFIRM_RESTORE=yes ./restore-postgres.sh <archivo.dump|archivo.dump.enc>}"

if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  log "RESTAURACIÓN BLOQUEADA. Ejecute con CONFIRM_RESTORE=yes y una base destino correcta."
  log "Esto reemplaza objetos existentes en: $DATABASE_URL"
  exit 1
fi

require_cmd pg_restore
PG_URL="$(sanitize_database_url "$DATABASE_URL")"

SOURCE="$1"
[ -f "$SOURCE" ] || die "No existe el archivo: $SOURCE"
verify_checksum "$SOURCE"

cleanup() {
  cleanup_temp_files
}
trap cleanup EXIT INT TERM HUP

RESTORE_FILE="$SOURCE"
case "$SOURCE" in
  *.enc)
    TMP_DUMP="$(mktemp "${TMPDIR:-/tmp}/poli-erp-restore.XXXXXX")"
    add_temp_file "$TMP_DUMP"
    decrypt_file "$SOURCE" "$TMP_DUMP"
    chmod 600 "$TMP_DUMP"
    RESTORE_FILE="$TMP_DUMP"
    ;;
esac

log "Restaurando $(basename "$SOURCE") en la base destino"
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --dbname="$PG_URL" \
  "$RESTORE_FILE"

log "Restauración completada. Valida con: prisma migrate status y conteos de tablas clave."
