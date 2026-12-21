#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/lib/backup-common.sh"

: "${1:?Uso: CONFIRM_RESTORE=yes UPLOADS_DIR=/app/uploads ./restore-uploads.sh <archivo.tar.gz|archivo.tar.gz.enc>}"

if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  log "RESTAURACIÓN BLOQUEADA. Ejecute con CONFIRM_RESTORE=yes y UPLOADS_DIR apuntando al destino."
  log "Se sobrescribirán archivos en: ${UPLOADS_DIR:-/app/uploads}"
  exit 1
fi

require_cmd tar

SOURCE="$1"
TARGET_DIR="${UPLOADS_DIR:-/app/uploads}"
[ -f "$SOURCE" ] || die "No existe el archivo: $SOURCE"
verify_checksum "$SOURCE"

cleanup() {
  cleanup_temp_files
}
trap cleanup EXIT INT TERM HUP

ARCHIVE="$SOURCE"
case "$SOURCE" in
  *.enc)
    TMP_TAR="$(mktemp "${TMPDIR:-/tmp}/poli-erp-uploads-restore.XXXXXX")"
    add_temp_file "$TMP_TAR"
    decrypt_file "$SOURCE" "$TMP_TAR"
    chmod 600 "$TMP_TAR"
    ARCHIVE="$TMP_TAR"
    ;;
esac

mkdir -p "$TARGET_DIR"
log "Restaurando uploads en $TARGET_DIR"
tar -C "$TARGET_DIR" -xzf "$ARCHIVE"
log "Restauración de uploads completada."
