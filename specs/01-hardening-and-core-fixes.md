# SDD-01 — Estabilización, Seguridad RBAC, Bugs Críticos y Refactor Base

> **Skills requeridas:** `nestjs-best-practices`, `next-best-practices`, `vercel-react-best-practices`, `web-design-guidelines`, `turborepo`  
> **Dependencia:** [`00-roadmap-and-skills.md`](./00-roadmap-and-skills.md)  
> **Objetivo:** Resolver las vulnerabilidades críticas, fugas multi-sede, bugs funcionales, cuellos de botella y desalineaciones Frontend↔Backend antes de construir módulos nuevos.

---

## 1. Requisitos Funcionales y de Seguridad (Backend NestJS)

### 1.1 Activación real de RBAC y Protección Global
- **Problema actual:** `PermissionsGuard` y `RolesGuard` existen en `apps/api/src/shared/guards/auth.guards.ts` pero no están registrados en ningún módulo. `HealthController` carece de `@Public()`.
- **Especificación:**
  1. Registrar en `apps/api/src/app.module.ts` (o `AuthModule` en orden explícito) el pipeline global de guards:
     - `JwtAuthGuard` (primer lugar: autentica y puebla `request.user`).
     - `RolesGuard` (segundo lugar: valida `@Roles(...)`).
     - `PermissionsGuard` (tercer lugar: valida `@RequirePermissions(...)`).
     - Si el endpoint tiene `@Public()`, los tres guards deben permitir el paso inmediatamente.
  2. Agregar `@Public()` a `HealthController.check()` (`GET /api/health`) en `apps/api/src/shared/health/health.controller.ts`.
  3. Validar en `RolesGuard` que `SUPER_ADMIN` tenga acceso o verificar explícitamente que los decoradores `@Roles(...)` incluyan todos los roles autorizados.
  4. **Eliminación de fallback inseguro de secreto JWT:** En `JwtStrategy` (`apps/api/src/modules/auth/strategies/jwt.strategy.ts`), usar `config.getOrThrow<string>('JWT_SECRET')` para fallar al arranque si no está definido en el entorno.

### 1.2 Aislamiento Multi-Sede (`clinicId`) y Auditoría Real
- **DocumentsModule (`apps/api/src/modules/documents/`):**
  - `listByPatient(clinicId, patientId)`, `register(clinicId, userId, dto)` y `remove(clinicId, userId, id)` deben verificar previamente que el `Patient` pertenece a `user.clinicId` (`NotFoundException` si no coincide).
- **PrescriptionsModule (`apps/api/src/modules/prescriptions/`):**
  - `findByPatient(clinicId, patientId)` debe filtrar por `{ patientId, medicalRecord: { clinicId } }` (o validar pertenencia del paciente a `clinicId`).
- **PatientsService (`apps/api/src/modules/patients/patients.service.ts`):**
  - `update(clinicId, actorId, id, dto)` y `deactivate(clinicId, actorId, id)` deben recibir `user.id` desde `PatientsController` y pasarlo a `AuditService.log({ userId: actorId, ... })` (nunca `userId: ''`). También auditar `create`.

### 1.3 Flujo Real de Recuperación de Contraseña (`PasswordResetToken`)
- **Problema actual:** `AuthService.forgotPassword` no guarda el token y `resetPassword` es un stub.
- **Especificación Prisma (`packages/database/prisma/schema.prisma`):**
  ```prisma
  model PasswordResetToken {
    id        String    @id @default(uuid())
    userId    String
    tokenHash String    @unique
    expiresAt DateTime
    usedAt    DateTime?
    createdAt DateTime  @default(now())

    user User @relation(fields: [userId], references: [id], onDelete: Cascade)

    @@index([userId])
    @@map("password_reset_tokens")
  }
  ```
- **Lógica `AuthService`:**
  - `forgotPassword(email)`: Genera token aleatorio (`randomBytes(32).toString('hex')`), almacena su `sha256` en `PasswordResetToken` con expiración de 1 hora, invalida tokens previos no usados del usuario y envía notificación si hay proveedor configurado (sin exponer `debugToken` en `NODE_ENV=production`).
  - `resetPassword({ token, newPassword })`: Hashea `token` con `sha256`, busca registro válido (`usedAt: null`, `expiresAt > now`), actualiza `user.password` (`bcrypt` cost 12), marca `usedAt = now`, revoca todos los `RefreshToken` del usuario y registra evento en `AuditService` dentro de `prisma.$transaction`.

### 1.4 Seguridad y Aislamiento del WebSocket `/queue`
- **Archivo:** `apps/api/src/modules/queue/queue.gateway.ts`
- **Especificación:**
  1. Configurar `cors` usando `process.env.CORS_ORIGIN` (no `'*'`), o configurar `IoAdapter` personalizado inyectando `ConfigService`.
  2. Implementar `handleConnection(client)` verificando el Bearer JWT en `client.handshake.auth?.token` o header `Authorization` mediante `JwtService.verifyAsync`, desconectando clientes no autenticados y adjuntando `client.data.user = { id, clinicId, role }`.
  3. En `handleSubscribe`: ignorar `payload.clinicId` del cliente y construir la sala con `client.data.user.clinicId`: `queue:${clinicId}:${specialtyId ?? 'all'}`.
  4. En `emitQueueUpdate(clinicId, specialtyId)`: emitir exclusivamente a las salas `queue:${clinicId}:${specialtyId}` y `queue:${clinicId}:all` (`this.server.to(...).emit('queue:updated', ...)`), nunca `this.server.emit(...)` global.

### 1.5 Corrección de Bugs de Lógica y Concurrencia
1. **`PatientsService.findAll` (`apps/api/src/modules/patients/patients.service.ts`):**
   - Sacar `orderBy` del objeto `where` hacia el argumento `orderBy` de `prisma.patient.findMany`.
   - Whitelist estricta de campos ordenables (`['lastName', 'firstName', 'dni', 'createdAt']`) para evitar errores Prisma con `sortBy` arbitrario.
2. **`LabOrdersService.recordResults` (`apps/api/src/modules/lab-orders/lab-orders.service.ts`):**
   - Actualizar ítems buscando por `{ labOrderId: id, examTypeId: item.examTypeId }` (o aceptar `labOrderItemId` explícito en `RecordResultItemDto`) usando `updateMany` o `findFirst` + `update` dentro de `prisma.$transaction`.
3. **`AppointmentsService.checkSlotAvailability` (`apps/api/src/modules/appointments/appointments.service.ts`):**
   - Consultar **todas** las citas del día/rango `[dayStart, dayEnd]` (con `findMany`, no `findFirst` con `dateTime < end`) del médico y del consultorio con `status: { notIn: [CANCELLED, NO_SHOW] }`, verificando intersección exacta `start < existingEnd && end > existingStart`.
   - Validar adicionalmente que la fecha solicitada no sea feriado (`Holiday`) ni fuera del `DoctorSchedule` activo del médico (con opción `allowOverbook` restringida a `ADMIN`/`SUPER_ADMIN`).
4. **`AppointmentsService.checkIn`:**
   - Calcular `turnNumber` **por clínica y por fecha del día** (`checkedInAt >= startOfToday && < startOfTomorrow` y `appointment: { clinicId }`) dentro de `prisma.$transaction` usando bloqueo o reintento ante conflicto de unicidad.
   - Evaluar agregar `clinicId` y `queueDate` (`@db.Date`) a `QueueEntry` con índice/unique `@@unique([clinicId, specialtyId, queueDate, turnNumber])` para garantizar cero colisiones bajo concurrencia.
5. **`InventoryService.createMovement` (`apps/api/src/modules/inventory/inventory.service.ts`):**
   - Ejecutar lectura de producto/lote, validación de stock (`newStock >= 0` y `newBatchStock >= 0`), creación de `InventoryMovement`, actualización atómica de `Product.stock` y actualización de `ProductBatch.quantity` **íntegramente dentro de `prisma.$transaction(async (tx) => ...)`**.
   - Manejar también el movimiento tipo `RETURN` y `ADJUSTMENT` de forma coherente sobre `ProductBatch.quantity`.
6. **`VitalSignsDto` (`apps/api/src/modules/medical-records/dto/medical-record.dto.ts`):**
   - Soportar explícitamente los campos usados por el frontend (`bloodPressureSystolic?: number`, `bloodPressureDiastolic?: number`, `bloodPressure?: string`, `heartRate?: number`, `temperature?: number`, `respiratoryRate?: number`, `oxygenSaturation?: number`, `weight?: number`, `height?: number`, `bmi?: number`) y decorar con `@ValidateNested()` + `@Type(() => VitalSignsDto)` junto con validadores numéricos (`@IsNumber()`, `@Min()`, `@Max()`).

### 1.6 Optimización de Rendimiento en Base de Datos
1. **Cache de permisos en `JwtStrategy`:**
   - Reemplazar las 2 consultas por request en `JwtStrategy.validate` por:
     - Cache en memoria con TTL corto (p. ej. 60s vía `Map` con expiración o `@nestjs/cache-manager`) para `RolePermission` por `role`, invalidable al mutar permisos.
     - Consulta `select` mínima de `User` (`id`, `email`, `role`, `clinicId`, `firstName`, `lastName`, `isActive`, `deletedAt`).
2. **Eliminación de N+1 en `ReportsService`:**
   - En `doctorProductivity`: obtener todos los doctores implicados con `findMany({ where: { id: { in: doctorIds } } })` y conteos agrupados por `doctorId + status` en una sola consulta `groupBy({ by: ['doctorId', 'status'] })`.
   - En `clinical`: resolver los códigos CIE-10 con `cie10Code.findMany({ where: { id: { in: ids } } })` en lugar de `N` llamadas `findUnique`.
3. **Filtro SQL en `InventoryService.lowStock`:**
   - Reemplazar carga total en memoria por consulta raw parametrizada (`$queryRaw`) o filtro SQL `WHERE stock <= "minStock" AND "clinicId" = ... AND "isActive" = true`.

---

## 2. Requisitos Funcionales y Refactor (Frontend Next.js)

### 2.1 Autenticación, Estado Global y Contrato API
1. **Eliminar `next-auth`** de `apps/web/package.json` y limpiar la referencia `NEXTAUTH_*` como requerida (mantener solo si se planea BFF; preferir **Route Handlers BFF en Next.js** o Contexto Auth unificado).
2. **AuthProvider (`apps/web/src/components/providers/auth-provider.tsx`):**
   - Convertir `useAuth()` en consumidor de un `AuthContext` único en `RootLayout`, evitando estados desincronizados entre `Sidebar`, `Header` y páginas.
   - Si se adopta cookie `HttpOnly` vía BFF (`/api/session/login`, `/api/session/refresh`, `/api/session/logout` en Next.js), eliminar almacenamiento de `refreshToken` en `localStorage` y validar el JWT en `middleware.ts` (expiración `exp` y firma con `jose`). *Mínimo obligatorio en SDD-01:* validar decodificación/expiración en `middleware.ts` y unificar `AuthContext`.
3. **Cliente API tipado + `@tanstack/react-query`:**
   - Configurar `QueryClientProvider` en `apps/web/src/app/layout.tsx` (o provider cliente).
   - Tipar los métodos de `apps/web/src/lib/api/client.ts` usando interfaces reales en `@poli-erp/shared` (paginados como `PaginatedResponse<T>` y simples como `ApiResponse<T>`), eliminando `unknown` / `any`.

### 2.2 Corrección de Bugs y UI Compartida en Frontend
1. **Cola OPD (`apps/web/src/app/(dashboard)/queue/page.tsx`):**
   - Corregir enlace de paciente a `/appointments/${it.appointmentId}` (guardando `appointmentId` en `extractList`).
   - Corregir lectura de ocupación de consultorios: mapear `r.current?.patient` y `r.current?.doctor` / `r.isOccupied` según la respuesta real de `GET /api/queue/occupancy`.
   - Conectar `socket.io-client` al namespace `${NEXT_PUBLIC_API_URL}/queue` enviando `auth: { token }`, suscribiéndose a `queue:updated` para invalidar la query y reduciendo el polling de respaldo a `30s` (o solo cuando el socket esté desconectado).
2. **Historias Clínicas (`apps/web/src/app/(dashboard)/medical-records/page.tsx`):**
   - Corregir lectura de paginación: leer `res.meta` del nivel raíz (`PaginatedResponse`), no `res.data.meta`.
   - Corregir columna "Firmado": evaluar `Boolean(r.signedAt || r.signed || r.isSigned)`.
3. **Header (`apps/web/src/components/layout/header.tsx`):**
   - Conectar el botón "Perfil" a `/settings` (tab perfil).
   - Conectar el buscador global a un buscador rápido funcional (pacientes por DNI/nombre + navegación directa a `/patients/[id]`) o ocultarlo hasta implementar búsqueda transversal.
4. **Desduplicación `/users` vs `/settings`:**
   - Mantener `/users` como ruta dedicada para administración de personal, especialidades y horarios médicos, y dejar `/settings` enfocada en Perfil, Seguridad (cambio de contraseña) y Configuración de Clínica (SDD-02). Eliminar la tabla duplicada en `/settings` o redirigir la pestaña a `/users`.
5. **Librería UI interna (`apps/web/src/components/ui/`):**
   - Extraer componentes reutilizables: `Modal.tsx`, `DataTable.tsx`, `Tabs.tsx`, `Badge.tsx`, `Button.tsx`, `Input.tsx`, `Select.tsx`, `EmptyState.tsx`, `Alert.tsx`, `ToastProvider.tsx`.
6. **Localización Bolivia (`apps/web/src/lib/format.ts`):**
   - Cambiar formato por defecto de `DOP` (`es-DO`) a `BOB` (`es-BO`, símbolo `Bs.`) parametrizable desde configuración de clínica.

---

## 3. Calidad, Limpieza y Tooling del Monorepo

1. Eliminar el archivo residual `polierp-api-20260714_165227.log.txt` del control de versiones.
2. Configurar **ESLint** real en `apps/api` (`@typescript-eslint/*`) y `apps/web` (`eslint-config-next`), eliminando `"lint": "echo ..."` de ambos `package.json`.
3. Alinear `@types/express` a `^4.17.21` en `apps/api/package.json`.
4. Agregar tests unitarios y E2E en `apps/api` cubriendo:
   - `PermissionsGuard` (usuario sin permiso recibe `403`, usuario con permiso `200`).
   - `DocumentsService` / `PrescriptionsService` (acceso cruzado de otra `clinicId` devuelve `404`).
   - `AppointmentsService.checkSlotAvailability` y `checkIn` concurrente.
   - `InventoryService.createMovement` con rollback ante stock negativo de lote.
   - `AuthService` (`forgotPassword` + `resetPassword`).

---

## 4. Criterios de Aceptación (SDD-01)

- [ ] `GET /api/health` responde `200 OK` sin token JWT.
- [ ] Un usuario con rol `RECEPTION` recibe `403 Forbidden` al intentar acceder a `GET /api/users` o `POST /api/inventory/products`.
- [ ] Un usuario de Clínica A recibe `404` al consultar documentos o recetas de un paciente de Clínica B.
- [ ] `GET /api/patients?sortBy=firstName&sortOrder=desc` ordena correctamente sin error `400`.
- [ ] `POST /api/lab-orders/:id/results` registra resultados y cambia estado de la orden a `IN_PROGRESS` / `COMPLETED`.
- [ ] La pantalla `/queue` actualiza en tiempo real al emitir `queue:updated` por WebSocket, muestra pacientes asignados en consultorios ocupados y enlaza al `appointmentId` correcto.
- [ ] La pantalla `/medical-records` pagina correctamente usando `res.meta` y muestra el estado real de firma (`signedAt`).
- [ ] `pnpm lint`, `pnpm build` y `pnpm test` pasan sin errores.
