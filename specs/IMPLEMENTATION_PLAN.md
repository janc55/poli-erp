# Plan de Implementación — Poli-ERP (SDD)

> **Versión:** 1.0 · **Fecha:** 2026-12-03
> **Base:** [`SYSTEM_CONTEXT_BRIEF.md`](../SYSTEM_CONTEXT_BRIEF.md), [`SPECS.md`](../SPECS.md) y specs [`00`](./00-roadmap-and-skills.md)–[`04`](./04-devops-dokploy-vps.md)
> **Metodología:** Spec-Driven Development (SDD) — cada tarea implementa una parte explícita de una spec y termina con verificación.
> **Jurisdicción:** Bolivia · Moneda `BOB` (`Bs.`) · Facturación fiscal SIN latente.

---

## 1. Cómo usar este plan

### 1.1 Convención de tareas

| Campo | Significado |
| :--- | :--- |
| **ID** | `F<fase>-<número>` — identificador estable para commits, PRs e Issues. |
| **Dep.** | Tareas que deben estar terminadas antes. |
| **Est.** | Estimación preliminar en días-desarrollador. Se recalibra al cerrar Fase 0. |
| **Criterio** | Verificación objetiva; si no se cumple, la tarea no está terminada. |

### 1.2 Definition of Done (por tarea)

Toda tarea de backend debe cumplir:

- [ ] DTOs con `class-validator` + `@ApiProperty`/`@ApiPropertyOptional`; objetos anidados con `@ValidateNested()` + `@Type()`.
- [ ] `@ApiBearerAuth()`, `@RequirePermissions(...)` o `@Roles(...)`; `@Public()` solo si es explícitamente abierto.
- [ ] `clinicId` tomado de `@CurrentUser()`, nunca del body/query (salvo `SUPER_ADMIN` explícito).
- [ ] `AuditService.log({ userId: user.id, ... })` en mutaciones clínicas/financieras/de inventario/usuarios.
- [ ] Numeraciones, stock, pagos y asientos dentro de `prisma.$transaction(...)`.
- [ ] Importes con `Prisma.Decimal` o centavos enteros; nunca `Number` flotante en saldos.
- [ ] Tests unitarios del caso feliz + al menos un caso de error/aislamiento.

Toda tarea de frontend debe cumplir:

- [ ] Llamadas HTTP solo por `apps/web/src/lib/api/client.ts`.
- [ ] Tipos desde `@poli-erp/shared`; sin `any` ni `unknown` en componentes nuevos.
- [ ] Estados `loading` / `empty` / `error` visibles.
- [ ] Accesibilidad básica: labels, foco, teclado, contraste, `aria-*` cuando aplique.
- [ ] Responsive y consistente con `cn()` + `apps/web/src/lib/format.ts`.

### 1.3 Regla de fases

No se abre una fase nueva si la anterior no cumple su **salida verificable**. Las fases 1 y 2 pueden ejecutarse en paralelo con dos desarrolladores (backend/frontend); 3–7 son secuenciales; 8–11 son secuenciales respecto a 5; 12 puede iniciar tras F0 y cerrarse tras F2; 13–14 cierran el proyecto.

---

## 2. Estado actual verificado

### 2.1 Hallazgos que condicionan el plan

| Severidad | Hallazgo | Evidencia | Impacto en el plan |
| :--- | :--- | :--- | :--- |
| **CRÍTICO** | `PermissionsGuard` y `RolesGuard` no están registrados; solo `JwtAuthGuard`. | `apps/api/src/modules/auth/auth.module.ts`, `app.module.ts` | F1-01 debe activarlos y ampliar permisos antes de cualquier módulo nuevo. |
| **CRÍTICO** | `GET /api/health` requiere JWT. | `shared/health/health.controller.ts` sin `@Public()`. | F1-01 / F12. |
| **CRÍTICO** | Permisos usados por controladores que **no existen** en el seed: `specialties:*`, `rooms:*`, `cie10:*`. | `seed.ts` (19 permisos) vs controladores. | Activar RBAC sin corregir el seed produce `403` incluso a `ADMIN`. F1-01. |
| **CRÍTICO** | IDOR multi-sede en documentos y recetas. | `documents.service.ts`, `prescriptions.service.ts` no reciben `clinicId`. | F1-04. |
| **CRÍTICO** | `forgot-password` no persiste token y `reset-password` es un stub. | `auth.service.ts`. | F1-03. |
| **ALTO** | WebSocket `/queue` sin auth, CORS `*` y broadcast global. | `queue.gateway.ts`. | F1-11. |
| **ALTO** | Fallback de `JWT_SECRET` inseguro. | `jwt.strategy.ts`. | F1-02. |
| **ALTO** | Solapamiento de citas con `findFirst` sin cota inferior; check-in calcula turno fuera de transacción y sin fecha/sede. | `appointments.service.ts`. | F1-07 / F1-08. |
| **ALTO** | Stock de `ProductBatch` se actualiza fuera de la transacción. | `inventory.service.ts`. | F1-09. |
| **ALTO** | Numeración `FAC-YYYY-NNNNNN` se calcula fuera de transacción. | `billing.service.ts`. | F1-10 (y base de F3-02). |
| **MEDIO** | `orderBy` anidado dentro de `where` en pacientes. | `patients.service.ts`. | F1-05. |
| **MEDIO** | Resultados de laboratorio actualizan por `examTypeId` como si fuera `id`. | `lab-orders.service.ts`. | F1-06. |
| **MEDIO** | Auditoría de pacientes con `userId: ''`. | `patients.service.ts`. | F1-05. |
| **MEDIO** | 2 consultas a BD por request en `JwtStrategy`; N+1 en reportes; `lowStock` filtra en memoria. | `jwt.strategy.ts`, `reports.service.ts`, `inventory.service.ts`. | F1-12. |
| **MEDIO** | `VitalSignsDto` sin validación anidada ni campos usados por el frontend. | `medical-record.dto.ts`. | F1-13. |
| **MEDIO** | Frontend: enlace de cola usa `QueueEntry.id`; ocupación lee `currentPatient`; HCE lee `res.data.meta` y `signed`; moneda `DOP`; auth en `localStorage`. | `queue/page.tsx`, `medical-records/page.tsx`, `format.ts`, `useAuth.ts`. | F2-04/05/07/01. |
| **MEDIO** | Specs SDD-02/03 no incluyen relaciones inversas en `Clinic`, `User`, `Patient`, `CashSession`, `Supplier`, etc.; `PaymentMethod` no tiene `QR`; `QueueEntry` no tiene `clinicId`/`queueDate`. | `schema.prisma` vs specs. | F3-01 y F8-01 deben hacer integración de relaciones, no copia literal. |
| **BAJO** | `next-auth` muerto; `@types/express@^5` vs Express 4; log residual trackeado; `lint` dummy; solo migración `init`. | `package.json`, raíz, `apps/web`. | F0-02/03/04. |
| **ENTORNO** | En esta shell `node` no está en PATH; `fnm` tiene Node 22/24; `.nvmrc` pide 20; `pnpm build` falla con turbo `0xC0000135`. | verificación local. | F0-01 debe fijar toolchain antes de medir baseline. |

### 2.2 Skills instaladas

| Skill | Estado | Acción |
| :--- | :--- | :--- |
| `nestjs-best-practices` | ✅ `.agents/skills/` | Usar en F1, F3–F11, F12. |
| `turborepo` | ✅ `.agents/skills/` | Usar en F0, F12. |
| `vercel-react-best-practices` | ✅ `.agents/skills/` | Usar en F2, F7, F11. |
| `web-design-guidelines` | ✅ `.agents/skills/` | Usar en F2-03, F7, F11. |
| `next-best-practices` | ❌ **falta** | Instalar en F0-02. |

---

## 3. Dependencias entre fases

```text
F0 (Setup)
 ├─► F1 (Hardening backend) ─┬─► F2 (Frontend base)
 │                            └─► F3 (Schema SDD-02 + secuencias) ─► F4 ─► F5 ─┬─► F6 ─► F7
 │                                                                              └─► F8 ─► F9 ─► F10 ─► F11
 ├─► F12 (DevOps; cerrar después de F2)
 └─► F13 (QA; después de F11) ─► F14 (Dokploy)
```

- **F1 y F2** pueden ir en paralelo.
- **F3** depende de F1-01 (RBAC) y F1-02 (config).
- **F8** puede iniciarse en paralelo a F6/F7 una vez cerrada F5.
- **F10** depende de F5 (recibos/caja) y F9 (motor contable).
- **F13/F14** no se inician con deuda crítica abierta.

---

## 4. Fase 0 — Preparación y baseline

**Objetivo:** entorno reproducible, dependencias alineadas, contratos compartidos y línea base medible.
**Salida verificable:** `pnpm install`, `pnpm db:generate`, `pnpm build`, `pnpm lint`, `pnpm test` ejecutan (o sus fallos quedan documentados con causa y tarea asociada). 5 skills instaladas. Sin archivos residuales.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F0-01** | Fijar toolchain: **Node 22 LTS** (Node 20 está EOL; Node 24 se reevalúa al subir Nest/Next/Prisma), pnpm 9.15.4, activar `fnm`/`nvm` en shell, verificar `node -v`, `pnpm -v`, `prisma -v`. Crear rama `feat/sdd-implementation` y tag de baseline. | `.nvmrc`, `package.json`, shell profile | - | 0.5d | `node -v` y `pnpm -v` correctos; `pnpm build` ya no falla por binario ausente. |
| **F0-02** | Instalar `next-best-practices`; verificar las 5 skills; eliminar `polierp-api-20260714_165227.log.txt` del índice; añadir `*.log.*` y `*.log.txt` a `.gitignore`. | `.agents/skills/`, `.gitignore`, git index | F0-01 | 0.5d | `npx skills list -a opencode` muestra 5; `git status` sin log residual. |
| **F0-03** | Dependencias: quitar `next-auth`; alinear `@types/express` a `^4.17.21`; añadir web (`@tanstack/react-query`, `zod`, `react-hook-form`, `@hookform/resolvers`, `socket.io-client`, `jose`) y API (`pdfkit`, `@types/pdfkit`, `qrcode`, `@types/qrcode`, `exceljs`, `multer`/`@types/multer`). | `apps/web/package.json`, `apps/api/package.json`, `pnpm-lock.yaml` | F0-01 | 1d | `pnpm install` limpio; build de API y web compila. |
| **F0-04** | Tooling de calidad: ESLint real en `apps/api` (`@typescript-eslint/*`, `eslint-config-prettier`) y `apps/web` (`eslint-config-next`); reemplazar `lint: echo`; añadir test runner de web (Vitest + RTL) o justificar alternativa; script raíz `quality`. | `.eslintrc.*` / `eslint.config.*`, `package.json` de apps y raíz, `turbo.json` | F0-03 | 1d | `pnpm lint` ejecuta reglas reales (no `echo`); `pnpm test` corre API y web. |
| **F0-05** | Contratos y entorno: `packages/shared/src/models.ts` (entidades API, `PaginatedResponse<T>`, DTOs base); enums nuevos (`QR`, estados de orden/recibo/voucher, contables); `.env.example` con `ENABLE_FISCAL_INVOICING`, `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING`, `STORAGE_DRIVER`, `STORAGE_LOCAL_PATH`, `ENABLE_SWAGGER`, `UPLOAD_MAX_MB`, configuración Bolivia. | `packages/shared/src/*`, `.env.example`, `nixpacks.*.toml` (comentarios) | F0-01 | 1d | `pnpm --filter @poli-erp/shared build` OK; `.env.example` sin `NEXTAUTH_*` como requeridas. |

**Total Fase 0:** ~4 días-dev.

---

## 5. Fase 1 — SDD-01: Hardening backend

**Objetivo:** cerrar vulnerabilidades, fugas multi-sede, bugs de concurrencia y cuellos de botella antes de agregar módulos.
**Skills:** `nestjs-best-practices`.
**Salida verificable:** criterios de aceptación de `01-hardening-and-core-fixes.md` §4 en verde; tests de RBAC/tenant/concurrencia.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F1-01** | **RBAC real:** registrar en orden `JwtAuthGuard → RolesGuard → PermissionsGuard`; los tres guards respetan `@Public()`; `@Public()` en health; bypass explícito de `SUPER_ADMIN`; ampliar catálogo de permisos (`specialties`, `rooms`, `cie10`, `documents`, `queue`, `cash-sessions`, `service-orders`, `receipts`, `clinic`, `accounting:*`, `audit:*`) y matriz de roles en seed; tests 403/200. | `app.module.ts`, `auth.module.ts`, `shared/guards/auth.guards.ts`, `shared/decorators/auth.decorators.ts`, `prisma/seed.ts`, `health.controller.ts` | F0-04 | 2d | `RECEPTION` recibe `403` en `/api/users` e `/api/inventory/products`; health `200` sin token; todo endpoint de dominio declara `@RequirePermissions`, `@Roles` o `@Public`. |
| **F1-02** | **Auth hardening:** `JWT_SECRET` con `config.getOrThrow`; validación de env al arranque; `CORS_ORIGIN` multi-origen; `enableShutdownHooks()`; escuchar `0.0.0.0`; `ENABLE_SWAGGER` condicional; refresh token sin filtrar secretos. | `jwt.strategy.ts`, `main.ts`, `app.module.ts`, `.env.example` | F1-01 | 1d | API no arranca sin `JWT_SECRET`; CORS acepta lista separada por coma; Swagger se apaga con flag. |
| **F1-03** | **Password reset real:** modelo `PasswordResetToken`; migración; `forgotPassword` genera token, guarda `sha256`, invalida previos, expira 1 h; `resetPassword` valida, actualiza bcrypt cost 12, marca `usedAt`, revoca refresh tokens y audita en una transacción. | `schema.prisma`, `auth.service.ts`, `auth.controller.ts`, `dto/login.dto.ts`, migración | F1-02 | 1.5d | Token de un solo uso; token expirado/usado → `400`; contraseña anterior deja de funcionar; refresh tokens revocados. |
| **F1-04** | **Aislamiento multi-sede:** `DocumentsService` y `PrescriptionsService` reciben `clinicId`; validan pertenencia del paciente/HCE; `404` si es de otra sede; controladores pasan `user.clinicId`. | `documents.service.ts`, `documents.controller.ts`, `prescriptions.service.ts`, `prescriptions.controller.ts` | F1-01 | 1d | Usuario de Clínica A recibe `404` en documentos/recetas de Clínica B. |
| **F1-05** | **Pacientes:** mover `orderBy` fuera de `where`; whitelist `lastName/firstName/dni/createdAt`; `update`/`deactivate`/`create` reciben `actorId` y auditan con `user.id`; tests de orden y auditoría. | `patients.service.ts`, `patients.controller.ts` | F1-01 | 1d | `?sortBy=firstName&sortOrder=desc` responde `200` y ordena; auditoría con FK válida. |
| **F1-06** | **Laboratorio:** `RecordResultItemDto` acepta `labOrderItemId` o `examTypeId`; actualizar por `{ labOrderId, examTypeId }` o `id`; todo en transacción; estado `IN_PROGRESS/COMPLETED` correcto. | `lab-orders.service.ts`, `lab-orders/dto/lab-order.dto.ts` | F1-01 | 1d | `POST /api/lab-orders/:id/results` registra resultados y cambia estado; no toca ítems de otra orden. |
| **F1-07** | **Disponibilidad de citas:** `findMany` del día/rango, `status notIn [CANCELLED, NO_SHOW]`, intersección exacta `start < existingEnd && end > existingStart`; validar feriado y `DoctorSchedule` activo; `allowOverbook` solo `ADMIN`/`SUPER_ADMIN`; tests. | `appointments.service.ts`, `appointments.controller.ts`, `dto/appointment.dto.ts` | F1-01 | 1.5d | Cita que solapa con una posterior se rechaza; cita en feriado/fuera de horario se rechaza; overbook autorizado funciona. |
| **F1-08** | **Check-in y turnos:** añadir `clinicId` y `queueDate` a `QueueEntry`; `@@unique([clinicId, specialtyId, queueDate, turnNumber])`; calcular turno por sede+fecha dentro de transacción con reintento ante `P2002`; backfill de datos existentes. | `schema.prisma`, `appointments.service.ts`, `queue.service.ts`, migración | F1-07 | 2d | 20 check-ins concurrentes generan 20 turnos únicos y consecutivos; reinicio de día vuelve a 1. |
| **F1-09** | **Inventario transaccional:** leer producto/lote, validar stock, crear movimiento, actualizar `Product.stock` y `ProductBatch.quantity` dentro de un único `$transaction`; semántica correcta para `IN/OUT/ADJUSTMENT/TRANSFER/RETURN`; rollback ante stock negativo. | `inventory.service.ts`, `inventory/dto/inventory.dto.ts` | F1-01 | 1.5d | Movimiento con lote insuficiente no deja cambios parciales; stock de producto y lote consistentes. |
| **F1-10** | **Facturación legacy:** numeración atómica (transacción + reintento o servicio de secuencias); introducir `ENABLE_FISCAL_INVOICING` y `ENABLE_LEGACY_BILLING_WRITES` (ambos `false` por defecto, pero **sin bloquear todavía** las mutaciones para no romper la UI actual); marcar endpoints como `internal/deprecated` en Swagger. El bloqueo efectivo de `POST /api/billing` se activa en F7-01, cuando la UI ya opera con órdenes/recibos. | `billing.service.ts`, `billing.controller.ts`, `.env.example` | F1-01 | 1.5d | 20 facturas concurrentes sin colisión; flags existen y están documentados; la UI de SDD-01 sigue funcionando hasta F7. |
| **F1-11** | **WebSocket seguro:** CORS desde `CORS_ORIGIN`; validar JWT en `handleConnection` (`auth.token` o Bearer) y adjuntar `client.data.user`; salas por `clinicId` del token; emitir solo a `queue:${clinicId}:${specialtyId}` y `:all`; nunca `server.emit` global. | `queue.gateway.ts`, `queue.module.ts`, `main.ts` (IoAdapter si aplica) | F1-02 | 1.5d | Cliente sin token se desconecta; Clínica A no recibe eventos de Clínica B; `/queue` actualiza en vivo. |
| **F1-12** | **Rendimiento:** cache de permisos por rol (TTL 60 s, invalidación al mutar); `User` con `select` mínimo; reportes sin N+1 (`groupBy`/`findMany in`); `lowStock` con filtro SQL/`$queryRaw`; índices revisados. | `jwt.strategy.ts`, `reports.service.ts`, `inventory.service.ts`, `schema.prisma` | F1-01 | 2d | 1 request autenticada ≤ 1 consulta a `User` + cache; reportes con consultas constantes; `lowStock` no carga todo en memoria. |
| **F1-13** | **Vitales + tests SDD-01:** `VitalSignsDto` con `bloodPressureSystolic/Diastolic`, `bloodPressure`, `heartRate`, `temperature`, `respiratoryRate`, `oxygenSaturation`, `weight`, `height`, `bmi`; `@ValidateNested()` + `@Type()` en create/update; tests unitarios/E2E de RBAC, tenant, sort, lab, citas, inventario, reset. | `medical-records/dto/medical-record.dto.ts`, `apps/api/test/*`, `*.spec.ts` | F1-03…F1-12 | 2d | Signos vitales inválidos → `400`; suite de aceptación SDD-01 en verde. |

**Total Fase 1:** ~19.5 días-dev (puede paralelizarse parcialmente).

---

## 6. Fase 2 — SDD-01: Frontend base y correcciones

**Objetivo:** unificar autenticación/estado, tipar el cliente, crear la librería UI y corregir las desalineaciones Frontend↔Backend.
**Skills:** `next-best-practices`, `vercel-react-best-practices`, `web-design-guidelines`.
**Salida verificable:** `/queue` en tiempo real, `/medical-records` pagina y firma correctamente, `Bs.` en toda la UI, `pnpm lint` de web real.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F2-01** | **AuthProvider único:** `AuthContext` en el layout raíz; `useAuth()` consume el contexto (sin estado duplicado); logout llama a `/auth/logout`; mantener compatibilidad con login actual. | `components/providers/auth-provider.tsx`, `hooks/useAuth.ts`, `app/layout.tsx`, `(dashboard)/layout.tsx` | F1-01 | 1.5d | Sidebar/Header/páginas ven el mismo usuario; logout limpia tokens y redirige. |
| **F2-02** | **Middleware con expiración:** decodificar/validar `exp` del JWT con `jose` (mínimo SDD-01); rutas nuevas (`/receipts`, `/service-orders`, `/accounting`); decisión documentada sobre BFF HttpOnly (recomendado para producción, posterior a F2). | `middleware.ts`, `lib/auth/token.ts`, `package.json` | F2-01 | 1d | Token expirado redirige a `/login`; no se puede entrar con cookie basura. |
| **F2-03** | **React Query + cliente tipado:** `QueryClientProvider`; `api/client.ts` con modelos de `@poli-erp/shared`; `PaginatedResponse<T>`; normalización de errores; `AbortSignal`; eliminar `unknown` en métodos existentes. | `components/providers/query-provider.tsx`, `lib/api/client.ts`, `packages/shared/src/models.ts` | F0-05 | 2d | `tsc` sin `any` nuevos; listas usan `meta` tipado; refresh 401 sigue funcionando. |
| **F2-04** | **Librería UI:** `Button`, `Input`, `Select`, `Modal`, `Tabs`, `Badge`, `DataTable`, `EmptyState`, `Alert`, `ToastProvider`; usar `cn()` y tokens Tailwind existentes. | `components/ui/*` | F2-03 | 2d | Componentes accesibles y reutilizados al menos en una página piloto. |
| **F2-05** | **Cola OPD:** guardar `appointmentId` en `extractList`; enlace a `/appointments/${appointmentId}`; mapear `r.current?.patient`, `r.current?.doctor`, `r.isOccupied`; conectar `socket.io-client` a `${NEXT_PUBLIC_API_URL}/queue` con `auth.token`; invalidar query; polling de respaldo 30 s solo si socket desconectado. | `app/(dashboard)/queue/page.tsx`, `lib/socket.ts` | F1-11, F2-03 | 2d | Enlace correcto; ocupación muestra paciente/médico; evento `queue:updated` refresca sin esperar 5 s. |
| **F2-06** | **HCE y detalle:** leer `res.meta` raíz; firma con `Boolean(r.signedAt)`; unificar contrato de `vitalSigns` con F1-13; revisar detalle `[id]` para no leer campos inexistentes. | `app/(dashboard)/medical-records/page.tsx`, `[id]/page.tsx` | F2-03 | 1d | Paginación correcta; columna Firmado refleja `signedAt`; guardar vitales no falla. |
| **F2-07** | **Navegación y duplicidad:** Header con búsqueda rápida de pacientes (DNI/nombre) y “Perfil” → `/settings`; quitar gestión de usuarios duplicada de `/settings` o redirigir a `/users`; Sidebar con visibilidad por rol y nuevas secciones. | `components/layout/header.tsx`, `sidebar.tsx`, `app/(dashboard)/settings/page.tsx`, `users/page.tsx` | F2-04 | 1.5d | Buscador navega a paciente; no hay dos CRUD de usuarios; ítems de menú respetan rol. |
| **F2-08** | **Localización Bolivia:** `formatCurrency` default `BOB`/`es-BO`/`Bs.`; `formatDate` `es-BO`; helper de configuración de clínica con fallback; no hardcodear `DOP` en páginas. | `lib/format.ts`, `lib/clinic-config.ts`, páginas con importes | F2-03 | 1d | Toda la UI muestra `Bs.`; fechas en locale Bolivia. |
| **F2-09** | **Tests frontend + lint:** Vitest/RTL para `formatCurrency`, `extractList`, `AuthProvider`, middleware; `pnpm lint` sin warnings bloqueantes. | `apps/web/**/*.test.tsx`, configuración | F0-04, F2-01…08 | 1.5d | `pnpm --filter @poli-erp/web test` y `lint` en verde. |

**Total Fase 2:** ~13.5 días-dev.

---

## 7. Fase 3 — SDD-02: Esquema documental, secuencias y configuración de clínica

**Objetivo:** preparar la base de datos y servicios transversales para órdenes, recibos, vales y comprobantes.
**Salida verificable:** migración aplicada, `prisma validate` OK, secuencias concurrentes sin colisiones, `/api/clinic/settings` operativo.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F3-01** | **Schema SDD-02 integrado:** campos de `Clinic` (`nit`, `legalName`, `currency`, `currencySymbol`, `locale`, `timezone`, `nonFiscalFooter`, `logoUrl`); `PaymentMethod.QR`; enums nuevos; modelos `DocumentSequence`, `ServiceOrder`, `ServiceOrderItem`, `PaymentReceipt`, `CashVoucher`; **añadir todas las relaciones inversas** en `Clinic`, `Patient`, `User`, `Appointment`, `MedicalRecord`, `LabOrder`, `Prescription`, `CashSession`, `ServiceCatalogItem`, `Product`, `LabExamType`, `Supplier`, `InsuranceProvider`. Mantener `PaymentReceipt.journalEntryId` y `CashVoucher.journalEntryId` como `String? @unique` **sin relación**; la relación 1-a-1 se añade en F8-01 cuando exista `JournalEntry`. | `packages/database/prisma/schema.prisma`, migración nueva | F1-01 | 2d | `prisma validate` OK; `prisma migrate dev` genera migración sin pérdida; `prisma generate` OK. |
| **F3-02** | **DocumentSequenceService atómico:** `nextNumber(tx, clinicId, type, prefix)` con `upsert` + `increment`, reintento ante `P2002`, formato `${prefix}-${year}-${seq.padStart(6,'0')}`; seed de secuencias por sede; script de backfill desde `Billing` existente (opcional). | `apps/api/src/shared/sequences/document-sequence.service.ts`, `shared/sequences/sequences.module.ts`, `seed.ts` | F3-01 | 1.5d | 50 llamadas concurrentes → 50 números únicos y sin saltos; `OS/REC/VAL` correctos. |
| **F3-03** | **Configuración de clínica:** `ClinicModule` con `GET/PUT /api/clinic/settings`; DTO validado; RBAC `clinic:read/write`; auditoría; expone moneda, locale, timezone, pie no fiscal, logo/NIT. | `modules/clinic/*`, `app.module.ts`, `seed.ts` | F3-01 | 1d | `GET` devuelve configuración de la sede del usuario; `PUT` solo admin; cambios auditados. |
| **F3-04** | **Migración/seed seguro:** migración incremental; seed idempotente; validar que una BD vacía y una BD con datos existentes migran sin errores; documentar rollback. | `migrations/`, `seed.ts`, `docs/db-migrations.md` | F3-01…03 | 1d | `pnpm db:migrate:deploy` + `pnpm db:seed` dos veces no duplica datos. |

**Total Fase 3:** ~5.5 días-dev.

---

## 8. Fase 4 — SDD-02: Órdenes de Servicio

**Objetivo:** ciclo de vida completo de `ServiceOrder` con totales, cobertura de seguro y generación desde flujos clínicos.
**Salida verificable:** orden manual/desde cita/lab/receta con correlativo `OS-YYYY-NNNNNN`, saldo correcto y cancelación segura.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F4-01** | **Módulo base:** `ServiceOrdersModule`, DTOs, service, controller; `GET/POST/GET :id`; listado paginado con filtros (`status`, paciente, fecha); cálculo `subtotal/discount/insuranceCovered/patientPayable/balance` con `Prisma.Decimal`; auditoría. | `modules/service-orders/*`, `app.module.ts`, `shared/models` | F3-02 | 2d | Orden creada con ítems y totales exactos; listado paginado con `meta`. |
| **F4-02** | **Origen cita/lab/receta:** `POST /from-appointment/:id` (catálogo + `PatientInsurance` vigente), `/from-lab-order/:id` (`LabExamType.price`), `/from-prescription/:id` (`Product.salePrice`); idempotencia por `appointmentId/labOrderId/prescriptionId`; `source` correcto. | `service-orders.service.ts`, `service-orders.controller.ts` | F4-01 | 1.5d | No se duplica orden para la misma cita/lab/receta; cobertura de seguro descuenta correctamente. |
| **F4-03** | **Cancelación y estados:** `POST /:id/cancel` con motivo; no cancelar `PAID` ni con recibos `ISSUED`; recomputar estado; auditoría; permisos `service-orders:write`/`void`. | `service-orders.service.ts`, `dto`, controller | F4-02 | 1d | Orden pagada no se cancela sin anular recibos; `CANCELLED` conserva historial. |
| **F4-04** | **Tests:** totales con descuento/seguro, idempotencia, cancelación, aislamiento por sede, concurrencia de numeración. | `service-orders.service.spec.ts`, E2E | F4-01…03 | 1d | Suite en verde; 20 órdenes concurrentes sin colisión. |

**Total Fase 4:** ~5.5 días-dev.

---

## 9. Fase 5 — SDD-02: Recibos, vales y caja

**Objetivo:** cobro real con recibos correlativos, pagos mixtos/QR, anulación con reversión y arqueo de caja ampliado.
**Salida verificable:** recibo `REC-YYYY-NNNNNN` emitido/anulado; caja esperada incluye recibos, vales y pagos legacy; sin saldos inconsistentes.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F5-01** | **Emisión de recibo transaccional:** `ReceiptsModule`; validar caja `OPEN` si hay `CASH`, `amount <= balance`, `MIXED` suma exacta; secuencia `REC`; crear `PaymentReceipt`; actualizar `paidAmount/balance/status`; auditoría; `paymentDetails` JSON validado. | `modules/receipts/*`, `cash-sessions.service.ts`, `app.module.ts` | F3-02, F4-01 | 2d | Recibo con cambio correcto; pago mixto desglosado; concurrencia sin sobrepago. |
| **F5-02** | **Anulación de recibo:** `POST /:id/void` con motivo y permiso `receipts:void`; `status=VOIDED`; recomputar orden; si caja cerrada, exigir `CashVoucher REFUND` en caja abierta; auditoría; enlace a contra-asiento (F10). | `receipts.service.ts`, controller, `cash-sessions.service.ts` | F5-01 | 1.5d | Recibo anulado no cuenta en arqueo; orden vuelve a `PENDING/PARTIAL`; no se altera caja cerrada. |
| **F5-03** | **Vales de caja:** `CashVoucher` INCOME/EXPENSE/REFUND con secuencia `VAL`; CRUD/listado por sesión; anulación; validaciones de monto/beneficiario/concepto; permisos. | `cash-sessions/*` o `cash-vouchers/*`, DTOs | F5-01 | 1.5d | Vale emitido afecta arqueo según tipo; anulación conserva rastro. |
| **F5-04** | **Cierre/arqueo:** `close` calcula `opening + receipts CASH + payments CASH legacy + vouchers INCOME - EXPENSE/REFUND`; reporte por método (`CASH/QR/CARD/TRANSFER/INSURANCE/MIXED`); transacción; diferencia y auditoría. | `cash-sessions.service.ts`, controller, `dto` | F5-02, F5-03 | 1.5d | Arqueo manual coincide con movimientos; QR y mixto aparecen desglosados. |
| **F5-05** | **Tests de integridad:** doble emisión, sobrepago, anulación, caja cerrada, concurrencia de secuencias, arqueo. | `receipts.service.spec.ts`, `cash-sessions.service.spec.ts`, E2E | F5-01…04 | 1d | Todos los escenarios en verde; `Decimal` sin drift. |

**Total Fase 5:** ~7.5 días-dev.

---

## 10. Fase 6 — SDD-02: PDFs y almacenamiento de documentos

**Objetivo:** documentos imprimibles deterministas y subida/descarga real de archivos con aislamiento por sede.
**Salida verificable:** PDFs A4/80mm con `Content-Type: application/pdf`, moneda `Bs.`, leyenda no fiscal y QR; archivo persiste tras reinicio.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F6-01** | **PdfModule base:** `pdfkit` + helpers de cabecera (logo, clínica, NIT), pie no fiscal configurable, literal de monto en español, formatos A4/80mm, numeración de páginas. | `apps/api/src/shared/pdf/*`, `package.json` | F3-03 | 2d | PDF de prueba genera buffer válido; pie y moneda configurables. |
| **F6-02** | **PDFs comerciales:** recibo, orden de servicio, vale y arqueo de caja; endpoints `GET /receipts/:id/pdf?format=`, `/service-orders/:id/pdf`, `/cash-sessions/vouchers/:id/pdf`, `/cash-sessions/:id/report/pdf`. | `receipts.controller.ts`, `service-orders.controller.ts`, `cash-sessions.controller.ts`, `shared/pdf/*` | F6-01, F5 | 2d | 4 documentos descargan; contenido obligatorio de SDD-02 §4.1. |
| **F6-03** | **PDFs clínicos:** receta con QR real (`qrcode`), orden/resultados de lab, informe HCE; firma/matrícula; endpoints `/prescriptions/:id/pdf`, `/lab-orders/:id/pdf`, `/medical-records/:id/pdf`. | `prescriptions/*`, `lab-orders/*`, `medical-records/*`, `shared/pdf/*` | F6-01 | 1.5d | QR escaneable; datos de médico/paciente correctos. |
| **F6-04** | **Storage real:** `StorageProvider` local/S3; `POST /api/documents/upload` multipart; `GET /api/documents/:id/download` autenticado; whitelist MIME, 10 MB, sanitización, ruta `${clinicId}/${patientId}/${uuid}.${ext}`; volumen `/app/uploads`. | `modules/documents/*`, `shared/storage/*`, `main.ts`, `.env.example` | F3-01 | 2d | Archivo persiste; acceso cruzado de sede → `404`; MIME/tamaño inválido → `400`. |
| **F6-05** | **Tests y smoke:** generación de cada PDF, upload/download, persistencia tras reinicio del proceso, headers. | `*.spec.ts`, E2E, script smoke | F6-01…04 | 1d | Suite PDF/storage en verde. |

**Total Fase 6:** ~8.5 días-dev.

---

## 11. Fase 7 — SDD-02: UI de Cobros, Recibos y Caja

**Objetivo:** reemplazar la UI fiscal por el flujo interno boliviano: órdenes → recibos → caja, sin lenguaje SIN.
**Salida verificable:** flujo completo desde recepción/caja con impresión 80mm/A4 y anulación.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F7-01** | **Rutas y navegación + bloqueo fiscal:** `/billing` redirige o se convierte en centro con tabs; rutas `/service-orders`, `/receipts`, `/cash-sessions` (o tabs internas); Sidebar “Cobros y Recibos”; ocultar textos fiscales si `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false`; con la UI ya migrada, activar `ENABLE_LEGACY_BILLING_WRITES=false` para bloquear `POST /api/billing` (mantener `GET` histórico). | `app/(dashboard)/billing/page.tsx`, nuevas rutas, `sidebar.tsx`, `lib/flags.ts`, `billing.controller.ts` | F2-07, F5, F1-10 | 1.5d | Ninguna pantalla muestra “Factura Fiscal/CUF/CUFD”; `POST /api/billing` devuelve `403/501` con flags `false`; navegación por rol. |
| **F7-02** | **Órdenes + recibos UI:** listado/detalle de órdenes, creación manual y desde cita/lab/receta; modal “Cobrar” con efectivo/cambio, QR, tarjeta, transferencia, mixto; impresión; anulación con motivo. | `app/(dashboard)/service-orders/*`, `receipts/*`, `components/ui/*` | F7-01, F6-02 | 2.5d | Cobro parcial/total actualiza saldo; cambio se calcula; PDF abre/descarga. |
| **F7-03** | **Caja y configuración:** apertura/cierre guiado, vales ingreso/egreso/devolución, arqueo y PDF; `/settings` tab “Clínica y Comprobantes” (nombre legal, NIT, dirección, pie no fiscal, moneda). | `app/(dashboard)/cash-sessions/*`, `settings/page.tsx` | F7-02 | 1.5d | Cierre muestra esperado vs declarado; settings guarda y se refleja en PDFs. |
| **F7-04** | **Documentos clínicos UI + E2E:** botones “Imprimir Receta/Lab/HCE”; tab Documentos en `/patients/[id]` con drag-and-drop, preview y descarga; E2E del flujo cita→orden→recibo→cierre. | `medical-records/[id]`, `patients/[id]`, E2E | F6-03, F6-04, F7-02 | 1.5d | Flujo E2E en verde; documento subido se descarga y persiste. |

**Total Fase 7:** ~7 días-dev.

---

## 12. Fase 8 — SDD-03: Esquema contable y plan de cuentas

**Objetivo:** base contable multi-sede con plan de cuentas Bolivia, períodos y mapeos automáticos.
**Salida verificable:** migración contable aplicada; plan de cuentas y 12 períodos creados; `GET /accounting/accounts` devuelve árbol.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F8-01** | **Schema contable integrado:** enums (`AccountType`, `NormalBalance`, `FiscalPeriodStatus`, `VoucherCategory`, `JournalEntryStatus`, `JournalSourceType`, `AccountingEventCode`, `ReceivablePayableStatus`); modelos `Account`, `FiscalYear`, `FiscalPeriod`, `CostCenter`, `JournalEntry`, `JournalEntryLine`, `AccountingMapping`, `BankAccount`, `BankReconciliation`, `AccountsReceivable`, `AccountsPayable`; relaciones inversas en `Clinic`, `User`, `Patient`, `Supplier`, `InsuranceProvider`, `ServiceOrder`, y enlace 1-a-1 con `PaymentReceipt`/`CashVoucher`. | `schema.prisma`, migración | F3-01 | 2.5d | `prisma validate` OK; migración incremental sin pérdida. |
| **F8-02** | **Seed Plan de Cuentas Bolivia:** árbol 1–6 con cuentas de movimiento; `CostCenter` (`CC-MED`, `CC-FARM`, `CC-LAB`, `CC-ADM`); `FiscalYear 2026` + 12 `FiscalPeriod`; `AccountingMapping` por evento con cuentas por defecto; permisos `accounting:read/write/close/export`. | `seed.ts`, `packages/database/prisma/accounting-seed.ts` | F8-01 | 1.5d | Seed idempotente; `Σ Debe = Σ Haber` en mapeos de prueba; roles correctos. |
| **F8-03** | **API plan de cuentas:** `GET/POST/PUT /accounting/accounts`, `POST /accounts/seed-default`, `GET/POST /cost-centers`, `GET/PUT /mappings`; validar jerarquía, `allowMovements`, cuentas del sistema; RBAC. | `modules/accounting/*`, `app.module.ts` | F8-02 | 1.5d | Árbol jerárquico correcto; no se borran cuentas `isSystem`; mapeo por evento. |
| **F8-04** | **Períodos fiscales:** `GET/POST /fiscal-years` (crea 12 períodos), `POST /periods/:id/close`, `POST /periods/:id/reopen` (solo roles autorizados + auditoría). | `accounting.service.ts`, controller, DTOs | F8-03 | 1d | Cerrar período impide asientos nuevos; reapertura auditada. |

**Total Fase 8:** ~6.5 días-dev.

---

## 13. Fase 9 — SDD-03: Motor de partida doble

**Objetivo:** asientos `CI/CE/CT` inmutables, validados y con reversión; CxC/CxP y bancos.
**Salida verificable:** no se postea asiento descuadrado; asiento `POSTED` no se edita; reversión enlazada.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F9-01** | **Journal entries CRUD:** `GET/POST/PUT /journal-entries`, `POST /:id/post`, `POST /:id/reverse`; solo `DRAFT` editable/eliminable; `POSTED` inmutable; `REVERSED` enlaza contra-asiento; auditoría. | `modules/accounting/journal-entries.*`, DTOs | F8-04 | 2d | `POSTED` no se edita; reversión invierte líneas y marca original. |
| **F9-02** | **Validaciones contables:** `Σ debit = Σ credit`, `Σ debit > 0`, cada línea `(debit>0 ∧ credit=0) ∨ (credit>0 ∧ debit=0)`, cuenta `allowMovements=true`, período `OPEN`, fecha dentro del período; `Decimal(14,2)`. | `accounting/validators/*`, `journal-entries.service.ts` | F9-01 | 1.5d | Todos los casos inválidos → `400`; no hay posteo parcial. |
| **F9-03** | **Motor automático:** `AccountingPostingService.postAutomaticEntry(tx, clinicId, actorId, eventCode, payload)` con N líneas; resolución de mapeo por evento + override por origen (consulta/lab/farmacia); soporte `MIXED` (una línea Debe por método, varias Haber); idempotencia por `sourceType/sourceId`. | `accounting/posting.service.ts`, `mapping.resolver.ts` | F9-02 | 2d | Recibo mixto genera líneas por método; reintento no duplica asiento. |
| **F9-04** | **CxC/CxP:** `GET/POST /receivables`, `POST /:id/pay`, `GET/POST /payables`, `POST /:id/pay`; estados `OPEN/PARTIAL/PAID/OVERDUE/CANCELLED`; pagos dentro de transacción; auditoría. | `accounting/receivables.*`, `payables.*` | F9-02 | 1.5d | Pago parcial actualiza saldo/estado; sobrepago rechazado. |
| **F9-05** | **Bancos:** `GET/POST /bank-accounts`, `POST /:id/reconcile`; saldo libro vs extracto, diferencia; auditoría. | `accounting/bank-accounts.*`, `reconciliations.*` | F9-02 | 1d | Conciliación guarda diferencia exacta; cuenta contable vinculada. |
| **F9-06** | **Tests de invariantes:** property-based/simulación de asientos; descuadre, línea doble, cuenta padre, período cerrado, reversión, concurrencia. | `*.spec.ts`, E2E | F9-01…05 | 1.5d | Invariantes siempre verdaderas; suite en verde. |

**Total Fase 9:** ~9.5 días-dev.

---

## 14. Fase 10 — SDD-03: Integración contable automática

**Objetivo:** que recibos, caja, inventario y CxC/CxP generen contabilidad en la misma transacción.
**Salida verificable:** emitir/anular recibo produce `CI`/contra-asiento; cierre de caja con faltante/sobrante genera asiento; movimiento `OUT` genera costo.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F10-01** | **Recibos → contabilidad:** `RECEIPT_CASH`, `RECEIPT_BANK_QR_CARD`, `RECEIPT_INSURANCE`; al anular, contra-asiento automático; enlace `PaymentReceipt.journalEntryId`; misma transacción del recibo. | `receipts.service.ts`, `accounting/posting.service.ts` | F5-01, F9-03 | 1.5d | Emitir recibo crea asiento; anular crea reversión; montos coinciden. |
| **F10-02** | **Caja → contabilidad:** vales `INCOME/EXPENSE/REFUND`; cierre con `CASH_SHORTAGE`/`CASH_OVERAGE`; mapeo a `6.1.04.001`, `4.2.01.001`, `1.1.01.001`. | `cash-sessions.service.ts`, `accounting/posting.service.ts` | F5-03, F9-03 | 1d | Diferencia de arqueo genera asiento correcto. |
| **F10-03** | **Inventario → contabilidad:** `IN` (compra/CxP), `OUT` (costo/inventario), `ADJUSTMENT` (pérdida/ganancia); usar `Product.purchasePrice`; enlace por `sourceType/sourceId`. | `inventory.service.ts`, `accounting/posting.service.ts` | F1-09, F9-03 | 1.5d | Movimiento `OUT` genera costo; ajuste genera pérdida/ganancia; sin asientos duplicados. |
| **F10-04** | **CxC/CxP y política de fallo:** crear CxC por cobertura de seguro/orden a crédito; CxP por compras/honorarios; pagos generan asiento; definir política si falta `AccountingMapping` (recomendado: bloquear en producción, warning en dev) y tests. | `receipts.*`, `inventory.*`, `accounting/*`, `seed.ts` | F9-04, F10-01…03 | 1.5d | Sin mapeo, la operación financiera no deja contabilidad silenciosa; flujo completo auditado. |

**Total Fase 10:** ~5.5 días-dev.

---

## 15. Fase 11 — SDD-03: Libros, estados financieros y UI contable

**Objetivo:** reportes contables correctos, exportables y una UI profesional para contabilidad.
**Salida verificable:** Balance de Sumas y Saldos cuadrado; `Activo = Pasivo + Patrimonio + Resultado`; PDF/XLSX descargan.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F11-01** | **Consultas de reportes:** `GET /accounting/reports/general-ledger`, `/trial-balance`, `/income-statement`, `/balance-sheet`; filtros fecha/cuenta/centro de costo; saldos jerárquicos. | `accounting/reports.service.ts`, controller | F9-06 | 2d | Reportes coinciden con asientos; `Σ Sumas Debe = Σ Sumas Haber`. |
| **F11-02** | **Exportación:** `GET /accounting/reports/export?type=&format=pdf|xlsx` con `pdfkit`/`exceljs`; mismos datos que JSON; encabezados de clínica. | `accounting/export.service.ts`, `shared/pdf/*` | F11-01 | 1.5d | PDF/XLSX abren; totales cuadran. |
| **F11-03** | **UI `/accounting`:** tabs Resumen/Períodos, Libro Diario, Libro Mayor, Plan de Cuentas/Mapeo, Estados Financieros, CxC/CxP/Bancos; totalizador vivo Debe/Haber y bloqueo si descuadra; badges `CI/CE/CT` y estados. | `app/(dashboard)/accounting/*`, `components/ui/*`, `sidebar.tsx` | F11-01, F2-04 | 3d | Asiento descuadrado no se puede postear desde UI; reportes y exportaciones funcionan. |
| **F11-04** | **Validación y tests:** ecuación contable, sumas y saldos, exportaciones, permisos por rol. | `*.spec.ts`, E2E | F11-01…03 | 1d | Criterios SDD-03 §7 en verde. |

**Total Fase 11:** ~7.5 días-dev.

---

## 16. Fase 12 — SDD-04: DevOps y despliegue determinista

**Objetivo:** build reproducible en Dokploy con Dockerfiles multi-stage, migraciones y healthchecks.
**Salida verificable:** `docker build` local de API/Web; contenedores arrancan; health `200`; uploads persisten.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F12-01** | **Scripts de producción:** quitar `dotenv -e ../../.env` de `start:prod`/`start` y de `build` para CI/Docker; conservar `build:local`/`dev`/`test` con dotenv; usar `node dist/main` y `next start`/standalone; añadir `migrate:deploy:ci`; `main.ts` con `0.0.0.0`, shutdown hooks y CORS multi-origen. | `apps/api/package.json`, `apps/web/package.json`, `packages/database/package.json`, `main.ts` | F1-02 | 1d | En un shell sin `.env` pero con variables inyectadas, API/Web arrancan; build local sigue disponible con `build:local`. |
| **F12-02** | **Dockerfiles:** `apps/api/Dockerfile` y `apps/web/Dockerfile` multi-stage (Node 22-alpine, pnpm 9.15.4, openssl, usuario no-root, Prisma generate secuencial, standalone, `/app/uploads`, healthcheck); `.dockerignore` raíz. | `apps/api/Dockerfile`, `apps/web/Dockerfile`, `.dockerignore` | F12-01 | 2d | `docker build` de ambos sin errores; imágenes razonables. |
| **F12-03** | **Nixpacks de respaldo y documentación:** corregir `nixpacks.*.toml` (sin dotenv, openssl, standalone); `ENABLE_SWAGGER=false`; variables Dokploy; seed prod idempotente con `SUPER_ADMIN` desde env; `docs/DEPLOY_DOKPLOY.md`. | `nixpacks.*.toml`, `.env.example`, `seed.ts`, `docs/*` | F12-02 | 1.5d | `nixpacks` y Docker documentados; no hay contraseñas demo en prod. |
| **F12-04** | **Smoke local de contenedores:** `docker compose`/run con Postgres, API, Web; migraciones; health; login; socket; upload; reinicio y persistencia. | `docker-compose.yml`, scripts | F12-02 | 1d | Checklist SDD-04 §5 local en verde. |

**Total Fase 12:** ~5.5 días-dev.

---

## 17. Fase 13 — QA, seguridad y performance

**Objetivo:** demostrar que el sistema cumple los criterios globales antes de producción.
**Salida verificable:** `pnpm build`, `pnpm lint`, `pnpm test`, E2E críticos y checklist de seguridad en verde.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F13-01** | **E2E críticos:** login/RBAC, pacientes, cita→check-in→cola, HCE→receta/lab, orden→recibo→caja, asiento contable, tenant cruzado. | `apps/api/test/*.e2e-spec.ts`, Playwright opcional | F11 | 2d | Flujo vertical completo automatizado. |
| **F13-02** | **Auditoría de seguridad:** IDOR en todos los módulos, rate limiting, headers, secretos, WebSocket, uploads, dependencias (`pnpm audit`), Swagger en prod. | transversal | F11 | 1.5d | 0 críticos/altos abiertos; informe con evidencias. |
| **F13-03** | **Performance:** `EXPLAIN ANALYZE` de consultas calientes, índices, N+1, carga de cola/pacientes, tamaño de PDFs. | `schema.prisma`, servicios | F11 | 1.5d | Consultas críticas bajo umbral acordado; sin N+1 conocidos. |
| **F13-04** | **Calidad y documentación:** `README`, Swagger, guía de migraciones, manual breve por rol, changelog; gate final de comandos. | `README.md`, `docs/*`, `specs/*` | F13-01…03 | 1d | `pnpm build && pnpm lint && pnpm test` en verde; docs actualizadas. |

**Total Fase 13:** ~6 días-dev.

---

## 18. Fase 14 — Despliegue en Dokploy (VPS)

**Objetivo:** producción estable, observable y con backups verificados.
**Salida verificable:** checklist SDD-04 §5 completo en el VPS.

| ID | Tarea | Archivos clave | Dep. | Est. | Criterio |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F14-01** | **Infraestructura:** PostgreSQL 15/16 con volumen, red privada, backups diarios a S3/B2, retención 14–30 días; límites de memoria. | Dokploy | F12-04 | 1d | Backup automático ejecutado y restauración probada. |
| **F14-02** | **Servicios API/Web:** build Dockerfile, dominios TLS, variables, volumen `poli-erp-uploads`, WebSocket/WSS. | Dokploy | F14-01 | 1d | HTTPS y WSS operativos; `/api/health` `200`. |
| **F14-03** | **Migraciones y seed:** `prisma migrate deploy` idempotente; seed prod (clínica, plan de cuentas, CIE-10, permisos, admin rotado). | Dokploy | F14-02 | 0.5d | BD vacía migra y arranca; segundo deploy no duplica. |
| **F14-04** | **Smoke y operación:** login, cola, recibo PDF, asiento, upload persistente, backup/restore, monitoreo y alertas. | checklist | F14-03 | 0.5d | Checklist SDD-04 §5 marcado con evidencias. |

**Total Fase 14:** ~3 días-dev.

---

## 19. Resumen de esfuerzo

| Fase | Alcance | Días-dev |
| :--- | :--- | ---: |
| F0 | Setup y baseline | 4 |
| F1 | Hardening backend SDD-01 | 19.5 |
| F2 | Frontend base SDD-01 | 13.5 |
| F3 | Schema SDD-02 + secuencias | 5.5 |
| F4 | Órdenes de servicio | 5.5 |
| F5 | Recibos, vales y caja | 7.5 |
| F6 | PDFs y storage | 8.5 |
| F7 | UI Cobros/Recibos/Caja | 7 |
| F8 | Schema contable + plan de cuentas | 6.5 |
| F9 | Motor contable | 9.5 |
| F10 | Integración contable | 5.5 |
| F11 | Reportes + UI contable | 7.5 |
| F12 | DevOps/Docker | 5.5 |
| F13 | QA/seguridad/performance | 6 |
| F14 | Despliegue Dokploy | 3 |
| **Total** | | **~114.5 días-dev** |

> Con 1 desarrollador: ~23 semanas. Con 2 desarrolladores (backend/frontend en paralelo en F1/F2 y F7/F11): ~13–15 semanas. La estimación es preliminar y debe recalibrarse al cerrar F0.

---

## 20. Primer sprint recomendado (2 semanas)

**Objetivo del sprint:** seguridad base + build reproducible + cero fugas multi-sede.

| Día | Entregable |
| :--- | :--- |
| 1–2 | F0-01, F0-02, F0-03: toolchain, skills, dependencias, limpieza. |
| 3–4 | F0-04, F0-05: ESLint/test, contratos compartidos, `.env.example`. |
| 5–7 | F1-01: RBAC global + permisos faltantes + health público + tests 403/200. |
| 8–9 | F1-02, F1-03: auth hardening + password reset real. |
| 10 | F1-04: aislamiento de documentos/recetas. |
| 11 | F1-05, F1-06: pacientes + laboratorio. |
| 12 | F1-07: disponibilidad de citas. |
| 13 | F1-08: turnos atómicos. |
| 14 | F1-09: inventario transaccional. |
| 15 | Buffer + cierre: `pnpm build/lint/test`, demo de criterios SDD-01. |

**No incluye:** frontend nuevo, SDD-02/03. El objetivo es dejar una base segura y medible.

---

## 21. Matriz de cobertura Spec → Tareas

| Spec / criterio | Tareas principales |
| :--- | :--- |
| SDD-01 §1.1 RBAC + health | F1-01 |
| SDD-01 §1.2 multi-sede + auditoría | F1-04, F1-05 |
| SDD-01 §1.3 password reset | F1-03 |
| SDD-01 §1.4 WebSocket | F1-11 |
| SDD-01 §1.5 bugs/concurrencia | F1-05…F1-10, F1-13 |
| SDD-01 §1.6 performance | F1-12 |
| SDD-01 §2 frontend | F2-01…F2-09 |
| SDD-01 §3 calidad | F0-04, F13-01…04 |
| SDD-02 §1 flag SIN | F1-10, F7-01 |
| SDD-02 §2 schema | F3-01 |
| SDD-02 §3 secuencias/órdenes/recibos | F3-02, F4, F5 |
| SDD-02 §4 PDF/storage | F6 |
| SDD-02 §5 endpoints | F4-01…03, F5-01…04, F6-02…04 |
| SDD-02 §6 UI | F7 |
| SDD-03 §1 principios | F9-02, F9-06 |
| SDD-03 §2 schema | F8-01 |
| SDD-03 §3 plan de cuentas | F8-02, F8-03 |
| SDD-03 §4 automatización | F9-03, F10 |
| SDD-03 §5 libros/endpoints | F11-01, F11-02 |
| SDD-03 §6 UI | F11-03 |
| SDD-04 scripts/Docker/Dokploy | F12, F14 |

---

## 22. Decisiones pendientes (con recomendación)

| # | Decisión | Recomendación | Fase límite |
| :--- | :--- | :--- | :--- |
| D-01 | ¿Auth con `localStorage` + cookie no-HttpOnly o BFF HttpOnly? | **Mínimo SDD-01:** validar `exp` en middleware y unificar `AuthContext`. **Antes de producción:** BFF con cookies `HttpOnly/Secure` en Next.js. | F2 / F13 |
| D-02 | ¿Bloquear `POST /api/billing` con flag fiscal `false`? | **Sí, pero recién en F7-01:** `GET` histórico habilitado; mutaciones `403/501`; UI redirige a órdenes/recibos. En F1-10 solo se introducen los flags para no romper la UI actual. | F1-10 / F7-01 |
| D-03 | ¿Cómo resolver cuentas de ingreso por origen en contabilidad? | `AccountingMapping` por evento + override por `ServiceOrder.source`/ítem; documentar resolución. | F9-03 |
| D-04 | ¿Qué pasa si falta un `AccountingMapping`? | **Producción:** bloquear la operación financiera (fail-closed). **Dev:** warning + asiento omitido. Seed obligatorio antes de activar. | F10-04 |
| D-05 | ¿Backfill de secuencias desde `Billing` existente? | Sí, script idempotente que inicializa `lastNumber` con el máximo histórico por año. | F3-02 |
| D-06 | ¿S3 o disco local? | **Local** por defecto en VPS (`/app/uploads`); S3 opcional por variables. | F6-04 |
| D-07 | ¿Actualizar Next 14.2.x a 15/16? | No en este plan; aplicar último parche 14.2.x y planificar upgrade separado post-producción. | F0-03 |
| D-08 | ¿Node 20, 22 o 24? | **Node 22 LTS** para dev y Docker: Node 20 ya está EOL y Node 22 está soportado por Nest 10/Next 14/Prisma 6. Node 24 LTS se adopta junto con la actualización de Nest/Next/Prisma. | F0-01 |
| D-09 | ¿Roles exactos para anulación/cierre contable? | `receipts:void` y `accounting:close` solo `SUPER_ADMIN`, `ADMIN`, `ACCOUNTING` (+ supervisor de caja si se define). | F1-01 / F8-02 |
| D-10 | ¿Multi-moneda? | Solo `BOB` operativo; campos de clínica preparados para futuras sedes. | F3-03 |

---

## 23. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
| :--- | :--- | :--- |
| Activar RBAC sin completar permisos/seed | Alto — bloqueo total de módulos | F1-01 incluye catálogo completo + tests por rol; feature flag temporal de RBAC si hace falta. |
| Schema SDD-02/03 con relaciones incompletas | Alto — `prisma validate` falla o migración destructiva | F3-01/F8-01 con revisión dedicada de relaciones inversas y migración en BD de prueba. |
| Concurrencia en secuencias/turnos/facturas | Alto — colisiones y numeración duplicada | `$transaction` + `upsert increment`/reintento + tests concurrentes. |
| Contabilidad descuadrada o asientos huérfanos | Crítico — pérdida de confianza | Validaciones F9-02, invariantes F9-06, integración F10 con misma transacción. |
| PDFs/escritura bloquean request | Medio — latencia | Generar en memoria y responder stream; para reportes grandes, job asíncrono futuro. |
| Uploads sin volumen persistente | Alto — pérdida de documentos | F6-04/F14-02 volumen `/app/uploads` + prueba de reinicio. |
| Migración de datos existentes | Alto — downtime/pérdida | Backfill idempotente, backup previo, `migrate deploy` en staging, rollback documentado. |
| Alcance SDD-02/03 muy grande | Alto — retraso | Fases con gates; no iniciar F8 hasta cerrar F5; recortar UI secundaria si es necesario. |
| Toolchain inconsistente (Node/turbo) | Medio — builds falsos | F0-01 fija versión y CI; Docker con Node 22 LTS. |

---

## 24. Comandos de verificación

```bash
# Toolchain (Windows con fnm; ajustar según shell)
fnm use 20
node -v && pnpm -v

# Base de datos
pnpm db:generate
pnpm --filter @poli-erp/database build
pnpm db:migrate:deploy
pnpm db:seed

# Calidad
pnpm build
pnpm lint
pnpm test
pnpm --filter @poli-erp/api test:e2e

# Docker (F12/F14)
docker build -f apps/api/Dockerfile .
docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 -f apps/web/Dockerfile .
```

> **Nota:** en el entorno actual de revisión, `node` no está en PATH y `pnpm build` falla en `turbo` con `0xC0000135`. F0-01 debe resolverlo antes de declarar cualquier baseline en verde.

---

## 25. Criterios de aceptación globales (cierre del proyecto)

- [ ] Ningún endpoint privado accesible sin JWT ni permiso RBAC; `0` fugas entre sedes.
- [ ] `GET /api/health` responde `200 OK` sin token.
- [ ] Numeraciones `OS/REC/VAL/CI/CE/CT` sin colisiones bajo concurrencia.
- [ ] Todo asiento `POSTED` cumple `Σ Debe = Σ Haber`; asientos publicados inmutables.
- [ ] Con `ENABLE_FISCAL_INVOICING=false` no se muestra ni emite lenguaje fiscal SIN.
- [ ] Recibos, órdenes, vales, recetas, lab y HCE se imprimen en PDF con `Bs.` y leyenda no fiscal.
- [ ] Documentos persisten en volumen y otra sede recibe `404`.
- [ ] `pnpm build`, `pnpm lint`, `pnpm test` y E2E críticos en verde.
- [ ] API/Web arrancan en Dokploy, migraciones idempotentes, backup/restore probado.
- [ ] `pnpm audit` sin vulnerabilidades críticas/altas abiertas.

---

## 26. Registro de ejecución

### 2026-12-03 — Fase 0 a F1-07

**Completado**

- [x] Toolchain fijado en **Node 22 LTS** (`.nvmrc`) y pnpm 9.15.4; validado también en Node 20 y Node 24.
- [x] Skill `next-best-practices` instalada desde `vercel-labs/openreview` (la ruta original del spec ya no existe).
- [x] Log residual eliminado y `*.log.*` agregado a `.gitignore`.
- [x] Dependencias alineadas: `next-auth` eliminado, `@types/express@4`, React Query/zod/RHF/socket.io-client/jose y pdfkit/qrcode/exceljs.
- [x] ESLint real en API/Web y Vitest + RTL en Web; scripts `lint:workspaces`, `test:workspaces`, `build:workspaces`, `quality`.
- [x] Contratos compartidos (`models.ts`, enums SDD-02/03 con `QR`) y `.env.example` actualizado.
- [x] Guards globales `JwtAuthGuard → RolesGuard → PermissionsGuard`, bypass `SUPER_ADMIN`, `@Public()` en health y 44 permisos sembrados.
- [x] `JWT_SECRET` obligatorio con `getOrThrow`, validación de entorno al arranque, CORS multi-origen, shutdown hooks, escucha en `0.0.0.0` y Swagger condicionado por `ENABLE_SWAGGER`.
- [x] `PasswordResetToken` + migración `20261204031836_password_reset_tokens`; forgot/reset con SHA-256, expiración, un solo uso, revocación de refresh tokens y auditoría transaccional.
- [x] Aislamiento multi-sede en documentos y recetas; `404` en accesos cruzados.
- [x] Pacientes: ordenamiento con whitelist y auditoría con `user.id` real en create/update/deactivate.
- [x] Laboratorio: resultados por `labOrderItemId`/`examTypeId`, pertenencia a la orden, transacción y estados correctos.
- [x] Citas: solapamiento exacto, feriados, `DoctorSchedule`, sobrecupo solo `ADMIN`/`SUPER_ADMIN` y protección de consultorio.
- [x] Tests: **46 API tests** y **4 Web tests** en verde; build API y lint global en verde.
- [x] Verificación E2E manual: health público, RBAC 403/200, forgot/reset, ordenamiento de pacientes, documentos por paciente.

**Pendiente / observaciones**

- [ ] `turbo` falla en este entorno Windows con `0xC0000135` (DLL); el build se validó por workspace. Revisar Visual C++ Runtime o ejecutar CI en Linux.
- [ ] `next build` compila y typechequea, pero el copiado `standalone` falla por `EPERM` al crear symlinks en Windows; requiere Developer Mode/administrador o build en Docker (F12).
- [ ] Quedan 9 warnings de ESLint preexistentes en API (imports sin uso) y 3 en Web; se limpian en las tareas que tocan esos archivos.
- [ ] `packages/database` y `packages/shared` aún tienen `lint` dummy; se reemplazan al configurar ESLint global (F13) o antes si se requiere gate estricto.
- [ ] La validación horaria usa la zona local del servidor; cuando F3-01 agregue `Clinic.timezone`, parametrizar explícitamente (Docker/UTC).
### 2026-12-04 — F1-08 + F1-09

**Completado**

- [x] `QueueEntry` con `clinicId`, `queueDate` y `@@unique([clinicId, specialtyId, queueDate, turnNumber])`; migración `20261204043000_queue_entry_clinic_date` con backfill y renumeración de datos existentes.
- [x] `checkIn` calcula el turno por sede + especialidad + día dentro de una transacción `Serializable`, con reintento ante `P2002`/`P2034` y auditoría.
- [x] `QueueService.list` y `AppointmentsService.getWaitingList` filtran por clínica y día actual.
- [x] Inventario: lectura de producto/lote, validación de stock, creación del movimiento, actualización de `Product.stock` y `ProductBatch.quantity` en un único `$transaction`.
- [x] Semántica de movimientos: `IN`/`RETURN` suman, `OUT` resta, `ADJUSTMENT` fija stock absoluto, `TRANSFER` no altera stock neto.
- [x] Rollback garantizado ante stock de producto o lote negativo.
- [x] Tests: **52 API tests** en verde (laboratorio, citas, check-in, inventario, auth, RBAC, tenants, pacientes).
- [x] Verificación E2E manual: check-in genera `queueDate=2026-12-03`, turno `1`; segundo check-in devuelve `400`; cola devuelve solo el turno del día.

**Observaciones**

- [ ] El turno usa la fecha local del servidor; cuando F3-01 agregue `Clinic.timezone`, parametrizar también `queueDate` y horarios.
### 2026-12-04 — F1-10 a F1-13

**Completado**

- [x] Facturación legacy: correlativo `FAC-YYYY-NNNNNN` generado dentro de `$transaction` con `pg_advisory_xact_lock` por clínica/año; auditoría transaccional y Swagger marcado `deprecated/internal`.
- [x] Flags `ENABLE_FISCAL_INVOICING` y `ENABLE_LEGACY_BILLING_WRITES` documentados; el bloqueo efectivo de escrituras se activa en F7-01.
- [x] WebSocket `/queue`: CORS desde `CORS_ORIGIN`, validación JWT en handshake, desconexión sin token/Token inválido, salas derivadas del `clinicId` del JWT y emisión solo a `queue:<clinic>:<specialty>` + `queue:<clinic>:all`.
- [x] `queue:subscribe` ya no acepta `clinicId` del cliente y devuelve `{ room }` en `queue:subscribed`.
- [x] `JwtStrategy` con `select` mínimo y caché de permisos por rol (TTL 60 s, invalidación manual).
- [x] Reportes sin N+1: productividad médica con un `groupBy(doctorId,status)` + un `findMany`, diagnóstico clínico con `findMany({ id: { in } })`.
- [x] `lowStock` filtra en SQL con referencia de campo Prisma (`stock <= minStock`).
- [x] `VitalSignsDto` con campos usados por el frontend, validadores numéricos y `@ValidateNested()` + `@Type()` en create/update.
- [x] Tests: **58 API tests** y **4 Web tests** en verde; lint API con 0 errores (5 warnings preexistentes).

**Verificación E2E**

- [x] 10 facturas concurrentes → 10 correlativos únicos (`FAC-2026-000001`…`000010`), limpiadas después de la prueba.
- [x] WebSocket sin token y con token inválido → desconectado; token válido → suscripción a la sala de su propia clínica (ignorando `clinicId` falso del cliente).
- [x] Evento `queue:updated` recibido al actualizar un turno.
- [x] `/reports/doctors/productivity`, `/reports/clinical` e `/inventory/products/low-stock` responden 200.

**Pendiente / observaciones**

- [ ] Quedan 5 warnings de ESLint preexistentes en API (imports sin uso) y 3 en Web.
- [ ] La caché de permisos es en memoria por instancia; si se escala horizontalmente, invalidar vía evento/Redis o esperar el TTL.
- [ ] Siguiente fase: cerrar Fase 1 con la suite E2E formal y luego iniciar SDD-02 (F3).

### 2026-12-04 — Fase 2 (F2-01 a F2-09)

**Completado**

- [x] `AuthProvider` único con contexto (`user`, `accessToken`, `loading`, `login`, `logout`), persistencia centralizada y logout contra `/auth/logout`.
- [x] `useAuth` reexportado desde el provider; RootLayout envuelve la app con `QueryProvider` + `AuthProvider`.
- [x] Middleware valida `exp` del JWT con `jose` (helper `lib/auth/token.ts`) y protege rutas nuevas (`/receipts`, `/service-orders`, `/cash-sessions`, `/accounting`).
- [x] `QueryClientProvider` configurado (staleTime 30 s, retry 1, sin refetch al enfocar).
- [x] Cliente API tipado para auth, pacientes, citas, cola, HCE, usuarios, especialidades y consultorios; `PaginatedResponse<T>` y `meta` en el nivel raíz.
- [x] Librería UI base: `Button`, `Input`, `Select`, `Modal`, `Tabs`, `Badge`, `DataTable`, `EmptyState`, `Alert`.
- [x] `/queue`: conexión Socket.IO autenticada, invalidación inmediata en `queue:updated`, fallback de polling 30 s (5 s si el socket está caído), enlace por `appointmentId` y lectura correcta de `current`/`isOccupied`.
- [x] `/medical-records`: paginación desde `res.meta`, firma desde `signedAt` (lista y detalle) y `Modal` compartido.
- [x] Header: búsqueda de pacientes por nombre/DNI con navegación y “Perfil” a `/settings`.
- [x] `/settings` sin CRUD de usuarios duplicado; enlace dedicado a `/users`; Sidebar con visibilidad por rol y etiqueta “Cobros y Caja”.
- [x] Moneda `BOB`/`Bs.` y locale `es-BO`; helper de configuración de clínica.
- [x] Tests Web: **9/9** en verde (formato BOB, sesión local, validez de token).

**Verificación / observaciones**

- [x] `next build` compila y typechequea; el copiado final `standalone` sigue fallando por `EPERM` de symlinks en Windows.
- [ ] Quedan 2 warnings de hooks preexistentes en Citas (fetchAll/load); se corrigen al refactorizar esas pantallas.
- [ ] La sesión en cookie sigue guardando el access token (mínimo SDD-01); el BFF HttpOnly queda para F13/producción.
### 2026-12-04 — Fase 3 (F3-01 a F3-04)

**Completado**

- [x] Schema SDD-02 integrado: configuración Bolivia en `Clinic` (`legalName`, `nit`, `currency`, `currencySymbol`, `locale`, `timezone`, `nonFiscalFooter`, `logoUrl`), `PaymentMethod.QR`, enums documentales y modelos `DocumentSequence`, `ServiceOrder`, `ServiceOrderItem`, `PaymentReceipt`, `CashVoucher`.
- [x] Relaciones inversas agregadas en `Clinic`, `Patient`, `User`, `Appointment`, `MedicalRecord`, `LabOrder`, `Prescription`, `CashSession`, `ServiceCatalogItem`, `Product` y `LabExamType`; `journalEntryId` queda como escalar hasta F8.
- [x] Migración `20261204041513_sdd02_service_orders_receipts` aplicada; `prisma validate` y `prisma generate` OK.
- [x] `DocumentSequenceService` global (`SequencesModule`) con advisory lock + upsert atómico y formato `${prefix}-${year}-${000000}`.
- [x] `ClinicModule` con `GET/PUT /api/clinic/settings`, RBAC `clinic:read/write` y auditoría.
- [x] Seed idempotente ejecutado sobre la nueva migración.
- [x] Tests: **62 API tests** en verde, incluidos secuencias y configuración de clínica.

**Verificación E2E**

- [x] `/api/clinic/settings` devuelve `BOB`, `Bs.`, `es-BO`, `America/La_Paz`; `ADMIN` actualiza correctamente; `RECEPTION` lee pero recibe `403` al escribir.
- [x] 10 llamadas concurrentes a `DocumentSequenceService` generan 10 correlativos `OS-2026-000001…000010` únicos.

**Siguiente**

- [x] F4: Órdenes de Servicio (creación manual, desde cita/lab/receta, totales y seguro) — ver registro de Fase 4.
### 2026-12-04 — Fase 4 (F4-01 a F4-04)

**Completado**

- [x] `ServiceOrdersModule` registrado en `AppModule`; DTOs validados (`CreateServiceOrderDto`, `ServiceOrderQueryDto`, `OriginServiceOrderDto`, `CancelServiceOrderDto`) con filtros por paciente, estado, origen, texto y rango de fechas.
- [x] `GET /api/service-orders` paginado con `meta`, `GET /:id` con relaciones (paciente, cita, HCE, laboratorio, receta, ítems y recibos), `POST /` manual y auditoría transaccional.
- [x] Totales con `Prisma.Decimal`: subtotal por ítem (`unitPrice * quantity - discount`), descuento global, cobertura de seguro y `patientPayable/balance` redondeados a 2 decimales; estado `PAID` automático si el saldo es cero.
- [x] Precios derivados de `ServiceCatalogItem.price`, `Product.salePrice` y `LabExamType.price`; se permite precio/descripción manual cuando no hay referencia.
- [x] Cobertura de seguro calculada desde `PatientInsurance` vigente y el acuerdo activo con mayor `coveragePercent` de la clínica; admite override explícito.
- [x] Origen clínico: `POST /from-appointment/:id` (catálogo o ítems), `/from-lab-order/:id` (exámenes y precios), `/from-prescription/:id` (productos y cantidades); `source` correcto y vínculo a HCE.
- [x] Idempotencia por `appointmentId`/`labOrderId`/`prescriptionId`: si ya existe una orden se devuelve la existente (origen) o `409` (creación manual).
- [x] Cancelación `POST /:id/cancel` con motivo y permiso `service-orders:void`; bloquea órdenes `PAID`, con `paidAmount > 0` o recibos `ISSUED`; conserva historial y audita.
- [x] `ACCOUNTING` recibe `service-orders:void` en el seed.
- [x] Correlativo `OS-YYYY-NNNNNN` vía `DocumentSequenceService` dentro de la misma transacción de creación.
- [x] Serialización JSON global de `Prisma.Decimal` como string (`DecimalSerializerInterceptor`), evitando `{ s, e, d }` en respuestas y manteniendo compatibilidad con `formatCurrency`.
- [x] Validación de vínculos multi-sede en creación manual: cita, HCE, laboratorio y receta deben pertenecer a la clínica y al paciente.
- [x] Tests API: **71/71** en verde; nuevos casos de totales, seguro, cita, laboratorio, receta, idempotencia, vínculo cruzado y cancelación. Lint API sin errores (5 warnings preexistentes).

**Verificación E2E**

- [x] Orden manual `OS-2026-000001` con subtotal/descuento/saldo correctos y string decimal en la respuesta.
- [x] `from-appointment` genera `OS-2026-000002` con `source=APPOINTMENT`; segunda llamada devuelve la misma orden (`idempotent=True`).
- [x] Cancelación de orden pendiente → `CANCELLED`; orden pagada → `400`.
- [x] 10 creaciones concurrentes → 10 correlativos únicos (`OS-2026-000005`…`000014`), sin errores; datos de prueba eliminados.

**Siguiente**

- [x] F5: Recibos, vales y caja (emisión transaccional, anulación, arqueo) — ver registro de Fase 5.
### 2026-12-04 — Fase 5 (F5-01 a F5-05)

**Completado**

- [x] `ReceiptsModule` registrado en `AppModule`: `GET /api/receipts` paginado con filtros (estado, método, paciente, orden, fechas), `GET /:id`, `POST /` y `POST /:id/void`.
- [x] Emisión transaccional de recibos con correlativo `REC-YYYY-NNNNNN`, bloqueo por orden y por caja (`pg_advisory_xact_lock`), creación del `PaymentReceipt` y actualización de `paidAmount/balance/status` de la orden.
- [x] Validaciones: monto positivo y `<= balance`; paciente de la clínica; orden no cancelada; pago `MIXED` con desglose obligatorio y suma exacta; efectivo exige caja `OPEN` (explícita o autodetectada); cambio calculado sobre el efectivo real (total en `CASH`, porción `CASH` en `MIXED`).
- [x] Anulación de recibo con motivo y permiso `receipts:void`: `status=VOIDED`, recálculo de la orden y, si la caja original está cerrada, generación automática de `CashVoucher REFUND` en la caja abierta actual con secuencia `VAL`.
- [x] Vales de caja: `GET/POST /api/cash-sessions/:id/vouchers`, `POST /api/cash-sessions/vouchers/:voucherId/void`; tipos `INCOME/EXPENSE/REFUND`, validación de sesión `OPEN`, beneficiario/concepto obligatorios y auditoría.
- [x] Cierre/arqueo: `opening + recibos CASH + porción CASH de MIXED + pagos legacy CASH + vales INCOME - EXPENSE/REFUND`; diferencia contra el declarado; `expectedAmount` congelado en sesiones cerradas.
- [x] Reporte de caja con desglose por método (`CASH/QR/CARD/TRANSFER/INSURANCE/MIXED`), apertura de pagos `MIXED`, vales por tipo, pagos legacy y diferencias.
- [x] Apertura/cierre aceptan monto `0` (antes `@IsPositive` impedía abrir caja en cero).
- [x] Tests API: **87/87** en verde (recibos, cambio, MIXED, sobrepago, anulación con devolución, vales y arqueo). Lint API sin errores (4 warnings preexistentes).

**Verificación E2E**

- [x] Orden de `Bs. 1.500`: recibo efectivo `REC-…` por `Bs. 100` con cambio `Bs. 20` → orden `PARTIALLY_PAID` saldo `Bs. 1.400`.
- [x] Sobrepago rechazado (`400`) y desglose `MIXED` inconsistente rechazado (`400`).
- [x] Recibo mixto `QR + CASH` por el saldo restante → orden `PAID` saldo `0`; arqueo con vale de egreso: esperado `270`, diferencia `0`.
- [x] Reapertura de caja en `0`; anulación de ambos recibos desde caja cerrada → dos vales `REFUND` en la caja nueva y orden de vuelta a `PENDING_PAYMENT` con saldo total.
- [x] Doble anulación rechazada; listado de anulados con `meta`; arqueo cerrado conserva su esperado original. Datos de prueba eliminados.

**Siguiente**

- [x] F6: PDFs y almacenamiento de documentos (recibo, orden, vale, arqueo, recetas, lab y HCE) — ver registro de Fase 6.
### 2026-12-04 — Fase 6 (F6-01 a F6-05)

**Completado**

- [x] `PdfModule` global con `PdfService`: cabecera de clínica (marca, nombre legal, NIT, dirección, teléfono), pie no fiscal configurable, numeración de páginas, formatos A4 y ticket 80 mm.
- [x] Literal de importes en español (`amountInWords`) y formato `Bs. 1.500,00` con locale boliviano.
- [x] QR real con `qrcode` en cada documento, apuntando a la ruta web de verificación (`WEB_URL`).
- [x] PDFs comerciales: `GET /receipts/:id/pdf?format=a4|ticket80`, `/service-orders/:id/pdf`, `/cash-sessions/vouchers/:voucherId/pdf`, `/cash-sessions/:id/report/pdf`.
- [x] PDFs clínicos: `/prescriptions/:id/pdf` (con matrícula y firma), `/lab-orders/:id/pdf` (resultados y validación) y `/medical-records/:id/pdf` (signos vitales, CIE-10, tratamiento y firma).
- [x] Marca de agua `ANULADO`/`CANCELADA` y motivo cuando corresponde; los PDFs se envían con `Content-Type: application/pdf`, `Content-Disposition: attachment` y sin caché.
- [x] `StorageModule` con `StorageProvider`: `LocalDiskStorageProvider` (`STORAGE_LOCAL_PATH`) y `S3StorageProvider` (`@aws-sdk/client-s3`, bucket/región/credenciales/endpoint).
- [x] `POST /documents/upload` multipart con whitelist PDF/JPEG/PNG/WebP, límite `UPLOAD_MAX_MB`, sanitización de nombre y clave `${clinicId}/${patientId}/${uuid}.${ext}`.
- [x] `GET /documents/:id/download` autenticado y aislado por sede; archivo inexistente → `404`; borrado elimina también el objeto del almacenamiento.
- [x] Validación de entorno para `STORAGE_DRIVER` (`local|s3`) y `UPLOAD_MAX_MB`; `.env.example` ya contenía las variables.
- [x] `pdfkit` fijado en `0.15.0` y `@types/pdfkit` en `0.13.8` para mantener compatibilidad CommonJS con `fontkit` (la 0.21 usa ESM y rompía Jest/consumo CJS).
- [x] Los PDFs se responden con `res.send(buffer)` para evitar que `ClassSerializerInterceptor` intente serializar `StreamableFile`.
- [x] Tests API: **102/102** en verde (literal de montos, PDF de recibo A4/ticket, storage local, upload/download, MIME, tamaño y aislamiento). Lint API sin errores (4 warnings preexistentes).

**Verificación E2E**

- [x] Los 8 documentos generados responden `200`, `application/pdf` y cabecera `%PDF-` (recibo A4, recibo 80 mm, orden, vale, arqueo, receta, laboratorio e informe HCE).
- [x] Upload de PDF → clave aislada por clínica/paciente; descarga byte a byte idéntica.
- [x] MIME `text/plain` → `400`; usuario de otra clínica → `404`.
- [x] Documento descargado correctamente **tras reiniciar el proceso** de la API (persistencia en disco). Datos y archivos de prueba eliminados.

**Siguiente**

- [x] F7: UI de Cobros, Recibos y Caja (órdenes, recibos, vales, arqueo, impresión y bloqueo fiscal) — ver registro de Fase 7.
### 2026-12-04 — Fase 7 (F7-01 a F7-04)

**Completado**

- [x] Navegación: Sidebar con “Órdenes de Servicio”, “Recibos” y “Caja y Vales”; `/billing` redirige a `/service-orders`; se elimina la UI fiscal legacy.
- [x] `POST/PUT/pay/cancel` de `/api/billing` bloqueados con `403` cuando `ENABLE_LEGACY_BILLING_WRITES=false` (default en F7); `GET` histórico sigue disponible.
- [x] `/service-orders`: listado filtrable, creación manual con paciente y catálogo, detalle, descarga de PDF, cancelación y modal de cobro con efectivo/cambio, QR, tarjeta, transferencia, seguro y pago mixto.
- [x] `/receipts`: listado filtrable por estado/método/texto, detalle con desglose, impresión A4 y 80 mm, anulación con motivo y emisión de recibos directos.
- [x] `/cash-sessions`: apertura, cierre guiado, arqueo con desglose por método y vales, PDF de arqueo, vales de ingreso/egreso/devolución con emisión, anulación y PDF.
- [x] `/settings` incluye tarjeta “Clínica y comprobantes” (nombre legal, NIT, dirección, ciudad, teléfono, símbolo de moneda y pie legal) con carga/guardado real.
- [x] `/patients/[id]`: nueva pestaña “Documentos” con drag-and-drop, subida multipart, previsualización PDF/imagen, descarga autenticada y eliminación.
- [x] `/medical-records/[id]`: botón “Imprimir HCE” y botones de impresión por receta y por orden de laboratorio.
- [x] Flag `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING` resuelto en `lib/flags.ts`; la UI nueva no muestra textos fiscales SIN.
- [x] Tests: **104 API** y **10 Web** en verde. Web build compila y typecheckea; queda el `EPERM` conocido al copiar `standalone` en Windows. Lint sin errores (warnings preexistentes).

**Verificación E2E (navegador)**

- [x] Login real y Sidebar con las tres rutas nuevas.
- [x] Orden `OS-2026-000019` visible desde `/service-orders`; modal de cobro emitió `REC-2026-000006` en efectivo con cambio.
- [x] Orden actualizada a pagada y sin acciones de cobro/cancelación.
- [x] `/receipts` muestra el recibo con PDF A4/80 mm y anulación disponible.
- [x] `/cash-sessions` muestra arqueo: apertura `Bs 50,00`, esperado `Bs 1.550,00`, diferencia `Bs 0,00`, un recibo y sin vales.
- [x] `/settings` carga y muestra la configuración de la clínica; `/patients/[id]` muestra la pestaña Documentos con drag-and-drop y subida.
- [x] Sin errores de consola en las rutas verificadas. Datos de prueba eliminados.

**Siguiente**

- [x] F8: SDD-03 — esquema contable, plan de cuentas Bolivia y períodos fiscales — ver registro de Fase 8.
### 2026-12-04 — Fase 8 (F8-01 a F8-04)

**Completado**

- [x] Migración `20261204143203_sdd03_accounting` aplicada con enums contables (`AccountType`, `NormalBalance`, `FiscalPeriodStatus`, `VoucherCategory`, `JournalEntryStatus`, `JournalSourceType`, `AccountingEventCode`, `ReceivablePayableStatus`).
- [x] Modelos `Account`, `FiscalYear`, `FiscalPeriod`, `CostCenter`, `JournalEntry`, `JournalEntryLine`, `AccountingMapping`, `BankAccount`, `BankReconciliation`, `AccountsReceivable` y `AccountsPayable`; relaciones inversas en clínica, usuario, paciente, proveedor, aseguradora y orden de servicio.
- [x] `PaymentReceipt.journalEntryId` y `CashVoucher.journalEntryId` ahora tienen relación 1-a-1 con `JournalEntry`.
- [x] `seedAccounting` en `packages/database/src/accounting-seed.ts` (reexportado para el seed): **65 cuentas** jerárquicas 1–6, **4 centros de costo** (`CC-MED`, `CC-FARM`, `CC-LAB`, `CC-ADM`), **gestión 2026 + 12 períodos** y **11 mapeos** por evento.
- [x] Seed ejecutado dos veces sin duplicar datos; permisos `accounting:read/write/close/export` ya asignados a los roles correspondientes.
- [x] API `/api/accounting`:
  - `GET /accounts` árbol jerárquico o plano con filtros.
  - `POST /accounts`, `PUT /accounts/:id`, `POST /accounts/seed-default`.
  - `GET/POST /cost-centers`.
  - `GET /mappings`, `PUT /mappings/:eventCode`.
  - `GET/POST /fiscal-years` (crea 12 períodos).
  - `POST /periods/:id/close`, `POST /periods/:id/reopen` (reapertura restringida a `SUPER_ADMIN`/`ACCOUNTING`).
- [x] Validaciones: jerarquía y código de subcuenta, tipo heredado, cuentas de sistema protegidas, cuentas con hijos sin movimientos directos, mapeos solo a cuentas de movimiento y períodos cerrados/bloqueados.
- [x] Auditoría en creación/edición de cuentas, centros, mapeos, gestión y cierre/reapertura de períodos.
- [x] Tests API: **114/114** en verde (10 nuevos de contabilidad). Lint sin errores (4 warnings preexistentes).

**Verificación E2E**

- [x] `GET /accounting/accounts` devuelve 6 raíces y 65 cuentas; subcuenta nueva con nivel 4 y código duplicado rechazado con `409`.
- [x] Centros de costo base `4`; mapeos base `11`; `PUT /mappings/RECEIPT_CASH` responde correctamente.
- [x] Gestión 2026 con 12 períodos abiertos; gestión 2027 creada con 12 períodos, cierre y reapertura auditados.
- [x] Usuario de recepción recibe `403` en `/accounting/accounts`. Datos de prueba eliminados; queda solo el seed base.

**Siguiente**

- [x] F9: SDD-03 — motor de partida doble, asientos `CI/CE/CT`, reversión y automatización desde recibos/caja/inventario — ver registro de Fase 9.
### 2026-12-04 — Fase 9 (F9-01 a F9-06)

**Completado**

- [x] `JournalEntriesModule` dentro de `AccountingModule`: `GET/POST/PUT/DELETE /accounting/journal-entries`, `GET /:id`, `POST /:id/post` y `POST /:id/reverse`.
- [x] Validaciones contables estrictas: mínimo dos líneas, una sola naturaleza por línea, importes no negativos, `Σ Debe = Σ Haber`, total mayor a cero, cuentas de la sede con `allowMovements`, centros de costo válidos y período fiscal `OPEN` que contenga la fecha.
- [x] Secuencias por categoría: `CI-YYYY-NNNNNN` (ingreso), `CE-YYYY-NNNNNN` (egreso) y `CT-YYYY-NNNNNN` (traspaso), generadas dentro de la transacción.
- [x] Inmutabilidad: solo `DRAFT` puede editarse/eliminarse; `POSTED` y `REVERSED` protegidos.
- [x] Reversión: contra-asiento `CT` con líneas invertidas, bloqueo por asiento, enlace `reversedEntryId`, original en `REVERSED` y auditoría; no se permite revertir dos veces.
- [x] `AccountingPostingService.postAutomaticEntry(tx, clinicId, actorId, eventCode, payload)` con resolución por `AccountingMapping`, override por líneas/cuentas, asientos multi-línea y idempotencia por `sourceType + sourceId`. Listo para integrarse en F10.
- [x] CxC: `GET/POST /accounting/receivables`, `POST /:id/pay`; estados `OPEN/PARTIAL/PAID/OVERDUE`, pago parcial, sobrepago rechazado y bloqueo por fila.
- [x] CxP: `GET/POST /accounting/payables`, `POST /:id/pay` con las mismas reglas.
- [x] Bancos: `GET/POST /accounting/bank-accounts`, `GET /:id/reconciliations`, `POST /:id/reconcile`; cuenta contable de activo con movimientos, diferencia exacta extracto/libro y auditoría.
- [x] Tests API: **129/129** en verde (25 de contabilidad: invariantes, asientos, posting, CxC/CxP y bancos). Lint sin errores (4 warnings preexistentes).

**Verificación E2E**

- [x] Asiento descuadrado y línea con cuenta padre → `400`.
- [x] Asiento balanceado `CT` en borrador → contabilizado; edición de `POSTED` → `400`.
- [x] Reversión genera contra-asiento con Debe/Haber invertidos y enlace al original `REVERSED`.
- [x] Borrador eliminable; asiento contabilizado no eliminable.
- [x] CxC `500`: pago `200` → `PARTIAL` saldo `300`; sobrepago `400` → `400`; pago `300` → `PAID`.
- [x] CxP con pago parcial; conciliación bancaria `1000` vs `1080` → diferencia `80`.
- [x] Datos de prueba eliminados; el plan de cuentas/seed queda intacto.

**Siguiente**

- [x] F10: SDD-03 — integración contable automática desde recibos, caja, inventario y CxC/CxP — ver registro de Fase 10.
### 2026-12-04 — Fase 10 (F10-01 a F10-04)

**Completado**

- [x] Migración `20261204145556_sdd03_accounting_events`: nuevos `AccountingEventCode` `CASH_VOUCHER_REFUND`, `RECEIVABLE_PAYMENT_CASH/BANK` y `PAYABLE_PAYMENT_CASH/BANK`; seed contable ampliado a **16 mapeos** (idempotente).
- [x] `AccountingPostingService` reforzado: inyección de `ConfigService`/`Logger`, soporte de las nuevas categorías y `reverseAutomaticEntry(tx, clinicId, actorId, entryId)` reutilizable por los módulos de negocio.
- [x] Política de mapeo faltante: en `production` se lanza error y se revierte la transacción; en desarrollo se registra warning y se omite el asiento. El asiento nunca se genera descuadrado.
- [x] **Recibos → contabilidad:** al emitir se crea asiento dentro de la misma transacción (`CASH`/`CARD`/`QR`/`TRANSFER`/`INSURANCE`), una línea Debe por método y Haber a ingresos; se guarda `PaymentReceipt.journalEntryId`. La anulación genera contra-asiento `CT` y deja el original `REVERSED`.
- [x] **Seguros:** recibo con método `INSURANCE` crea `AccountsReceivable` `CXC-<receiptNumber>` para la aseguradora activa del paciente, además de su asiento.
- [x] **Caja → contabilidad:** vales `INCOME` (`CI`), `EXPENSE` (`CE`) y `REFUND` (`CE` con evento `CASH_VOUCHER_REFUND`), enlace `CashVoucher.journalEntryId` y reversión al anular. Cierre de caja con diferencia distinta de cero genera `CASH_SHORTAGE`/`CASH_OVERAGE` por el valor absoluto; diferencia cero no genera asiento.
- [x] **Inventario → contabilidad:** `IN` (compra), `OUT` (consumo/costo), `ADJUSTMENT_IN/OUT` (ganancia/pérdida) usando `Product.purchasePrice` como costo; `ADJUSTMENT` calcula la cantidad por diferencia real de stock. Movimientos sin costo de compra se omiten con warning.
- [x] **CxC/CxP → contabilidad:** `PayReceivableDto`/`PayPayableDto` aceptan `method` (default `CASH`); los pagos generan `RECEIVABLE_PAYMENT_CASH/BANK` y `PAYABLE_PAYMENT_CASH/BANK` con `sourceType/sourceId` único por pago (`<id>:<paidAt>`), dentro de la transacción y con idempotencia.
- [x] Wiring: `ReceiptsModule`, `CashSessionsModule` e `InventoryModule` importan `AccountingModule`; `ReceivablesModule`/`PayablesModule` reciben `AccountingPostingService`.
- [x] DTO de movimientos: `type` ahora validado con `@IsEnum(InventoryMovementType)`.
- [x] Tests API: **130/130** en verde (nuevos casos de posting, política de mapeo y constructores actualizados). Build API + database OK. Lint API sin errores (4 warnings preexistentes); lint web sin errores.

**Verificación E2E**

- [x] Recibo `CASH` 100 → `CI-2026-000002` `POSTED`, enlazado al recibo; anulación → contra-asiento `CT-2026-000009` y original `REVERSED`.
- [x] Vale `EXPENSE` 20 → `CE-2026-000002`; anulación genera contra-asiento y no deja saldo contable.
- [x] Movimiento `OUT` de 2 unidades a costo 10 → asiento `CT-2026-000011` por `20`.
- [x] CxC 300 con pago `CASH` 100 → asiento `RECEIVABLE_PAYMENT`; CxP 200 con pago `TRANSFER` 50 → asiento `PAYABLE_PAYMENT` (banco).
- [x] Recibo `INSURANCE` 90 → asiento y `CxC` de aseguradora `CXC-<recibo>`.
- [x] Cierre de caja con faltante 10 → asiento `CT-2026-000012` por `10`.
- [x] Datos de prueba eliminados; quedan 0 asientos y 0 documentos de prueba en la base.

**Notas**

- `next build` sigue fallando en Windows al copiar `standalone` por `EPERM` en symlinks (limitación preexistente del host, no del código); compilación y typecheck completan.
- **Siguiente:** F11 — libros, estados financieros y UI contable.

### 2026-12-04 — Fase 11 (F11-01 a F11-04)

**Completado**

- [x] **Reportes JSON:** `GET /accounting/reports/general-ledger`, `/trial-balance`, `/income-statement`, `/balance-sheet` y `/summary`; filtros por fecha, cuenta, centro de costo y fecha de corte, con RBAC `accounting:read`.
- [x] **Libro Mayor:** saldo anterior, movimientos cronológicos, saldo acumulado por cuenta, totales Debe/Haber y saldo final; valida que la cuenta permita movimientos.
- [x] **Balance de Sumas y Saldos:** agregación por cuenta, saldos deudores/acreedores, totales, indicador `balanced` y árbol jerárquico de saldos (`tree`).
- [x] **Estado de Resultados:** secciones Ingresos/Costos/Gastos, resultado bruto y neto, filtro por centro de costo.
- [x] **Balance General:** saldos por tipo con manejo de contra-cuentas (activo con saldo acreedor), resultado del período y verificación `Activo = Pasivo + Patrimonio + Resultado`.
- [x] **Resumen contable:** KPIs de ingresos, costos/gastos, resultado, caja, bancos, CxC/CxP pendientes y vencidas, más períodos fiscales y estado de ecuación.
- [x] **Exportación real:** `GET /accounting/reports/export?type=&format=pdf|xlsx` con `pdfkit`/`exceljs`, encabezado de clínica, mismas cifras que JSON y `Content-Disposition`; permiso `accounting:export`.
- [x] **Comprobante de asiento:** `GET /accounting/journal-entries/:id/pdf` con detalle de líneas, totales, estado y marcas de agua `BORRADOR`/`REVERTIDO`.
- [x] **UI `/accounting`:** ítem “Contabilidad” en el sidebar (SUPER_ADMIN/ADMIN/ACCOUNTING) y tabs: Resumen y períodos, Libro Diario, Libro Mayor, Plan y mapeo, Estados financieros, CxC/CxP/Bancos.
- [x] **Libro Diario UI:** filtros, badges CI/CE/CT y estados, detalle, PDF, contabilizar, eliminar borrador, reversión con motivo y editor dinámico con totalizador vivo y bloqueo si está descuadrado.
- [x] **Estados financieros UI:** sub-vistas Sumas y Saldos, Resultados y Balance General, indicadores de cuadre, filtro por centro de costo y botones PDF/Excel.
- [x] **Plan y mapeo UI:** árbol expandible, creación de cuentas raíz/subcuentas, centros de costo y edición de `AccountingMapping` por evento.
- [x] **Finanzas UI:** listado y cobro/pago de CxC/CxP, creación de documentos, cuentas bancarias y conciliación con diferencia.
- [x] **Tests API:** **139/139** en verde (6 de reportes contables y 3 de exportación). Build API + database OK. Lint API sin errores (4 warnings preexistentes); lint web sin errores (2 warnings preexistentes); typecheck web OK.

**Verificación E2E**

- [x] Asientos manuales CI 1.000, CE 200 y CT inventario/CxP 300 → Balance de Sumas y Saldos cuadrado por `1.500`.
- [x] Estado de Resultados: ingresos `1.000`, gastos `200`, resultado neto `800`.
- [x] Balance General: activo `1.100` = pasivo `300` + patrimonio `0` + resultado `800`; `balanced=true`.
- [x] Libro Mayor de Caja: saldo final `800` consistente con saldo anterior + Debe − Haber.
- [x] Resumen: caja `800`, bancos `0`, 12 períodos fiscales detectados.
- [x] Export PDF (`%PDF`) y XLSX (`PK`, `spreadsheetml`) válidos; PDF de comprobante de asiento válido.
- [x] Datos de prueba eliminados; quedan 0 asientos en la base.

**Notas**

- `next build` mantiene el fallo de `EPERM` al copiar `standalone` en Windows; el typecheck completo de la web pasa y el lint no reporta errores.
- **Siguiente:** F12 — DevOps y despliegue determinista (Dockerfiles, scripts sin dotenv, smoke de contenedores).

### 2026-12-04 — Fase 12 (F12-01 a F12-04)

**Completado**

- [x] **Scripts desacoplados de `.env`:** `@poli-erp/api` usa `nest build` / `node dist/main`; `@poli-erp/web` usa `next build` / `next start -H 0.0.0.0 -p 3000`; `dotenv-cli` queda solo en `dev`, `test`, `test:e2e`, `build:local`, `start:local` y variantes locales de base de datos.
- [x] **CI de base de datos:** `migrate:deploy:ci`, `generate:ci` y `seed:prod` sin `dotenv-cli`; scripts raíz equivalents.
- [x] **Bootstrap NestJS verificado:** escucha en `0.0.0.0`, `enableShutdownHooks()`, CORS multi-origen y `/api/health` público con chequeo real de PostgreSQL.
- [x] **Seed de producción:** `NODE_ENV=production` crea únicamente el `SUPER_ADMIN` definido por `SUPER_ADMIN_*`; omite usuarios demo y no imprime contraseñas. Falla explícitamente si faltan credenciales.
- [x] **`.dockerignore`** raíz para excluir `node_modules`, `dist`, `.next`, `.env`, uploads, logs y archivos temporales.
- [x] **`apps/api/Dockerfile`** multi-stage Node 22 Alpine: pnpm 9.15.4, openssl, Prisma generate secuencial, build de database/shared/api, usuario `node`, volumen `/app/uploads`, healthcheck y entrypoint con `prisma migrate deploy`.
- [x] **`apps/web/Dockerfile`** multi-stage: build de shared/web con `NEXT_PUBLIC_API_URL` como build-arg, output standalone, static/public, usuario `node` y healthcheck en `/login`.
- [x] **Nixpacks actualizado:** `openssl`/`wget`, comandos sin `dotenv-cli`, API con migraciones y `node apps/api/dist/main.js`, Web con `next start` en `0.0.0.0`.
- [x] **Docker Compose local completo:** PostgreSQL 15, API con migraciones/volumen y Web; variables de producción y healthchecks encadenados.
- [x] **Documentación:** `docs/DEPLOY_DOKPLOY.md` con arquitectura, variables, build, seed, backups, Nixpacks y checklist; README actualizado.
- [x] Build local de scripts sin `.env`: `pnpm --filter @poli-erp/api build` y `pnpm --filter @poli-erp/database build` OK.

**Verificación E2E con Docker**

- [x] `docker build -f apps/api/Dockerfile .` → imagen creada y contenedor arranca.
- [x] `docker build --build-arg NEXT_PUBLIC_API_URL=... -f apps/web/Dockerfile .` → compilación Next completa y contenedor `healthy`.
- [x] API sobre base **vacía** `poli_erp_smoke`: aplica las 6 migraciones y arranca en `0.0.0.0:3001`.
- [x] `/api/health` → `200` con `database: "up"`.
- [x] `seed:prod` → clínica, 65 cuentas, 4 centros, 12 períodos, 16 mapeos; solo Super Admin desde variables; exit `0`.
- [x] Login con el admin de producción → token válido.
- [x] CORS preflight desde `http://localhost:3000` → `204` con `Access-Control-Allow-Origin` correcto.
- [x] Socket.IO handshake por polling → `0{"sid":...}`.
- [x] `/login` servido por el contenedor Web → `200`.
- [x] Subida de documento PDF → `200`; descarga → `68` bytes; **reinicio del contenedor API** y descarga nuevamente → `200`, mismo tamaño (volumen persistente).
- [x] Contenedores, base temporal, volumen temporal e imágenes de prueba eliminados.

**Notas**

- El build de Next dentro de Docker Linux completa `standalone`; el `EPERM` de symlinks es exclusivo del host Windows.
- **Siguiente:** F13 — QA, seguridad y performance (E2E críticos, auditoría IDOR/rate limiting, consultas e índices, documentación final).

### 2026-12-04 — Fase 13 (F13-01 a F13-04)

**Completado**

- [x] **E2E críticos con Supertest:** `critical-flow.e2e-spec.ts` cubre paciente → cita → check-in → cola → HCE → firma → receta → laboratorio/resultados → cierre de cola → orden de servicio → recibo → caja → asiento contable.
- [x] **RBAC e IDOR E2E:** recepción recibe `403` en usuarios/inventario/contabilidad; dos clínicas no pueden leer pacientes, documentos ni historias clínicas ajenas (`404`).
- [x] **Seguridad E2E:** health público, cabeceras Helmet, JWT inválido `401`, CORS con credenciales y bloqueo `429` por intentos abusivos de login.
- [x] **Bugs corregidos por QA:**
  - `POST /queue/:id/complete` exigía `status` innecesario; el DTO ahora lo marca opcional y valida el estado en el servicio.
  - `GET /medical-records/patient/:patientId` ahora valida pertenencia del paciente a la clínica y responde `404` en acceso cruzado.
- [x] **Dependencias:** Next.js `15.5.29`, React `19.3.1`, Vitest/Vite actualizados y overrides de seguridad para 20+ paquetes transitivos.
- [x] **`pnpm audit --prod`:** **0 críticas, 0 altas**; `pnpm audit` completo también en **0 críticas/0 altas** (18 moderadas y 2 bajas residuales documentadas).
- [x] **Performance:** `EXPLAIN (ANALYZE, BUFFERS)` de 8 consultas calientes; índices confirmados, tiempos < 0.1 ms en dataset local; revisión de N+1 en reportes, cola e inventario.
- [x] **Documentación:** `docs/SECURITY_AUDIT.md`, `docs/PERFORMANCE.md`, `docs/MIGRATIONS.md`, `docs/ROLES.md`, `CHANGELOG.md` y README actualizado.
- [x] **Gate de calidad:** `pnpm build`, `pnpm lint` y `pnpm test` pasan sin errores. Next local ya no intenta `standalone` en Windows; Docker/Linux sí lo genera.
- [x] **Docker post-actualización:** imágenes API y Web construidas, Web Next 15 arranca y `/login` responde `200`; API sobre base vacía aplica migraciones, `/api/health` → `200` y Swagger deshabilitado → `404`.

**Verificación**

- [x] API: **139/139** tests unitarios.
- [x] Web: **10/10** tests Vitest.
- [x] E2E: **13/13** (auth + flujo crítico + seguridad).
- [x] `pnpm audit --prod`: 0 high/critical.
- [x] Docker images: `poli-erp-api` y `poli-erp-web` build OK; smoke de arranque OK.

**Notas**

- Next.js 15 muestra aviso de deprecación de `next lint`; migrar a ESLint CLI queda para una fase de mantenimiento.
- Las 8 moderadas de producción corresponden a avisos de Nest 11 / `qs` / `file-type` / `uuid`; no hay exploit directo identificado en los flujos actuales.
- **Siguiente:** F14 — despliegue en Dokploy (infraestructura, backups, TLS, seed inicial y smoke en VPS).

### 2026-12-04 — Fase 14 (F14-01 a F14-04)

**Completado (artefactos y verificación local)**

- [x] **Plantilla de producción:** `.env.production.example` con API, Web, PostgreSQL, JWT, seed, storage, rate limiting y variables de smoke.
- [x] **Backups:** `scripts/backup-postgres.sh` con formato custom, permisos restrictivos, retención configurable y subida opcional a S3/B2 vía `aws` o `rclone`.
- [x] **Restauración:** `scripts/restore-postgres.sh` con confirmación explícita (`CONFIRM_RESTORE=yes`), `--clean`, `--if-exists` y `--exit-on-error`.
- [x] **Smoke de producción:** `scripts/smoke-prod.mjs` verifica health, Web `/login`, Swagger oculto, handshake Socket.IO, login, `/auth/me`, PDF de recibo y upload/download de documento.
- [x] **Runbooks:** `docs/GO_LIVE_CHECKLIST.md`, `docs/OPERATIONS.md` y `docs/DEPLOY_DOKPLOY.md` ampliado con backups, monitoreo, alertas, rollback y comandos de smoke.
- [x] **Seed idempotente probado en base vacía:** migraciones aplicadas; dos ejecuciones consecutivas de `seed:prod` dejan exactamente `1` clínica, `1` usuario, `65` cuentas, `16` mapeos, `12` períodos y `10` códigos CIE-10.
- [x] **Backup/restore probado end-to-end en PostgreSQL 15 Docker:** dump generado, base destino recreada, fila de prueba restaurada correctamente.
- [x] **Smoke local tipo producción:** API + Web arrancados con variables reales; `6/6` comprobaciones OK (health, login, `/auth/me`, Socket.IO, upload y descarga).
- [x] **Documentación actualizada:** README con scripts, documentación operativa, smoke y plantilla de entorno.

**Pendiente de ejecución en el VPS (requiere accesos a Dokploy)**

- [ ] Crear PostgreSQL 15/16 con volumen, red privada y backups automáticos.
- [ ] Crear servicios API/Web con Dockerfile, dominios TLS y variables reales.
- [ ] Verificar `wss://` a través de Traefik y persistencia del volumen `/app/uploads`.
- [ ] Ejecutar `seed:prod` una vez y `scripts/smoke-prod.mjs` contra los dominios finales.
- [ ] Configurar monitoreo/alertas y probar restauración real de backup.
- [ ] Completar y firmar `docs/GO_LIVE_CHECKLIST.md`.

**Notas**

- Todo el stack quedó listo para desplegar; la única dependencia externa es el acceso al VPS/Dokploy y los dominios definitivos.





