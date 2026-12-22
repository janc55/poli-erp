# Integración continua (GitHub Actions)

El repositorio incluye el workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). Se ejecuta automáticamente en cada `push` a `main` y en cada pull request.

## Qué hace

Un job `quality` en Ubuntu con PostgreSQL 18 como servicio:

1. Instala Node.js 22, pnpm 9.15.4 y dependencias con lockfile congelado.
2. Crea un `.env` de CI a partir de `.env.example` apuntando al PostgreSQL del job.
3. Genera el cliente Prisma, aplica migraciones (`prisma migrate deploy`) y ejecuta el seed.
4. Compila `packages/database` y `packages/shared`.
5. Ejecuta `pnpm lint`, pruebas unitarias (`pnpm test`) y E2E (`pnpm test:e2e`).
6. Compila API, Web y sitio público.
7. Ejecuta `pnpm audit --prod --audit-level=high` para fallar si aparecen vulnerabilidades altas o críticas.

## Cómo verlo

- En GitHub: pestaña **Actions** del repositorio `janc55/poli-erp`.
- Cada push/PR muestra un check verde o rojo; si falla, el log indica el paso exacto.
- Para exigir que el check sea obligatorio antes de mergear a `main`, configurar **Settings → Branches → Branch protection rules** y marcar `CI / Lint, tests, E2E y build` como required status check.

## Ejecutarlo localmente

Los mismos comandos del workflow se pueden correr a mano con PostgreSQL local y el `.env` de desarrollo:

```bash
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
pnpm --filter @poli-erp/database build
pnpm --filter @poli-erp/shared build
pnpm lint
pnpm test
pnpm test:e2e
pnpm --filter @poli-erp/api build:local
pnpm --filter @poli-erp/web build:local
pnpm --filter @poli-erp/site build:local
pnpm audit --prod --audit-level=high
```

## Notas

- El CI usa una base PostgreSQL efímera del job; no toca datos locales ni de producción.
- Las pruebas con horarios deben expresar fechas en UTC o con offset explícito respecto a `America/La_Paz`; el runner de Linux corre en UTC y una fecha local del desarrollador puede caer fuera del horario clínico.
- Las suites E2E de laboratorio e imagenología crean su propio paciente temporal (y lo eliminan al terminar) para no depender de pacientes demo inexistentes en una base limpia de CI.
- `pnpm audit --audit-level=high` permite avisos moderados pero bloquea altas/críticas (al 2026-12-21 quedan 9 moderadas transitivas).
- Si en el futuro se agregan migraciones con datos, el paso `pnpm db:migrate:deploy` las valida sobre una base limpia antes del seed.
