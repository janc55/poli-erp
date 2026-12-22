# Auditoría de seguridad — estado actual

**Fecha de actualización:** 2026-12-21  
**Alcance:** API NestJS, ERP Web, sitio público, autenticación, RBAC, aislamiento multi-sede, WebSocket, uploads, exportaciones, cabeceras, rate limiting, respaldos y dependencias.  
**Documentos relacionados:** [`THREAT-MODEL.md`](../THREAT-MODEL.md), [`docs/SECURITY_HARDENING.md`](./SECURITY_HARDENING.md), [`docs/BACKUPS.md`](./BACKUPS.md).

## 1. Resumen ejecutivo

- RBAC y guards globales activos: `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`.
- Aislamiento por sede (`clinicId`) aplicado en módulos clínicos, financieros, inventario y proveedores.
- `pnpm audit --prod --audit-level=high`: **0 críticas, 0 altas** al 2026-12-21 (quedan 9 moderadas transitivas).
- **55 pruebas E2E** (14 suites), **179 unitarias API** y **10 unitarias Web** en verde.
- CI en GitHub Actions ejecuta migraciones, seed, lint, pruebas, builds y auditoría de dependencias.

## 2. Autenticación, sesiones y RBAC

- Contraseñas con bcrypt (coste 12).
- Access token JWT de corta duración y refresh token opaco persistido/revocable.
- Reset de contraseña: token aleatorio de 32 bytes, hash SHA-256 en BD, un solo uso, expiración 60 min, revocación de refresh tokens y auditoría.
- El enlace de recuperación se envía por Resend con plantilla de marca (degradado rojo + logo inline) y las pantallas `/forgot-password` y `/reset-password` están disponibles en el login. El backend solo devuelve `debugToken` fuera de producción para pruebas.
- `SUPER_ADMIN` conserva acceso transversal; `ADMIN` tiene permisos operativos pero no reabre períodos/gestión contable.
- La exportación de pacientes (`GET /api/patients/export`) está restringida por rol a `SUPER_ADMIN`; se eliminó el permiso granular `patients:export` que inducía a error en la matriz de roles.
- Pruebas E2E cubren `403` para recepción en usuarios/inventario/contabilidad/auditoría y exportación de pacientes, además del flujo completo forgot-password → reset → login.

## 3. Aislamiento multi-sede (IDOR)

- Pruebas E2E con dos clínicas: paciente/documento/HCE de otra sede responde `404`.
- `Supplier` ahora pertenece a una clínica (`clinicId`) con código único por sede; listado, creación, importación, exportación y cuentas por pagar validan la sede. Migración `20261221120000_supplier_clinic_scope` con backfill.
- `InventoryService.createProduct` valida que el proveedor pertenezca a la clínica.
- Todos los endpoints nuevos deben tomar `clinicId` de `@CurrentUser()` y validar pertenencia antes de operar por ID.

## 4. WebSocket y archivos

- Namespace `/queue`: valida JWT en `handleConnection`; la sala se arma con el `clinicId` del token (`queue:<clinicId>:<specialtyId>` y `:all`); sin broadcast global.
- Frontend usa Socket.IO con fallback de polling (30 s con socket sano, 5 s si no hay socket).
- Uploads: límite configurable, MIME permitido, nombre saneado y clave aleatoria por clínica/paciente; descarga/borrado con validación de pertenencia.
- Exportaciones (pacientes, inventario, contabilidad) se registran en auditoría cuando aplica y usan `Cache-Control: no-store`.

## 5. Cabeceras, CORS y abuso

- Helmet activo en la API; Swagger desactivado con `ENABLE_SWAGGER=false`.
- CORS multi-origen por `CORS_ORIGIN`.
- Rate limiting global configurable; login 5/60 s, forgot-password 3/60 s, reserva pública 6/10 min.
- Web ERP y sitio público ahora envían CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS en producción y `poweredByHeader: false` (ver `docs/SECURITY_HARDENING.md`).
- **Riesgo residual conocido:** tokens en `localStorage` y cookie de middleware no `HttpOnly`. El plan de migración a BFF + cookies `HttpOnly` + CSRF está en `docs/SECURITY_HARDENING.md`.

## 6. Dependencias y cadena de suministro

- Overrides de seguridad en `package.json` (`pnpm.overrides`), incluido `unzipper@^0.12.5` para corregir Zip Slip en la dependencia transitiva de `exceljs`.
- `pnpm audit --prod --audit-level=high` en verde (sin altas/críticas). Quedan 9 avisos moderados de dependencias transitivas (Nest/Prisma/tooling); revisar periódicamente y actualizar cuando existan parches compatibles.
- CI ejecuta la auditoría con umbral `high` para bloquear regresiones graves.

## 7. Respaldos y recuperación

- Scripts `backup-postgres.sh`, `backup-uploads.sh`, `backup-all.sh`, `restore-postgres.sh`, `restore-uploads.sh` y `verify-restore.sh` con dump custom, checksum SHA-256, cifrado opcional AES-256, retención local, lock, subida opcional a S3/R2/B2, webhook de alertas (`BACKUP_ALERT_WEBHOOK_URL`) y simulacro de restauración en base/carpeta temporal.
- Sanitización de `DATABASE_URL` para eliminar `?schema=public` antes de `pg_dump`/`pg_restore`.
- Probado backup/restauración real de base y uploads con PostgreSQL 18 en contenedor, incluido el simulacro `verify-restore.sh` y alertas por webhook.
- **Pendiente operativo:** programación en Dokploy/VPS (`scripts/backup-cron.example`), bucket externo con versionado/lifecycle y clave fuera del servidor; evaluar PITR si se requiere RPO < 24 h.

## 8. Evidencias automatizadas

```sh
pnpm --filter @poli-erp/api test         # 33 suites, 179 pruebas
pnpm --filter @poli-erp/api test:e2e     # 14 suites, 55 pruebas
pnpm --filter @poli-erp/web test         # 4 archivos, 10 pruebas
pnpm lint                                # API sin errores
pnpm audit --prod --audit-level=high     # 0 altas/críticas
```

## 9. Prioridades abiertas

1. Ejecutar plan de cookies `HttpOnly` + CSRF.
2. Configurar y evidenciar backups automáticos + bucket/alertas/restauración en producción.
3. Añadir observabilidad externa (Sentry/métricas/alertas de infraestructura) y completar revisión operativa periódica de `/audit`.
4. Extender pruebas E2E de navegador y revisar los 9 avisos moderados.
