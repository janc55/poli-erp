# Contexto técnico — Poli-ERP UNIOR

**Actualizado:** 2026-12-21  
**Nota:** este documento reemplaza el brief de auditoría anterior, que describía vulnerabilidades ya corregidas. Para el detalle de seguridad vigente ver `docs/SECURITY_AUDIT.md` y `THREAT-MODEL.md`.

## 1. Propósito

ERP/HIS para el Policonsultorio UNIOR (Bolivia, moneda `BOB`/`Bs.`, `es-BO`, zona `America/La_Paz`): gestión ambulatoria integral desde la reserva y el registro del paciente hasta la atención clínica, diagnósticos, caja/recibos, contabilidad, inventario, reportes y sitio público.

## 2. Arquitectura actual

- **Monorepo** pnpm + Turborepo:
  - `apps/api`: NestJS 10 + Prisma 6 + PostgreSQL 18. Prefijo global `/api`, Swagger condicional (`ENABLE_SWAGGER`), Helmet, CORS por lista blanca, `ValidationPipe` estricto, `GlobalExceptionFilter`, `LoggingInterceptor`, `DecimalSerializerInterceptor`.
  - `apps/web`: Next.js 15.5 (App Router, React 19, Tailwind), cliente API propio con refresh de token, layout con sidebar/header, tema claro/oscuro, componentes UI compartidos.
  - `apps/site`: sitio público Next.js independiente con contenido institucional versionado, noticias/promociones desde la API, reserva web y SEO/JSON-LD.
  - `packages/database`: schema Prisma (~69 modelos), migraciones y seed idempotente (demo y producción).
  - `packages/shared`: tipos y enums compartidos.
  - `scripts/`: respaldo/restauración de PostgreSQL y uploads, smoke de producción.
  - `.github/workflows/ci.yml`: CI con migraciones, seed, lint, unitarias, E2E, builds y auditoría de dependencias.

## 3. Dominios implementados

- **Administración**: clínica/configuración, usuarios, roles/permisos, especialidades, consultorios, feriados, CIE-10, catálogo de servicios, aseguradoras/convenios, contenido del sitio.
- **Pacientes y agenda**: pacientes con datos completos, búsqueda, timeline, citas con validación de disponibilidad, reprogramación, cancelación, lista de espera, check-in y cola OPD en tiempo real (Socket.IO con polling de respaldo), consultorios.
- **Clínica**: HCE versionada con diagnósticos CIE-10, signos vitales, firma/impresión PDF, recetas con PDF/QR y dispensación, documentos del paciente con upload/descarga (local/S3), laboratorio (catálogo, órdenes, resultados, validación/corrección, insumos) e imagenología (catálogo, órdenes internas/externas/directas, realización con checklist, informe narrativo, validación/corrección, adjuntos/URL PACS, PDF).
- **Comercial y caja**: órdenes de servicio, recibos correlativos con PDF/QR, pagos mixtos/QR, sesiones de caja, arqueo, vales y comprobantes. Facturación fiscal SIN queda latente con feature flags.
- **Contabilidad**: plan de cuentas boliviano, partida doble, asientos manuales y automáticos desde recibos/caja/inventario/CxC/CxP, períodos con cierre/reapertura, cierre de gestión anual con asiento de cierre y reapertura auditada, libros y estados financieros, CxC/CxP, bancos/conciliaciones, exportaciones PDF/XLSX (mayor, sumas y saldos, resultados, balance, libro diario, cierre de gestión, CxC/CxP, antigüedad de saldos, recibos y vales).
- **Inventario**: productos, lotes/vencimientos, movimientos transaccionales con asiento contable (incluida apertura de stock inicial), órdenes de compra con recepción parcial/total y CxP automática, conteos físicos con ajuste, proveedores por clínica, catálogos, alertas de stock/vencimiento, importación/exportación Excel.
- **Notificaciones y sitio**: cola de correos con Resend, confirmación/recordatorios (24 h y 1 h)/reprogramación/resultados listos, plantillas; buzón interno de consultas del formulario de contacto del sitio (`/contacts`, permisos `contacts:read/write`); sitio público con noticias, promociones, servicios, FAQ y reserva web pendiente de confirmación por recepción.
- **Reportes**: dashboard, citas por fecha, productividad médica, financiero, clínico, laboratorio, imagenología y facturación, con exportación Excel.

## 4. Seguridad y multi-sede

- Usuarios nuevos reciben contraseña temporal por correo con marca institucional y quedan obligados a cambiarla en el primer inicio de sesión (`mustChangePassword` y bloqueo de API hasta completarlo).
- RBAC: guards globales `JwtAuthGuard → PasswordChangeGuard → RolesGuard → PermissionsGuard`; `SUPER_ADMIN` transversal.
- JWT de acceso + refresh tokens opacos persistidos; bcrypt coste 12; recuperación de contraseña con token hasheado, expiración y revocación de refresh tokens, correo Resend con marca y pantallas `/forgot-password` y `/reset-password` en el ERP.
- `clinicId` se toma siempre del usuario autenticado; filtros por sede en servicios y pruebas E2E multi-clínica. `Supplier` ya incorpora `clinicId` y código único por clínica.
- Auditoría en mutaciones y exportaciones; pantalla `/audit` con filtros y detalle; exportación de pacientes restringida a `SUPER_ADMIN`.
- WebSocket `/queue` valida JWT y usa salas `queue:<clinicId>:<specialtyId>`.
- Uploads validados (tamaño, MIME, nombre saneado, clave aleatoria) y con control de pertenencia.
- Cabeceras de seguridad/CSP en Web y sitio; plan de cookies `HttpOnly` en `docs/SECURITY_HARDENING.md`.
- Respaldos con dump custom, checksum, cifrado opcional, alertas por webhook, subida S3-compatible, restauración verificada y simulacro automático `verify-restore.sh`.
- Correos transaccionales con plantilla de marca (degradado rojo + logo inline), auditable desde `/notifications`.

## 5. Calidad y operación

- Pruebas: 183 unitarias API, 56 E2E API (15 suites), 10 unitarias Web; lint API sin errores.
- Observabilidad: request ID, logs estructurados básicos, health con versión/uptime/DB, pantalla de auditoría y webhook de alertas de respaldo.
- CI en GitHub Actions (`.github/workflows/ci.yml`).
- Despliegue en Dokploy con Dockerfiles multi-stage; PostgreSQL 18 con volumen persistente, API aplica migraciones al arrancar; seed de producción estricto.
- Documentación operativa completa en `docs/` y modelo de amenazas en `THREAT-MODEL.md`.

## 6. Riesgos y pendientes conocidos

Ver `THREAT-MODEL.md` §9 y `README.md` (backlog): tokens en `localStorage` + plan HttpOnly, programación/verificación de respaldos en VPS, PITR opcional, observabilidad externa/Sentry, Playwright, imágenes reales del sitio, WhatsApp/SMS, portal del paciente, telemedicina e integraciones clínicas.
