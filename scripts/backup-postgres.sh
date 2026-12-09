#!/bin/sh
set -eu

: "${DATABASE_URL:?Defina DATABASE_URL con la cadena de conexión de PostgreSQL}"

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/poli-erp-$STAMP.dump"

mkdir -p "$BACKUP_DIR"
umask 077

echo "Creando backup: $FILE"
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --dbname="$DATABASE_URL" \
  --file="$FILE"

if [ -n "${BACKUP_S3_URI:-}" ]; then
  if command -v aws >/dev/null 2>&1; then
    echo "Subiendo a S3: ${BACKUP_S3_URI%/}/$(basename "$FILE")"
    aws s3 cp "$FILE" "${BACKUP_S3_URI%/}/$(basename "$FILE")"
  elif command -v rclone >/dev/null 2>&1; then
    echo "Subiendo con rclone a $BACKUP_S3_URI"
    rclone copy "$FILE" "$BACKUP_S3_URI"
  else
    echo "ADVERTENCIA: BACKUP_S3_URI definido pero no hay aws ni rclone instalados." >&2
  fi
fi

echo "Aplicando retención de $RETENTION_DAYS días en $BACKUP_DIR"
find "$BACKUP_DIR" -type f -name 'poli-erp-*.dump' -mtime "+$RETENTION_DAYS" -delete

echo "Backup completado: $FILE"
