# Changelog

## [Sin publicar] — 2026-12-21

### Bloque B: correos, recuperación de contraseña, auditoría y observabilidad

- Plantilla de correos rediseñada con degradado rojo de marca, logo inline vía CID, tarjetas de detalle y botones CTA (citas, recordatorios, reprogramación, solicitud web, laboratorio, imagenología y recuperación de contraseña). Ver `docs/EMAILS.md`.
- Recuperación de contraseña completa: envío de enlace por Resend y pantallas `/forgot-password` y `/reset-password` en el ERP.
- Pantalla de auditoría `/audit` y endpoint `GET /api/audit` filtrable por sede, usuario, entidad, acción y fechas.
- Observabilidad: `x-request-id`, logs con usuario/estado/duración, health con versión/uptime y documentación en `docs/OBSERVABILITY.md`.
- Respaldos: alertas por webhook (`BACKUP_ALERT_WEBHOOK_URL`), simulacro `scripts/verify-restore.sh` y ejemplo de cron (`scripts/backup-cron.example`).
- Middleware protege todas las rutas del dashboard y las nuevas rutas son públicas solo para login/recuperación.

### Preparación para auditoría

- CI con GitHub Actions (`.github/workflows/ci.yml`): migraciones, seed, lint, unitarias, E2E, builds y `pnpm audit --prod --audit-level=high`.
- Nuevo `THREAT-MODEL.md` y documentación actualizada (`README.md`, `SYSTEM_CONTEXT_BRIEF.md`, `docs/SECURITY_AUDIT.md`, `docs/SECURITY_HARDENING.md`).
- `Supplier` aislado por clínica (`clinicId`, código único por sede) con migración y backfill; listado, creación, importación, exportación y CxP validan la sede.
- Eliminado el permiso `patients:export` (la exportación queda restringida por rol `SUPER_ADMIN`) y eliminado el endpoint placeholder de exportación en reportes.
- Cabeceras de seguridad y CSP en Web y sitio público; documentado plan de cookies `HttpOnly` + CSRF.
- Override `unzipper@^0.12.5` (corrige Zip Slip transitivo de `exceljs`); auditoría de producción sin altas/críticas.
- Respaldos, exportaciones de pacientes/inventario, cierre de gestión contable e importación/exportación de inventario.

### Imagenología

- Nuevo módulo de órdenes de imagenología (Tomografía, Ecografía, Rayos X): catálogo administrable, órdenes internas/externas/directas, bandeja de trabajo, realización con checklist de seguridad, informe narrativo, validación, corrección con trazabilidad, adjuntos y PDF.
- Nuevo rol `IMAGING` con permisos granulares `imaging:*`, acceso desde HCE, sidebar, Administración y Reportes.
- Integración con órdenes de servicio (`IMAGING_ORDER`), seguros, adelantos, inventario de insumos y notificación `IMAGING_REPORT_READY`.
- Estudios demo frecuentes de Tomografía, Ecografía y Rayos X en el seed.
- Importación masiva desde Excel `.xlsx` para catálogos de laboratorio e imagenología, con plantillas descargables, actualización por nombre y reporte de filas con error. Ver `docs/CATALOG_IMPORT.md`.

## [1.1.0] — 2026-12-04

### Branding y experiencia

- Rediseño visual con la línea gráfica de Policonsultorio UNIOR: rojo `#911A1C → #EE312E`, blanco y gris `#58595B`.
- Login en pantalla dividida con panel rojo, logo vertical blanco y formulario optimizado.
- Logo horizontal en el sidebar y versión blanca para modo oscuro.
- Nuevos tokens de color y componentes compartidos (botones, inputs, tablas, modales, tabs y alertas).
- Modo oscuro con persistencia local, detección de preferencia del sistema y toggle en login/header.
- Logo integrado en PDFs (A4 y 80 mm), favicon/metadatos y recursos de marca centralizados.

## [1.0.0] — 2026-12-04

### Añadido

- ERP de policonsultorio: pacientes, citas, cola OPD, HCE, recetas, laboratorio, inventario, seguros, caja, recibos y reportes.
- RBAC con permisos por módulo, auditoría y aislamiento multi-sede.
- Órdenes de servicio, pagos mixtos, vales de caja, arqueo y cierre.
- PDFs A4/80 mm y almacenamiento local/S3.
- Contabilidad de partida doble: plan de cuentas, períodos, asientos CI/CE/CT, reversión, CxC/CxP y bancos.
- Integración contable automática desde recibos, caja, inventario y pagos.
- Libro Mayor, Balance de Sumas y Saldos, Estado de Resultados y Balance General con exportación PDF/XLSX.
- UI `/accounting` con resumen, diario, mayor, plan/mapeo, estados financieros y finanzas.
- Dockerfiles multi-stage, Docker Compose, Nixpacks de respaldo y guía Dokploy.
- Seed de producción con SUPER_ADMIN desde variables de entorno.

### Seguridad

- Next.js 15.5.29, React 19.3.1 y overrides para dependencias transitivas vulnerables.
- `pnpm audit --prod`: 0 críticas y 0 altas.
- Rate limiting global y específico en login/recuperación.
- Helmet, CORS multi-origen, WebSocket autenticado y uploads validados.
- Pruebas E2E de RBAC, IDOR, cabeceras, CORS y throttling.

### Calidad

- 139 pruebas unitarias API, 10 pruebas web y 13 pruebas E2E.
- Documentación: despliegue, migraciones, roles, seguridad y performance.
