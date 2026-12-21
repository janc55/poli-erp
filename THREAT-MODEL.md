# Modelo de amenazas — Poli-ERP UNIOR

**Última revisión:** 2026-12-21  
**Alcance:** API NestJS (`apps/api`), ERP Web (`apps/web`), sitio público (`apps/site`), PostgreSQL, almacenamiento de archivos, WebSocket de cola OPD y scripts de respaldo/restauración.  
**Uso:** insumo para revisiones de seguridad y para la auditoría con la skill de Cloudflare.

---

## 1. Resumen del sistema

Poli-ERP es un sistema de gestión ambulatoria para el Policonsultorio UNIOR. Maneja datos clínicos y financieros sensibles de pacientes y personal, con separación lógica por clínica/sede (`clinicId`).

Componentes principales:

- **API NestJS 10** con Prisma ORM y PostgreSQL 18, prefijo `/api`.
- **Web ERP Next.js 15** (App Router) para personal autenticado.
- **Sitio público Next.js** con contenido institucional y solicitud de citas en línea.
- **WebSocket Socket.IO** (`/queue`) para la cola OPD.
- **Almacenamiento** local (`/app/uploads`) o S3-compatible (`STORAGE_DRIVER`).
- **Correo** transaccional con Resend (cola `notification_messages`).
- **Scripts** de respaldo/restauración para PostgreSQL y uploads (cifrado opcional con `openssl`).

---

## 2. Activos a proteger

| Activo | Criticidad | Ubicación |
| --- | --- | --- |
| Datos identificables y clínicos de pacientes (HCE, alergias, diagnósticos, resultados) | Crítica | PostgreSQL |
| Usuarios, contraseñas hasheadas, refresh tokens y tokens de reset | Crítica | PostgreSQL |
| Documentos y adjuntos de imagenología | Crítica | `/app/uploads` o S3 |
| Información financiera: recibos, caja, facturación, contabilidad, inventario | Alta | PostgreSQL |
| Secretos de aplicación (`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RESEND_API_KEY`, credenciales S3) | Crítica | Variables de entorno / Dokploy |
| Respaldos de base y uploads | Crítica | `BACKUP_DIR` y bucket externo |
| Disponibilidad del servicio y de la cola de pacientes | Alta | API, Web, PostgreSQL |
| Contenido público (noticias, promociones, servicios) | Media | PostgreSQL / `apps/site/src/content` |

---

## 3. Actores y roles

- **Visitante público**: sin autenticación; consume sitio, noticias, promociones y disponibilidad pública; puede enviar solicitud de cita.
- **Paciente**: titular de los datos; no existe portal del paciente en el MVP (`Role.PATIENT` reservado).
- **Recepción (RECEPTION)**: registra pacientes, agenda, check-in, cola, órdenes de servicio, recibos y caja.
- **Enfermería (NURSE)**: pacientes, documentos, cola y apoyo clínico.
- **Médico (DOCTOR)**: sus pacientes/citas, HCE, recetas y solicitudes de laboratorio/imagenología.
- **Laboratorio (LAB)**: órdenes de laboratorio, resultados y consulta clínica autorizada.
- **Imagenología (IMAGING)**: bandeja de órdenes, realización, informes, adjuntos y entrega.
- **Farmacia (PHARMACY)**: inventario, productos, lotes, movimientos y dispensación.
- **Contabilidad (ACCOUNTING)**: contabilidad, cierres, CxC/CxP, bancos, recibos/caja en consulta y exportaciones.
- **Administración (ADMIN)**: operación completa y catálogos; no reabre períodos contables.
- **SUPER_ADMIN**: acceso transversal, usuarios, roles, configuración y exportación de pacientes; puede reabrir gestión contable.
- **Atacante externo / usuario malicioso / cuenta comprometida**: intenta acceder a otra sede, elevar privilegios, exfiltrar datos o alterar registros.
- **Proveedores externos**: Resend (correo), S3-compatible (si se activa) y GitHub/Dokploy (código y despliegue).

---

## 4. Límites de confianza y flujos

```text
Internet
  ├─ Sitio público (Next.js) ──> API pública (/api/public/*, /api/public/booking/*)
  └─ ERP Web (Next.js) ──JWT Bearer──> API NestJS ──Prisma──> PostgreSQL
                                         ├─ WebSocket /queue (JWT en handshake)
                                         ├─ Storage local / S3
                                         └─ Cola de correo ──> Resend

Dokploy / VPS
  ├─ API + Web + Sitio + PostgreSQL (red interna)
  ├─ Volumen uploads
  └─ Cron/Job de respaldo ──> almacenamiento local + bucket S3/R2/B2
```

Límites clave:

1. **Público → API pública**: endpoints sin JWT, sujetos a rate limiting; solo deben exponer catálogo/disponibilidad y aceptar solicitudes de cita.
2. **Navegador ERP → API autenticada**: JWT en `Authorization: Bearer`; la API valida firma, usuario activo y permisos en cada request.
3. **API → PostgreSQL**: el `clinicId` del token es la frontera multi-sede; nunca se confía en `clinicId` enviado por el cliente.
4. **API → almacenamiento**: claves aleatorias por clínica/paciente y validación de pertenencia antes de descargar/borrar.
5. **WebSocket**: el token se valida en el handshake; la sala usa el `clinicId` del JWT.
6. **Operación → respaldos**: datos salen del VPS cifrados o hacia un bucket privado con credenciales mínimas.

---

## 5. Controles existentes

- Autenticación JWT de acceso corto + refresh tokens opacos persistidos y revocables.
- Contraseñas con bcrypt (coste 12); token de recuperación hasheado SHA-256, un solo uso, expiración 1 h y revocación de refresh tokens.
- Guards globales en orden: `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`; `SUPER_ADMIN` transversal.
- Aislamiento por `clinicId` en pacientes, citas, HCE, documentos, recetas, laboratorio, imagenología, caja, recibos, contabilidad, inventario y proveedores.
- Validación global con `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).
- Helmet, CORS por lista blanca, rate limiting global y reforzado en login/recuperación/reserva pública.
- WebSocket autenticado con salas por clínica/especialidad; sin broadcast global.
- Uploads con límite de tamaño, MIME permitido, nombre saneado y clave aleatoria.
- Auditoría (`Audit`) en mutaciones sensibles y exportaciones relevantes.
- PDFs y exportaciones Excel generados en servidor; respuestas con `Cache-Control: no-store` en descargas.
- Cabeceras de seguridad y CSP en Web ERP y sitio público (ver `docs/SECURITY_HARDENING.md`).
- Respaldos con dump lógico, checksum SHA-256, cifrado opcional, subida opcional y restauración verificada.
- CI en GitHub Actions con migraciones, seed, lint, unitarias, E2E, builds y auditoría de dependencias altas/críticas.
- Seed de producción sin usuarios demo y sin catálogos demo por defecto.

---

## 6. Amenazas principales y mitigaciones

| Amenaza | Ejemplo | Mitigación actual / esperada |
| --- | --- | --- |
| IDOR entre sedes | Usuario de sede A consulta paciente/documento de sede B | Filtro obligatorio por `clinicId` / relación padre; pruebas E2E multi-sede. Revisar cada endpoint nuevo. |
| Escalada de privilegios | Recepción accede a usuarios/contabilidad o exporta pacientes | Guards por permiso y rol; exportación de pacientes solo `SUPER_ADMIN`; pruebas 403. |
| Fuerza bruta / credential stuffing | Intentos repetidos en `/auth/login` | Throttle 5/60 s en login, 3/60 s en forgot-password, contraseña bcrypt. |
| Abuso de reserva pública | Spam de solicitudes de cita | Throttle 6/10 min, validación de disponibilidad y duplicados, confirmación manual por recepción. |
| XSS y robo de sesión | Script malicioso lee `localStorage` | CSP y cabeceras; riesgo residual por tokens en `localStorage`; plan de cookies `HttpOnly` en `docs/SECURITY_HARDENING.md`. |
| Enumeración de recursos | IDs secuenciales o mensajes diferenciados | UUIDs; mensajes genéricos en forgot-password y `404` en recursos de otra sede. |
| Manipulación de archivos | Path traversal, MIME falso, sobrescritura | Claves aleatorias, `assertSafeKey`, límite de tamaño/MIME, nombre saneado. |
| Inyección SQL / NoSQL | Inputs maliciosos | Prisma parametrizado; validación DTO; no se construyen queries crudas con input de usuario. |
| Condiciones de carrera | Pagos, stock, numeraciones correlativas | Transacciones Prisma + locks de secuencia; revisar nuevos flujos. |
| Fuga de secretos | `.env` en Git/imagen, logs con tokens | `.env` ignorado y excluido de Docker; logs sin tokens; secretos en Dokploy. |
| Pérdida de datos | Borrado accidental, ransomware, fallo de disco | Respaldos diarios cifrados fuera del VPS, retención y prueba de restauración. |
| Dependencias vulnerables | CVE en paquetes transitivos | Overrides de seguridad, `pnpm audit --prod --audit-level=high` en CI; revisar moderadas periódicamente. |
| Denegación de servicio | Payloads grandes, uploads, WebSocket | Límites de body/multipart, rate limiting, timeouts y monitoreo. |

---

## 7. Invariantes de seguridad y negocio

1. Toda ruta privada requiere JWT válido y usuario activo; los endpoints públicos están marcados con `@Public()` y limitados a catálogo/reserva/health/auth.
2. Toda consulta o mutación de un recurso de sede usa el `clinicId` del token; un recurso de otra sede responde `404` o no aparece en listados.
3. Los permisos se verifican en la API, no solo en la UI.
4. Los cambios sensibles quedan auditados con `userId` válido.
5. Los documentos solo se sirven si pertenecen al paciente/clínica autorizados.
6. Los asientos contables publicados cumplen partida doble y los cierres generan asiento/auditoría.
7. Los respaldos deben poder restaurarse y verificarse; un backup no probado se considera incompleto.
8. Los secretos nunca se versionan ni se imprimen en logs.

---

## 8. Supuestos y fuera de alcance

- El despliegue es de una sola instancia de API/Web en Dokploy; si se escala horizontalmente habrá que revisar almacenamiento de sesiones/rate limit y la cola de notificaciones (hoy en memoria del proceso).
- La base PostgreSQL está en red privada y no expuesta a Internet.
- El proveedor de infraestructura y GitHub están fuera del modelo de amenazas detallado.
- El cierre fiscal/tributario lo realiza la Universidad; el ERP solo cubre cierre contable de gestión.
- No hay visor DICOM/PACS ni integración con analizadores en el alcance actual.
- La recuperación de contraseña por correo y la migración a cookies `HttpOnly` son mejoras planificadas (ver `docs/SECURITY_HARDENING.md`).
- No hay PITR/WAL continuo; el RPO con dump diario puede ser de hasta ~24 h.

---

## 9. Riesgos abiertos priorizados

1. Tokens en `localStorage` y cookie de middleware no `HttpOnly` (riesgo XSS; plan de migración documentado).
2. Respaldos: scripts con alertas por webhook y simulacro `verify-restore.sh`; falta configurar en el VPS/Dokploy la programación, bucket externo, lifecycle y clave fuera del servidor, y evidenciar el simulacro.
3. Sin PITR/WAL; evaluar si el negocio exige RPO menor a 24 h.
4. Observabilidad externa pendiente (Sentry/métricas/alertas de infraestructura); ya existen request ID, health ampliado, `/audit` y webhook de respaldo.
5. Cobertura de UI con Playwright y pruebas de carga pendientes (pausa solicitada por el momento).
6. Dependencias moderadas restantes (9 moderadas en `pnpm audit --prod` a la fecha; sin altas/críticas).
