# Guía de migraciones

## Desarrollo

```sh
pnpm db:migrate          # prisma migrate dev
pnpm db:seed             # datos demo + plan contable
```

Al cambiar `packages/database/prisma/schema.prisma`:

```sh
pnpm --filter @poli-erp/database exec prisma migrate dev --name descripcion_corta
pnpm --filter @poli-erp/database generate
```

Reglas:

- Migraciones **aditivas** primero (columnas nullable, tablas nuevas), backfill después y restricciones al final.
- No editar migraciones ya aplicadas en producción.
- Revisar el SQL generado antes de commitear.
- Mantener `migration_lock.toml` fuera de Git según `.gitignore` vigente.

## CI / producción

```sh
pnpm db:migrate:deploy:ci
pnpm db:seed:prod
```

`seed:prod` requiere:

```env
NODE_ENV=production
SUPER_ADMIN_EMAIL=...
SUPER_ADMIN_PASSWORD=...   # mínimo 8 caracteres
```

El arranque del contenedor API ejecuta `prisma migrate deploy` automáticamente.

## Reversión de emergencia

1. Restaurar backup de PostgreSQL verificado.
2. Desplegar la versión anterior del código.
3. Ejecutar `prisma migrate resolve --rolled-back <migracion>` solo si la migración falló a mitad.
4. No borrar filas de `_prisma_migrations` manualmente.

## Verificación

```sh
pnpm --filter @poli-erp/database exec prisma migrate status
```

Debe reportar todas las migraciones aplicadas y ninguna pendiente.
