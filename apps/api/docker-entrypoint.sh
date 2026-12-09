#!/bin/sh
set -e

echo "Aplicando migraciones Prisma..."
if [ -x ./packages/database/node_modules/.bin/prisma ]; then
  PRISMA_BIN=./packages/database/node_modules/.bin/prisma
elif [ -x ./node_modules/.bin/prisma ]; then
  PRISMA_BIN=./node_modules/.bin/prisma
else
  echo "ERROR: no se encontró el binario de Prisma en el contenedor." >&2
  exit 1
fi

"$PRISMA_BIN" migrate deploy --schema=./packages/database/prisma/schema.prisma

echo "Iniciando Poli-ERP API..."
exec node apps/api/dist/main.js
