#!/bin/sh
set -eu

: "${DATABASE_URL:?Defina DATABASE_URL de la base destino}"
: "${1:?Uso: CONFIRM_RESTORE=yes ./restore-postgres.sh <archivo.dump>}"

if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  echo "RESTAURACIÓN BLOQUEADA. Ejecute con CONFIRM_RESTORE=yes y una base destino correcta." >&2
  echo "Esto reemplaza objetos existentes en: $DATABASE_URL" >&2
  exit 1
fi

DUMP="$1"
if [ ! -f "$DUMP" ]; then
  echo "No existe el archivo: $DUMP" >&2
  exit 1
fi

echo "Restaurando $DUMP en $DATABASE_URL"
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --dbname="$DATABASE_URL" \
  "$DUMP"

echo "Restauración completada."
