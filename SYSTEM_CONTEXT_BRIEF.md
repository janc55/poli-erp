# System Context Brief & Auditoría Técnica — Poli-ERP

## 1. Resumen Ejecutivo y Propósito

**Poli-ERP** es un sistema de gestión integral (ERP/HIS) para el **Policonsultorio UNIOR** (`README.md`), diseñado como monorepo multi-sede (`clinicId`) sobre PostgreSQL.

- **Lógica de negocio principal:** Orquesta el ciclo clínico-administrativo completo de atención ambulatoria (OPD):
  1. **Administración y catálogos:** Gestión de sedes (`Clinic`), especialidades médicas, consultorios, horarios de médicos, feriados, catálogo CIE-10, catálogo de servicios facturables y aseguradoras/convenios.
  2. **Pacientes y agenda:** Registro de pacientes por sede (`clinicId + dni`), historial longitudinal (`timeline`), agendamiento de citas con validación de disponibilidad de médico/consultorio, reagendamiento y cancelación.
  3. **Admisión y cola OPD:** Check-in del paciente a llegada (`Appointment` → `CHECKED_IN` + creación de `QueueEntry` con número de turno), tablero de sala de espera en vivo y llamado a consultorio (`IN_CONSULTATION` / `IN_PROGRESS`).
  4. **Historia Clínica Electrónica (HCE):** Registro de consulta por cita o independiente, signos vitales (`Json`), diagnósticos codificados con `Cie10Code`, versionado con snapshots (`MedicalRecordVersion`), firma clínica (`signedAt`, `signatureUrl`), emisión de recetas (`Prescription`) y órdenes de laboratorio (`LabOrder`).
  5. **Facturación y caja:** Emisión de facturas secuenciales (`FAC-YYYY-NNNNNN`) vinculadas a ítems de servicio, registro de pagos parciales/totales (`CASH`, `CARD`, `TRANSFER`, `INSURANCE`, `MIXED`), apertura/cierre de sesiones de caja (`CashSession`) y arqueo automático.
  6. **Inventario y reportes:** Control de productos, lotes con fecha de vencimiento (`ProductBatch`), movimientos de stock (`IN`, `OUT`, `ADJUSTMENT`, `TRANSFER`, `RETURN`), proveedores y métricas operativas, financieras y clínicas.
- **Usuarios finales:** Personal interno del policonsultorio según los 9 roles definidos en `packages/database/prisma/schema.prisma`: `SUPER_ADMIN`, `ADMIN`, `DOCTOR`, `NURSE`, `RECEPTION`, `ACCOUNTING`, `PHARMACY`, `LAB` (y `PATIENT` contemplado en el enum de BD, sin portal dedicado en el frontend actual).

---

## 2. Stack Tecnológico y Dependencias

Basado estrictamente en los `package.json` del monorepo y archivos de configuración raíz:

| Capa / Paquete | Tecnología / Librería | Versión (`package.json`) | Propósito / Observaciones |
| :--- | :--- | :--- | :--- |
| **Monorepo / Tooling** | `pnpm` / `turbo` / `typescript` / `prettier` | `pnpm@9.15.4` / `^2.3.3` / `^5.7.2` / `^3.4.2` | Workspaces (`apps/*`, `packages/*`), Node `>=20` (`package.json`, `.nvmrc`). |
| **Backend Core** | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` | `^10.4.15` | API REST prefijada en `/api` (`apps/api/package.json`, `apps/api/src/main.ts`). |
| **Backend Tiempo Real** | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` | `^10.4.15` / `^4.8.0` | Gateway Socket.IO en namespace `/queue` (`apps/api/src/modules/queue/queue.gateway.ts`). |
| **Backend Auth & Seguridad** | `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcryptjs`, `helmet`, `@nestjs/throttler` | `^10.2.0` / `^10.0.3` / `^0.7.0` / `^4.0.1` / `^2.4.3` / `^8.1.0` / `^6.4.0` | JWT + Refresh tokens en BD; hashing con `bcryptjs` (cost 12); rate limiting global y cabeceras HTTP. |
| **Validación & Docs API** | `class-validator`, `class-transformer`, `@nestjs/swagger` | `^0.14.1` / `^0.5.1` / `^8.1.0` | `ValidationPipe` global + OpenAPI en `/api/docs` (`apps/api/src/main.ts`). |
| **Base de Datos / ORM** | `@prisma/client`, `prisma` (PostgreSQL) | `^6.1.0` | Esquema en `packages/database/prisma/schema.prisma`, seed con `tsx` (`^4.19.2`) (`packages/database/package.json`). |
| **Testing Backend** | `jest`, `ts-jest`, `supertest`, `@nestjs/testing` | `^29.7.0` / `^29.2.5` / `^7.0.0` / `^10.4.15` | Tests unitarios (`*.spec.ts`) y E2E (`apps/api/test/*.e2e-spec.ts`). |
| **Frontend Framework** | `next`, `react`, `react-dom` | `^14.2.21` / `^18.3.1` | Next.js App Router (`output: 'standalone'`), `transpilePackages: ['@poli-erp/shared']` (`apps/web/next.config.mjs`). |
| **UI & Estilos** | `tailwindcss`, `postcss`, `autoprefixer`, `lucide-react`, `clsx`, `tailwind-merge` | `^3.4.17` / `^10.4.49` / `^10.4.20` / `^0.469.0` / `^2.1.1` / `^2.6.0` | Tailwind CSS con paleta `primary` azul customizada (`apps/web/tailwind.config.ts`). |
| **Auth / HTTP Web** | `fetch` nativo (`rawRequest`), `next-auth` *(no usado)* | `next-auth`: `^4.24.11` | Cliente HTTP propio en `apps/web/src/lib/api/client.ts`; `next-auth` está declarado en `apps/web/package.json` sin implementación. |
| **Inyección Env** | `dotenv-cli` | `^7.4.4` | Todos los scripts de `api`, `web` y `database` cargan `../../.env` explícitamente. |

---

## 3. Arquitectura y Estructura de Directorios

```text
poli-erp/
├── apps/
│   ├── api/                                # Backend NestJS (puerto 3001 por defecto)
│   │   ├── src/
│   │   │   ├── main.ts                     # Bootstrap, Helmet, CORS, ValidationPipe, Swagger
│   │   │   ├── app.module.ts               # Root module + ThrottlerGuard, GlobalExceptionFilter, LoggingInterceptor
│   │   │   ├── modules/                    # 19 módulos de dominio (Controller + Service + DTOs + Module)
│   │   │   │   ├── appointments/
│   │   │   │   ├── auth/                   # JwtStrategy + APP_GUARD (JwtAuthGuard)
│   │   │   │   ├── billing/
│   │   │   │   ├── cash-sessions/
│   │   │   │   ├── cie10/
│   │   │   │   ├── documents/
│   │   │   │   ├── holidays/
│   │   │   │   ├── insurance/
│   │   │   │   ├── inventory/
│   │   │   │   ├── lab-orders/
│   │   │   │   ├── medical-records/
│   │   │   │   ├── patients/
│   │   │   │   ├── prescriptions/
│   │   │   │   ├── queue/                  # REST + WebSocketGateway (/queue)
│   │   │   │   ├── reports/
│   │   │   │   ├── rooms/
│   │   │   │   ├── service-catalog/
│   │   │   │   ├── specialties/
│   │   │   │   └── users/
│   │   │   └── shared/                     # Transversal: PrismaModule, AuditModule, Guards, Filters, Health
│   │   └── test/                           # Tests E2E (Supertest)
│   └── web/                                # Frontend Next.js 14 App Router (puerto 3000)
│       └── src/
│           ├── middleware.ts               # Protección de rutas por cookie `poli_auth`
│           ├── app/
│           │   ├── layout.tsx / page.tsx   # Root layout (Inter, lang="es") + redirect("/") -> "/login"
│           │   ├── (auth)/login/page.tsx   # Pantalla de login
│           │   └── (dashboard)/            # Route group autenticado con Sidebar + Header
│           │       ├── layout.tsx
│           │       ├── dashboard/page.tsx
│           │       ├── queue/page.tsx
│           │       ├── patients/[id]/page.tsx & page.tsx
│           │       ├── appointments/[id]/page.tsx & page.tsx
│           │       ├── medical-records/[id]/page.tsx & page.tsx
│           │       ├── billing/page.tsx
│           │       ├── inventory/page.tsx
│           │       ├── reports/page.tsx
│           │       ├── users/page.tsx
│           │       └── settings/page.tsx
│           ├── components/layout/          # Solo `sidebar.tsx` y `header.tsx`
│           ├── hooks/useAuth.ts            # Estado auth cliente + sincronización cookie/localStorage
│           ├── lib/                        # `api/client.ts`, `format.ts`, `utils.ts`
│           └── styles/globals.css
├── packages/
│   ├── database/                           # `@poli-erp/database`: schema.prisma, migraciones, seed.ts, re-export Prisma
│   └── shared/                             # `@poli-erp/shared`: tipos API y enums compartidos
├── docker-compose.yml                      # Postgres 15-alpine para dev local
├── nixpacks.api.toml / nixpacks.web.toml   # Despliegue independiente en Dokploy + Nixpacks
├── turbo.json / pnpm-workspace.yaml / tsconfig.base.json
└── .env.example
```

**Patrón arquitectónico:**
- **Monorepo modular por aplicaciones y paquetes compartidos (`Turborepo` + `pnpm`):** `@poli-erp/database` y `@poli-erp/shared` actúan como capas compartidas compiladas (`dist/`), aunque `apps/web` resuelve `@poli-erp/shared` directamente a `packages/shared/src/index.ts` vía `paths` en `apps/web/tsconfig.json` y `transpilePackages` en Next.
- **Backend (Domain/Feature-based Modular Monolith en NestJS):** Cada dominio encapsula `*.module.ts`, `*.controller.ts`, `*.service.ts` y `dto/*.dto.ts`. La capa `shared/` provee módulos globales (`PrismaModule`, `AuditModule`) e infraestructura transversal. No existe capa intermedia de repositorios; los servicios inyectan `PrismaService` directamente.
- **Frontend (Route-based / Page-colocated en Next.js App Router):** Agrupación por Route Groups `(auth)` y `(dashboard)`. Todas las vistas del dashboard son Client Components (`'use client'`) que co-localizan sus interfaces TypeScript, componentes de UI (`Modal`, `TabButton`, etc.) y lógica de fetching dentro de cada `page.tsx`. No existe carpeta `components/ui/`.

---

## 4. Flujo de Datos y Manejo de Estado

1. **Autenticación y sesión:**
   - El login (`POST /api/auth/login`) retorna `{ accessToken, refreshToken, user }`.
   - En el cliente (`apps/web/src/hooks/useAuth.ts`), `accessToken`, `refreshToken` y `user` (JSON) se guardan en `localStorage`, y el `accessToken` se replica en una cookie no-HttpOnly (`poli_auth`, `Max-Age=86400`, `SameSite=Lax`).
   - En cada navegación al dashboard, `apps/web/src/middleware.ts` verifica únicamente la **existencia** de la cookie `poli_auth` (sin verificar firma ni expiración) y redirige a `/login?redirectTo=...` si falta.
2. **Flujo HTTP y renovación de token:**
   - Todas las páginas consumen el singleton `api` en `apps/web/src/lib/api/client.ts`. `rawRequest` adjunta `Authorization: Bearer <accessToken>` desde `localStorage`.
   - Ante un `401`, si existe `refreshToken`, ejecuta `POST /api/auth/refresh-token`, actualiza `accessToken` en `localStorage` y en la cookie `poli_auth`, y reintenta la petición una sola vez (`retry = false`). Si falla, limpia `localStorage`/cookie y fuerza `window.location.href = '/login'`.
3. **Estado global vs. local:**
   - **No existe librería de estado global ni caché cliente** (sin Redux, Zustand, React Context para auth, React Query ni SWR).
   - El estado de sesión se hidrata localmente en cada componente que invoca `useAuth()` mediante `useState` + `useEffect` leyendo `localStorage`.
   - Todo el estado de datos de negocio (listas, paginación, formularios, modales, filtros) vive en `useState` local de cada página.
4. **Sincronización y tiempo real:**
   - El backend emite `queue:updated` por Socket.IO (`/queue`) en `apps/api/src/modules/queue/queue.gateway.ts` cuando ocurren `checkIn`, `callNext` o `updateStatus`.
   - Sin embargo, el frontend **no utiliza Socket.IO**: `apps/web/src/app/(dashboard)/queue/page.tsx` (y la vista OPD de citas) sincroniza mediante **polling HTTP cada 5 segundos** (`setInterval`).
5. **Multi-tenancy y auditoría en servidor:**
   - `JwtStrategy.validate` (`apps/api/src/modules/auth/strategies/jwt.strategy.ts`) valida el usuario en BD, carga los códigos de permiso de su `Role` y adjunta `req.user` (`id`, `email`, `role`, `clinicId`, `permissions`).
   - Los controladores extraen `user.clinicId` vía `@CurrentUser()` para aislar consultas por sede.
   - Las mutaciones sensibles registran eventos en la tabla `audits` mediante `AuditService` (`apps/api/src/shared/audit/audit.service.ts`) en modo *fail-safe* (captura errores para no abortar la operación principal).

---

## 5. Integraciones y APIs Externas

### Endpoints Internos Consumidos y Expuestos
- **Prefijo global:** `/api` (Swagger en `/api/docs`, Health check en `GET /api/health`).
- **Módulos REST expuestos:** `/auth`, `/patients`, `/appointments`, `/queue`, `/medical-records`, `/billing`, `/cash-sessions`, `/prescriptions`, `/lab-orders`, `/service-catalog`, `/inventory`, `/insurance`, `/specialties`, `/rooms`, `/holidays`, `/cie10`, `/users`, `/documents`, `/reports`.
- **WebSocket:** Namespace `/queue` (evento cliente `queue:subscribe`, evento servidor `queue:updated`).
- **Cobertura del cliente Web (`api` en `apps/web/src/lib/api/client.ts`):** Consume la mayoría de módulos excepto `/holidays`, `/documents`, `/service-catalog`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/lab-orders/:id/results` y `/reports/invoices` (sin wrapper en `client.ts`).

### Servicios de Terceros
- **Activos actualmente:** Ninguno. Toda la persistencia corre sobre PostgreSQL local/gestionado.
- **Stubs / Integraciones futuras preparadas (sin SDK instalado):**
  - Almacenamiento S3-compatible para documentos (variables `S3_*` en `.env.example`; `DocumentsService` en `apps/api/src/modules/documents/documents.service.ts` solo persiste metadatos y `fileUrl` enviada por el cliente).
  - Notificaciones Twilio SMS / SendGrid Email (variables en `.env.example`; `AuthService.forgotPassword` en `apps/api/src/modules/auth/auth.service.ts` no envía correos).
  - Redis / BullMQ (variable `REDIS_URL` comentada en `.env.example`, sin dependencias instaladas).
  - Exportación Excel/PDF (`GET /api/reports/export/patients` retorna solo un mensaje placeholder en `apps/api/src/modules/reports/reports.controller.ts`).

### Variables de Entorno Requeridas (`.env.example`)
Fuente: `.env.example`, `apps/api/src/app.module.ts` y `nixpacks.api.toml`:

| Variable | Ámbito | Obligatoria | Descripción |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | API / DB | Sí | Cadena de conexión PostgreSQL (`postgresql://user:pass@host:5432/db?schema=public`). |
| `API_PORT` | API | No (3001) | Puerto HTTP del servidor NestJS (Nixpacks recomienda `3000` si el proxy apunta allí). |
| `API_URL` | API | No | URL base informativa de la API. |
| `CORS_ORIGIN` | API | Sí (prod) | Origen permitido para CORS con `credentials: true` (default `http://localhost:3000`). |
| `JWT_SECRET` | API | Sí | Secreto firma access token (fallback peligroso `'change-me-in-production'` en `JwtStrategy`). |
| `JWT_EXPIRES_IN` | API | No (`15m`) | TTL del access token. |
| `JWT_REFRESH_SECRET` / `JWT_REFRESH_EXPIRES_IN` | API | Ref. (`7d`) | Definidas en `.env.example` (nota: el refresh token actual es opaco con `randomBytes(64)`, TTL hardcoded a 7 días). |
| `RATE_LIMIT_TTL` / `RATE_LIMIT_MAX` | API | No (`60` / `100`) | Ventana en segundos y límite de peticiones para `ThrottlerModule`. |
| `NODE_ENV` | API / Web | Sí (prod) | Controla retorno de `debugToken` en `forgotPassword`. |
| `NEXT_PUBLIC_API_URL` | Web | Sí | URL base de la API inyectada en build-time para el cliente Next.js (default `http://localhost:3001`). |
| `NEXTAUTH_URL` / `NEXTAUTH_SECRET` | Web | No (legacy) | Requeridas solo por `next-auth` (actualmente sin uso). |
| `REDIS_URL`, `S3_*`, `TWILIO_*`, `SENDGRID_*` | Futuro | No | Stubs para caché, almacenamiento y mensajería. |

---

## 6. Componentes Críticos y Lógica Core

| Archivo | Responsabilidad exacta |
| :--- | :--- |
| `packages/database/prisma/schema.prisma` | Fuente única de verdad del modelo de datos (24 modelos, 17 enums, índices compuestos multi-sede y constraints únicos). |
| `packages/database/prisma/seed.ts` | Inicializa clínica `UNIOR-MAIN`, 19 permisos, matriz `RolePermission` por rol, 8 usuarios base, especialidades, consultorios, caja, catálogo de servicios, CIE-10 y datos demo. |
| `apps/api/src/main.ts` | Configura prefijo `/api`, `helmet()`, CORS, `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), `ClassSerializerInterceptor` y Swagger. |
| `apps/api/src/app.module.ts` | Registra los 19 módulos de dominio, `ThrottlerModule` y providers globales `APP_FILTER` (`GlobalExceptionFilter`), `APP_GUARD` (`ThrottlerGuard`) y `APP_INTERCEPTOR` (`LoggingInterceptor`). |
| `apps/api/src/modules/auth/auth.module.ts` | Registra `JwtStrategy` y configura `JwtAuthGuard` como `APP_GUARD` global para toda la API. |
| `apps/api/src/shared/guards/auth.guards.ts` | Define `JwtAuthGuard` (con soporte `@Public()`), `RolesGuard` y `PermissionsGuard`. |
| `apps/api/src/modules/auth/strategies/jwt.strategy.ts` | Extrae Bearer JWT, verifica existencia/estado activo del usuario en PostgreSQL y carga permisos desde `rolePermission`. |
| `apps/api/src/shared/filters/global-exception.filter.ts` | Normaliza excepciones HTTP y errores Prisma (`P2002` → `409`, `P2025` → `404`) al contrato `{ success: false, statusCode, message, timestamp, path }`. |
| `apps/api/src/shared/audit/audit.service.ts` | Persiste bitácora inmutable (`Audit`) de acciones clínicas/administrativas sin interrumpir transacciones en caso de fallo. |
| `apps/api/src/modules/appointments/appointments.service.ts` | Gestiona agenda, validación de solapamiento médico/consultorio, check-in OPD transaccional y creación de `QueueEntry`. |
| `apps/api/src/modules/queue/queue.service.ts` & `apps/api/src/modules/queue/queue.gateway.ts` | Sincroniza estado de turnos (`QueueEntry`) con `Appointment`, calcula tiempos de espera/ocupación y emite eventos Socket.IO. |
| `apps/api/src/modules/medical-records/medical-records.service.ts` | CRUD de HCE con upsert por `appointmentId`, snapshots automáticos en `MedicalRecordVersion`, diagnósticos CIE-10 y cierre de consulta. |
| `apps/api/src/modules/billing/billing.service.ts` & `apps/api/src/modules/cash-sessions/cash-sessions.service.ts` | Facturación secuencial, cálculo de saldos/pagos parciales, apertura/cierre de caja y arqueo de efectivo. |
| `apps/web/src/lib/api/client.ts` | Cliente `fetch` centralizado del frontend con inyección de JWT, auto-refresh ante `401` y limpieza de sesión. |
| `apps/web/src/middleware.ts` & `apps/web/src/hooks/useAuth.ts` | Control de acceso a rutas `(dashboard)` en Edge y sincronización entre `localStorage` y cookie `poli_auth`. |

---

## 7. Auditoría Técnica (Deuda Técnica y Puntos de Mejora)

### Vulnerabilidades de Seguridad y Malas Prácticas Críticas
1. **RBAC completamente deshabilitado en runtime (CRÍTICO):** `PermissionsGuard` y `RolesGuard` están implementados en `apps/api/src/shared/guards/auth.guards.ts`, y los controladores usan `@RequirePermissions(...)` y `@Roles(...)`, pero **ninguno de los dos guards está registrado** como `APP_GUARD` ni con `@UseGuards(...)` en ningún controlador (solo `JwtAuthGuard` está en `apps/api/src/modules/auth/auth.module.ts`). Cualquier usuario autenticado (p. ej. `PATIENT` o `RECEPTION`) puede ejecutar endpoints de facturación, usuarios, HCE o inventario.
2. **Fuga multi-tenant (IDOR) en Documentos y Recetas:**
   - `DocumentsService` (`apps/api/src/modules/documents/documents.service.ts`: `listByPatient`, `register`, `remove`) no recibe ni valida `user.clinicId`, permitiendo leer, adjuntar o borrar documentos de pacientes de otra clínica.
   - `PrescriptionsService.findByPatient` (`apps/api/src/modules/prescriptions/prescriptions.service.ts`) filtra solo por `patientId` sin verificar `clinicId`.
3. **Flujo `forgot-password` / `reset-password` roto e inseguro:** `AuthService.forgotPassword` (`apps/api/src/modules/auth/auth.service.ts`) genera un token que **no persiste en BD** (solo hace un upsert vacío de `profile`) y `resetPassword` es un stub que retorna un string sin validar token ni cambiar la contraseña.
4. **Secretos JWT con fallback inseguro y manejo de tokens en navegador:**
   - `JwtStrategy` (`apps/api/src/modules/auth/strategies/jwt.strategy.ts`) usa `'change-me-in-production'` como default si falta `JWT_SECRET`.
   - El frontend almacena `accessToken` y `refreshToken` en `localStorage` y escribe `poli_auth` vía `document.cookie` (vulnerable a XSS), mientras `apps/web/src/middleware.ts` no valida firma ni expiración del JWT.
5. **WebSocket `/queue` sin autenticación y con broadcast global:** `QueueGateway` (`apps/api/src/modules/queue/queue.gateway.ts`) usa `cors: { origin: '*' }`, no valida JWT al conectar y ejecuta `this.server.emit('queue:updated', ...)` enviando notificaciones a todas las clínicas en lugar de usar `this.server.to(\`queue:${clinicId}:${specialtyId}\`).emit(...)`.
6. **Healthcheck bloqueado por JWT:** `HealthController` (`apps/api/src/shared/health/health.controller.ts`) carece de `@Public()`, por lo que `GET /api/health` responde `401 Unauthorized` para healthchecks de Dokploy/load balancers.
7. **Auditoría fallida silenciosamente en Pacientes:** `PatientsService.update` y `PatientsService.deactivate` (`apps/api/src/modules/patients/patients.service.ts`) pasan `userId: ''` a `AuditService.log()`, violando la FK a `User` (silenciada por el `try/catch` de `AuditService`).

### Errores Potenciales, Antipatrones y Rendimiento
1. **Bug en ordenamiento de pacientes:** En `PatientsService.findAll` (`apps/api/src/modules/patients/patients.service.ts`), `...(query.sortBy && { orderBy: ... })` está anidado **dentro del objeto `where`** de Prisma; pasar `?sortBy=...` provoca `PrismaClientValidationError` (`400`).
2. **Bug en carga de resultados de laboratorio:** `LabOrdersService.recordResults` (`apps/api/src/modules/lab-orders/lab-orders.service.ts`) ejecuta `labOrderItem.update({ where: { id: item.examTypeId } })` usando `examTypeId` como si fuera el `id` del ítem de orden.
3. **Validación defectuosa de disponibilidad de citas:** `AppointmentsService.checkSlotAvailability` (`apps/api/src/modules/appointments/appointments.service.ts`) usa `findFirst` con `dateTime: { lt: end }` sin cota inferior; puede inspeccionar una sola cita histórica pasada que no solapa e ignorar una cita posterior que sí solapa en la misma fecha.
4. **Condiciones de carrera y turnado global en OPD/Facturación:**
   - `AppointmentsService.checkIn` calcula `turnNumber` fuera de la transacción y sin filtrar por fecha del día ni `clinicId` (los turnos crecen indefinidamente entre días/sedes y colisionan bajo concurrencia).
   - `BillingService.generateInvoiceNumber` (`apps/api/src/modules/billing/billing.service.ts`) lee el último `FAC-YYYY-NNNNNN` fuera de transacción; concurrencia simultánea puede disparar error `P2002`.
   - `InventoryService.createMovement` (`apps/api/src/modules/inventory/inventory.service.ts`) lee el stock antes del `$transaction` y actualiza `ProductBatch` fuera del `$transaction` (riesgo de stock inconsistente entre producto y lote).
5. **Cuellos de botella en base de datos:**
   - `JwtStrategy.validate` ejecuta 2 queries a PostgreSQL (`user` + `rolePermission`) en **cada request HTTP autenticada**.
   - `ReportsService.doctorProductivity` y `ReportsService.clinical` (`apps/api/src/modules/reports/reports.service.ts`) ejecutan consultas N+1 dentro de `Promise.all(map(...))`.
   - `InventoryService.lowStock` carga todos los productos activos en memoria para filtrarlos en JS (`p.stock <= p.minStock`).
6. **Desalineaciones Frontend ↔ Backend:**
   - **Cola OPD (`apps/web/src/app/(dashboard)/queue/page.tsx`):** Enlaza a `/appointments/${it.id}` usando el `QueueEntry.id` en lugar de `appointmentId`, y lee `r.currentPatient ?? r.patient` mientras `roomOccupancy()` devuelve `{ isOccupied, current: { patient, ... } }`.
   - **Paginación/Firma en HCE (`apps/web/src/app/(dashboard)/medical-records/page.tsx`):** Busca `meta` dentro de `res.data.meta` (en lugar de `res.meta` en el nivel raíz) y lee `r.signed ?? r.isSigned` en vez de `r.signedAt`.
   - **Signos vitales:** El formulario web envía `bloodPressureSystolic` / `bloodPressureDiastolic` dentro de `vitalSigns`, mientras `VitalSignsDto` (`apps/api/src/modules/medical-records/dto/medical-record.dto.ts`) documenta `bloodPressure?: string` y omite `@ValidateNested()` / `@Type()`, saltándose la validación de propiedades anidadas.
   - **UI muerta / duplicada:** Buscador global y botón "Perfil" en `apps/web/src/components/layout/header.tsx` sin handlers; gestión de usuarios duplicada entre `/users` y la pestaña Usuarios de `/settings`.
   - **Tipado débil y duplicación:** `apps/web/src/lib/api/client.ts` tipa casi todos los métodos como `ApiResponse<unknown>` / `unknown[]` sin aprovechar modelos compartidos; componentes `Modal` y `TabButton` copiados en múltiples páginas.
   - **Inconsistencia de moneda:** `apps/web/src/lib/format.ts` formatea moneda en `DOP` (`es-DO`), aunque `README.md` y `seed.ts` mencionan Policonsultorio UNIOR sin parametrizar divisa/locale por clínica.
   - **Artefactos residuales y falta de calidad automatizada:** `lint` en `api` y `test` en `web` son comandos `echo` vacíos (sin ESLint configurado); el archivo de log antiguo `polierp-api-20260714_165227.log.txt` está trackeado en la raíz de Git.

### Dependencias Desactualizadas o Críticas
- **`next` (`^14.2.21`) + `react` (`^18.3.1`):** Rama 14.2.x superada por parches de seguridad posteriores en 14.2.x y por Next 15/16 + React 19.
- **`next-auth` (`^4.24.11`):** Dependencia muerta en `apps/web/package.json` (no importada en ningún archivo); debe eliminarse o implementarse formalmente.
- **`@types/express` (`^5.0.0`) con `@nestjs/platform-express` (`^10.4.15`):** Desajuste de versión mayor de tipos (Express v5 types sobre runtime Express v4 de NestJS 10).
- **`@nestjs/*` (`^10.4.15`):** Versión anterior respecto a NestJS 11 (`@nestjs/swagger` `^8.1.0` también atado a v10).
- **`@prisma/client` / `prisma` (`^6.1.0`):** Funciona de forma estable; al actualizar en monorepo con pnpm se debe mantener `.npmrc` (`public-hoist-pattern[]=*prisma*`) y el orden secuencial de `nixpacks.api.toml` (`prisma generate` antes de `tsc`).

---

## 8. Reglas de Convención para Futuros Desarrollos

Toda modificación o nueva funcionalidad que implemente una IA en este repositorio debe respetar estrictamente las siguientes reglas:

1. **Nomenclatura y estructura de archivos:**
   - **Backend (`apps/api/src/modules/<dominio>/`):** `kebab-case` con sufijos de rol NestJS: `<dominio>.module.ts`, `<dominio>.controller.ts`, `<dominio>.service.ts`, `<dominio>.service.spec.ts`, y `dto/<entidad>.dto.ts`.
   - **Frontend (`apps/web/src/`):** Rutas en `kebab-case` bajo `app/(dashboard)/<modulo>/page.tsx` y detalle `[id]/page.tsx`. Hooks en `camelCase` (`useAuth.ts`), utilidades en `lib/` (`client.ts`, `format.ts`, `utils.ts`).
2. **TypeScript estricto y configuración de módulos:**
   - `strict: true` heredado de `tsconfig.base.json`. Evitar `any`; definir interfaces de respuesta en `@poli-erp/shared` en lugar de usar `unknown` en `api/client.ts`.
   - Backend compila en `CommonJS` (`emitDecoratorMetadata: true`, `experimentalDecorators: true`); usar alias `@/*` solo dentro de `src/` de cada app, e importar tipos/enums compartidos desde `@poli-erp/shared` y entidades/enums Prisma desde `@poli-erp/database`.
3. **Contrato estándar de respuestas REST:**
   - Éxito simple: `{ success: true, data, message? }`.
   - Éxito paginado: `{ success: true, data: T[], meta: { total, page, limit, totalPages } }` (usar `PaginationQueryDto` de `apps/api/src/shared/dto/pagination.dto.ts`).
   - Errores: Delegar al `GlobalExceptionFilter` lanzando excepciones estándar de Nest (`NotFoundException`, `ConflictException`, `BadRequestException`, `ForbiddenException`, `UnauthorizedException`).
4. **Seguridad, Multi-tenancy y Auditoría obligatorias:**
   - **Toda** consulta y mutación en BD debe filtrar por `clinicId` obtenido exclusivamente de `@CurrentUser() user: AuthUser` (nunca confiar en un `clinicId` enviado en el body/query salvo configuración explícita de `SUPER_ADMIN`).
   - Todo endpoint nuevo debe declarar `@ApiBearerAuth()`, `@RequirePermissions('<modulo>:<accion>')` (o `@Roles(...)`), o `@Public()` explícito si es abierto. Antes de asumir que RBAC bloquea rutas, verificar que `PermissionsGuard` y `RolesGuard` queden registrados globalmente.
   - Pasar siempre `user.id` real a `AuditService.log()` en mutaciones de entidades clínicas, financieras, inventario y usuarios.
   - Usar borrado lógico (`isActive: false`, `deletedAt: new Date()`) en entidades maestras/clínicas (`User`, `Patient`, `MedicalRecord`, `Billing`) en lugar de `delete` físico.
5. **Validación de DTOs y transacciones Prisma:**
   - Todos los DTOs deben usar decoradores `class-validator` y `@ApiProperty`/`@ApiPropertyOptional` (`forbidNonWhitelisted: true` rechaza cualquier campo no decorado; para objetos anidados usar `@ValidateNested()` + `@Type(() => Dto)`).
   - Operaciones que generen numeración secuencial o ajusten stock/pagos (`turnNumber`, `invoiceNumber`, `InventoryMovement` + `ProductBatch`, `Payment` + `Billing`) deben ejecutarse íntegramente dentro de `prisma.$transaction(...)`.
6. **Convenciones de UI (Next.js + Tailwind):**
   - Usar el helper `cn()` (`apps/web/src/lib/utils.ts`) para composición de clases y helpers de `apps/web/src/lib/format.ts` (`formatCurrency`, `formatDate`, `statusColor`, `statusLabel`) para mantener consistencia visual.
   - Canalizar toda llamada HTTP a través de `api` en `apps/web/src/lib/api/client.ts` (no usar `fetch` directo en componentes para no perder el manejo de Bearer token y refresh).
   - Extraer componentes repetidos (`Modal`, `TabButton`, tablas paginadas) hacia `apps/web/src/components/ui/` en futuros refactors o features nuevos.
7. **Flujo de build y Prisma:**
   - Cualquier cambio en `packages/database/prisma/schema.prisma` exige ejecutar `pnpm db:generate` y `pnpm --filter @poli-erp/database build` antes de compilar o probar `apps/api`.
   - Usar `dotenv -e ../../.env -- ...` (ya integrado en los scripts de `package.json`) al ejecutar comandos locales contra Nest, Next o Prisma.
