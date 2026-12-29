# Poli-ERP — Sistema de Gestión Integral Policonsultorio UNIOR

Monorepo del sistema de gestión para el **Policonsultorio UNIOR** (Bolivia): pacientes, citas, cola OPD, historia clínica electrónica (HCE), recetas, laboratorio clínico, imagenología, caja/recibos, contabilidad, inventario, seguros, reportes, sitio público y reserva web.

## Stack actual

| Capa | Tecnología |
| --- | --- |
| Backend | NestJS 10, TypeScript, Prisma 6, PostgreSQL 18, JWT + Passport, Swagger, Helmet, Throttler, Socket.IO |
| ERP Web | Next.js 15.5, React 19, Tailwind CSS, TypeScript, `jose`, `socket.io-client`, React Query, React Hook Form + Zod |
| Sitio público | Next.js 15.5 (App Router), Tailwind CSS, SSR/SSG con revalidación |
| Archivos | Local (`/app/uploads`) o S3-compatible (`@aws-sdk/client-s3`) |
| PDF / Excel | `pdfkit` + `qrcode`, `exceljs` |
| Correo | Resend (cola propia en PostgreSQL) |
| Tooling | pnpm 9.15.4, Turborepo, Vitest, Jest, Supertest |
| Despliegue | Dockerfiles multi-stage, Docker Compose local, Dokploy/VPS |

## Estructura

```text
apps/
  api/        API NestJS (puerto 3001) — 28 módulos de dominio
  web/        ERP Next.js (puerto 3000)
  site/       Sitio público Next.js (puerto 3002)
packages/
  database/   Prisma schema, migraciones y seed
  shared/     Tipos y utilidades compartidas
scripts/      Respaldos, restauración, smoke de producción
docs/         Operación, despliegue, seguridad, módulos y runbooks
specs/        Especificaciones SDD y plan histórico
.github/      CI con GitHub Actions
```

Módulos principales del API: `auth`, `clinic`, `users`, `roles`, `patients`, `appointments`, `queue`, `medical-records`, `prescriptions`, `documents`, `service-catalog`, `service-orders`, `receipts`, `cash-sessions`, `billing` (legacy flag), `insurance`, `laboratory`, `imaging-orders`, `inventory`, `accounting`, `notifications`, `reports`, `site-content`, `public-booking`, `specialties`, `rooms`, `holidays`, `cie10`.

## Requisitos

- Node.js ≥ 22.12 (`.nvmrc` = 22)
- pnpm 9.15.4 (`corepack enable && corepack prepare pnpm@9.15.4 --activate`)
- PostgreSQL 18 (local o Docker)

## Inicio rápido

```bash
cp .env.example .env
pnpm install
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed

pnpm dev:api    # http://localhost:3001/api
pnpm dev:web    # http://localhost:3000
pnpm dev:site   # http://localhost:3002
```

Usuarios demo locales (`pnpm db:seed`, nunca en producción): `admin@unior.local / Admin123!`, `recepcion@unior.local / Recep123!`, `doctor@unior.local / Doctor123!`, `contable@unior.local / Conta123!`, `farmacia@unior.local / Farma123!`, `lab@unior.local / Lab123!`, `imagenologia@unior.local / Imagen123!`.

## Scripts útiles

| Script | Descripción |
| --- | --- |
| `pnpm dev` | Inicia API + Web + sitio en paralelo |
| `pnpm build` | Compila database, shared, API, Web y sitio |
| `pnpm lint` | Lint de todos los workspaces |
| `pnpm test` | Pruebas unitarias API y Web |
| `pnpm test:e2e` | Pruebas E2E API con Supertest |
| `pnpm db:generate` / `db:migrate:deploy` / `db:seed` | Prisma |
| `pnpm smoke:prod` | Smoke HTTP de producción |
| `sh scripts/backup-all.sh` | Respaldo de PostgreSQL + uploads (ver `docs/BACKUPS.md`) |
| `sh scripts/restore-postgres.sh <dump>` | Restauración de base |
| `sh scripts/restore-uploads.sh <tar.gz>` | Restauración de uploads |

## Seguridad y calidad

- RBAC con guards globales (`JwtAuthGuard` → `PasswordChangeGuard` → `RolesGuard` → `PermissionsGuard`) y permisos en JWT.
- Aislamiento por sede (`clinicId`) en todos los módulos clínicos, financieros y de inventario/proveedores.
- Auditoría de mutaciones/exportaciones con pantalla `/audit`; contraseñas bcrypt; alta con correo de bienvenida y contraseña temporal de cambio obligatorio; recuperación de contraseña con token de un solo uso, correo Resend con marca y pantallas `/forgot-password`, `/reset-password` y `/change-password`.
- Correos transaccionales con cabecera degradado rojo, logo embebido y pie institucional (`docs/EMAILS.md`).
- Rate limiting, Helmet, validación estricta de DTOs, CORS por lista blanca, WebSocket autenticado por salas de clínica.
- Cabeceras de seguridad y CSP en Web y sitio (`docs/SECURITY_HARDENING.md`); plan de cookies `HttpOnly` documentado.
- Observabilidad: request ID (`x-request-id`), logs con usuario/estado/duración, health ampliado y alertas de respaldo por webhook (`docs/OBSERVABILITY.md`).
- CI en `.github/workflows/ci.yml`: instala, migra, siembra, lint, unitarias, E2E, builds y `pnpm audit --prod --audit-level=high`.
- Documentación de seguridad vigente en `docs/SECURITY_AUDIT.md` y modelo de amenazas en `THREAT-MODEL.md`.

## Documentación

- [Modelo de amenazas](THREAT-MODEL.md)
- [Integración continua / GitHub Actions](docs/CI.md)
- [Auditoría de seguridad](docs/SECURITY_AUDIT.md)
- [Endurecimiento web y cookies HttpOnly](docs/SECURITY_HARDENING.md)
- [Operaciones](docs/OPERATIONS.md)
- [Respaldos](docs/BACKUPS.md)
- [Despliegue Dokploy](docs/DEPLOY_DOKPLOY.md)
- [Migraciones](docs/MIGRATIONS.md)
- [Contabilidad y cierre de gestión](docs/ACCOUNTING_CLOSE.md)
- [Correos transaccionales](docs/EMAILS.md)
- [Observabilidad, auditoría y alertas](docs/OBSERVABILITY.md)
- [Inventario](docs/INVENTORY.md)
- [Buzón de contactos del sitio](docs/CONTACTS.md)
- [Importación de catálogos Excel](docs/CATALOG_IMPORT.md)
- [Imagenología](docs/IMAGING.md)
- [Roles](docs/ROLES.md)
- [Performance](docs/PERFORMANCE.md)
- [Checklist go-live](docs/GO_LIVE_CHECKLIST.md)
- [Checklist de pruebas manuales](docs/MANUAL_TEST_CHECKLIST.md)
- [Changelog](CHANGELOG.md)

## Mejoras pendientes / backlog

- Migración de sesión a cookies `HttpOnly` + BFF (plan en `docs/SECURITY_HARDENING.md`).
- Configurar en el VPS/Dokploy: cron de `backup-all.sh`, bucket externo con versionado/lifecycle, `BACKUP_ALERT_WEBHOOK_URL`, `verify-restore.sh` semanal y clave de cifrado fuera del servidor; evaluar PITR.
- Inventario: movimientos de apertura, órdenes de compra y conteos físicos.
- Exportaciones operativas y contables: recibos, vales de caja, antigüedad CxC/CxP y reportes de citas/productividad/financiero/clínico/lab/imagenología/facturación.
- WhatsApp/SMS reales, portal del paciente, telemedicina e integraciones clínicas.
- Pruebas E2E de navegador (Playwright) y observabilidad externa (Sentry/métricas/alertas).
