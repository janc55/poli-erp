# Changelog

## [Sin publicar] — 2026-12-21

### Bienvenida de usuarios y cambio obligatorio de contraseña

- Al crear un usuario, el formulario permite generar una **contraseña temporal segura** y enviar un **correo de bienvenida** con el email de acceso, la contraseña temporal y el enlace al ERP.
- Los usuarios creados con bienvenida quedan con `mustChangePassword = true`: al iniciar sesión son redirigidos a `/change-password` y la API bloquea el resto de endpoints (salvo perfil, cambio de contraseña y logout) hasta que definan su contraseña personal.
- Si el administrador define manualmente una nueva contraseña desde **Editar usuario**, también se marca el cambio obligatorio para el siguiente inicio de sesión.
- La recuperación de contraseña y el cambio voluntario limpian el flag y revocan las sesiones. Migración `20261223100000_user_must_change_password`.

### Edición de pacientes

- La lista de pacientes ahora enlaza al detalle desde el nombre e incluye botón **Editar**; el detalle muestra **Editar paciente** con formulario completo (datos personales, contacto, contacto de emergencia e información clínica).
- Backend `PUT /api/patients/:id` ampliado para los campos de contacto, emergencia y notas, con validación de CI duplicada en la sede.

### Buzón de contactos del sitio

- Nuevo `ContactMessage` (`contact_messages`) con estados `NEW/READ/ATTENDED/ARCHIVED`, notas internas y trazabilidad de atención.
- Endpoint público `POST /api/public/contact` con validación, honeypot y rate limit; formulario `/contacto` del sitio guarda la consulta y mantiene el enlace opcional a WhatsApp.
- Backend `GET/PATCH /api/contacts` filtrado por clínica y pantalla `/contacts` en el ERP para recepción y administración (permisos `contacts:read`/`contacts:write`, migración con permisos para instalaciones existentes). Ver `docs/CONTACTS.md`.
- Pruebas E2E del flujo público, buzón, permisos y auditoría; corregida una prueba unitaria de citas dependiente de la zona horaria del runner de CI (ahora usa UTC explícito para `America/La_Paz`) y las suites E2E de laboratorio e imagenología crean su propio paciente temporal en lugar de depender de datos demo.

### Bloque C: inventario, exportaciones y recordatorio de 24 h

- Inventario: el stock inicial de productos creados o importados genera un movimiento `OPENING` y asiento contable; migración con backfill de aperturas para productos existentes con stock sin kardex.
- Órdenes de compra (`/api/inventory/purchase-orders`): correlativo `OC-YYYY-NNNNNN`, emisión, recepción total/parcial con movimientos `IN`, actualización de costo y generación/actualización automática de la cuenta por pagar del proveedor; pestaña **Órdenes de compra** en Inventario.
- Conteos físicos (`/api/inventory/counts`): borrador con snapshot del stock, registro de cantidades contadas, aplicación transaccional con movimientos `ADJUSTMENT` y asientos por diferencias, cancelación; pestaña **Conteos** en Inventario.
- Exportaciones contables Excel adicionales: recibos, vales de caja y antigüedad de saldos CxC/CxP (con filtro de estado en CxC/CxP y botones en Recibos y Caja).
- Exportaciones Excel de reportes operativos: citas por fecha, productividad médica, financiero, clínico, laboratorio, imagenología y facturación (`GET /api/reports/export`).
- Recordatorio de cita ampliado a **24 horas y 1 hora antes** por correo; se reprograma y cancela junto con la cita.
- Pendientes del Bloque C (requieren proveedor/definición funcional): WhatsApp/SMS reales, buzón de contactos del sitio, portal del paciente, telemedicina e integraciones clínicas.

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
