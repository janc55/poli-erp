#!/bin/sh
set -eu

# Ejecuta el respaldo de base de datos y de archivos subidos con la misma marca
# de tiempo, para que ambos puedan restaurarse como un conjunto consistente.
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

BACKUP_STAMP="${BACKUP_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
export BACKUP_STAMP

if [ "${SKIP_POSTGRES:-false}" != "true" ]; then
  sh "$SCRIPT_DIR/backup-postgres.sh"
fi

if [ "${SKIP_UPLOADS:-false}" != "true" ]; then
  sh "$SCRIPT_DIR/backup-uploads.sh"
fi
