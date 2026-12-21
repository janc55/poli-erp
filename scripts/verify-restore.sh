#!/bin/sh
set -eu

# Simulacro de restauración: crea una base temporal, restaura el último dump
# (o el archivo indicado), valida conteos clave y restaura uploads si encuentra
# el archivo correspondiente. Nunca toca la base de producción.

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/lib/backup-common.sh"

: "${DATABASE_ADMIN_URL:?Defina DATABASE_ADMIN_URL (ej. postgresql://usuario:clave@host:5432/postgres)}"

BACKUP_DIR="${BACKUP_DIR:-/backups}"
SOURCE="${1:-}"

if [ -z "$SOURCE" ]; then
  for candidate in "$BACKUP_DIR"/poli-erp-*.dump "$BACKUP_DIR"/poli-erp-*.dump.enc; do
    [ -f "$candidate" ] || continue
    case "$candidate" in
      *.sha256) continue ;;
    esac
    if [ -z "$SOURCE" ] || [ "$candidate" -nt "$SOURCE" ]; then
      SOURCE="$candidate"
    fi
  done
fi

[ -n "$SOURCE" ] && [ -f "$SOURCE" ] || die "No se encontró un dump en $BACKUP_DIR (indica la ruta como argumento)."

require_cmd createdb
require_cmd dropdb
require_cmd psql

ADMIN_URL="$(sanitize_database_url "$DATABASE_ADMIN_URL")"
case "$ADMIN_URL" in
  *\?*)
    BASE="${ADMIN_URL%%\?*}"
    QUERY="?${ADMIN_URL#*\?}"
    ;;
  *)
    BASE="$ADMIN_URL"
    QUERY=""
    ;;
esac
case "$BASE" in
  */*) PREFIX="${BASE%/*}" ;;
  *) die "DATABASE_ADMIN_URL debe incluir una base, por ejemplo .../postgres" ;;
esac

STAMP="$(date -u +%Y%m%dT%H%M%SZ | tr '[:upper:]' '[:lower:]')"
DBNAME="poli_erp_restore_${STAMP}_$$"
TEST_URL="${PREFIX}/${DBNAME}${QUERY}"
TMP_UPLOADS=""

cleanup() {
  if [ -n "${TMP_UPLOADS:-}" ]; then
    rm -rf "$TMP_UPLOADS"
  fi
  dropdb --if-exists --maintenance-db="$ADMIN_URL" "$DBNAME" >/dev/null 2>&1 || true
  cleanup_temp_files
}
trap cleanup EXIT INT TERM HUP

log "Creando base temporal para simulacro: $DBNAME"
createdb --maintenance-db="$ADMIN_URL" "$DBNAME"

log "Restaurando $(basename "$SOURCE") en la base temporal..."
CONFIRM_RESTORE=yes DATABASE_URL="$TEST_URL" \
  sh "$SCRIPT_DIR/restore-postgres.sh" "$SOURCE"

CLINICS="$(psql "$TEST_URL" -v ON_ERROR_STOP=1 -tAc 'SELECT COUNT(*) FROM clinics;' | tr -d '[:space:]')"
PATIENTS="$(psql "$TEST_URL" -v ON_ERROR_STOP=1 -tAc 'SELECT COUNT(*) FROM patients;' | tr -d '[:space:]')"

[ "${CLINICS:-0}" -gt 0 ] || die "La base restaurada no contiene clínicas; la verificación falló."
[ "${PATIENTS:-}" != "" ] || die "No se pudo consultar patients en la base restaurada."

log "Base restaurada y verificada: clínicas=$CLINICS, pacientes=$PATIENTS"

ARCHIVE_STAMP="${SOURCE##*/}"
ARCHIVE_STAMP="${ARCHIVE_STAMP#poli-erp-}"
ARCHIVE_STAMP="${ARCHIVE_STAMP%.enc}"
ARCHIVE_STAMP="${ARCHIVE_STAMP%.dump}"

UPLOADS_ARCHIVE="${UPLOADS_ARCHIVE:-}"
if [ -z "$UPLOADS_ARCHIVE" ]; then
  for candidate in \
    "$BACKUP_DIR/poli-erp-uploads-$ARCHIVE_STAMP.tar.gz" \
    "$BACKUP_DIR/poli-erp-uploads-$ARCHIVE_STAMP.tar.gz.enc"; do
    if [ -f "$candidate" ]; then
      UPLOADS_ARCHIVE="$candidate"
      break
    fi
  done
fi

if [ -n "$UPLOADS_ARCHIVE" ] && [ -f "$UPLOADS_ARCHIVE" ]; then
  TMP_UPLOADS="$(mktemp -d "${TMPDIR:-/tmp}/poli-erp-uploads-verify.XXXXXX")"
  log "Restaurando uploads en carpeta temporal..."
  CONFIRM_RESTORE=yes UPLOADS_DIR="$TMP_UPLOADS" \
    sh "$SCRIPT_DIR/restore-uploads.sh" "$UPLOADS_ARCHIVE"
  UPLOAD_FILES="$(find "$TMP_UPLOADS" -type f | wc -l | tr -d '[:space:]')"
  log "Uploads restaurados y verificados: archivos=$UPLOAD_FILES"
else
  log "No se encontró archivo de uploads para la marca $ARCHIVE_STAMP; se verificó solo la base."
fi

log "Simulacro de restauración completado correctamente."
