# SDD-00 — Plan Maestro, Instalación de Skills y Decisiones de Arquitectura (Poli-ERP Bolivia)

> **Metodología:** Spec-Driven Development (SDD)  
> **Base de auditoría:** [`SYSTEM_CONTEXT_BRIEF.md`](../SYSTEM_CONTEXT_BRIEF.md) · [`SPECS.md`](../SPECS.md)  
> **Jurisdicción operativa:** Bolivia (Moneda base `BOB` / `Bs.`, sin emisión fiscal SIN en esta fase)  
> **Objetivo:** Planificar la estabilización, complementación documental (recibos, órdenes de servicio, comprobantes), módulo contable profesional y despliegue robusto en VPS con Dokploy.

---

## 1. Índice de Especificaciones SDD

| ID | Archivo | Alcance | Prioridad | Dependencias |
| :--- | :--- | :--- | :--- | :--- |
| **SDD-00** | [`00-roadmap-and-skills.md`](./00-roadmap-and-skills.md) | Instalación de skills, ADRs, librerías propuestas y orden de ejecución | P0 | — |
| **SDD-01** | [`01-hardening-and-core-fixes.md`](./01-hardening-and-core-fixes.md) | Seguridad RBAC, corrección de bugs críticos, aislamiento multi-sede, refactoring UI/Estado y calidad | P0 | SDD-00 |
| **SDD-02** | [`02-documents-receipts-and-vouchers.md`](./02-documents-receipts-and-vouchers.md) | Facturación SIN latente (`feature flag`), Órdenes de Servicio, Recibos/Comprobantes de Pago, PDFs y subida de documentos | P1 | SDD-01 |
| **SDD-03** | [`03-accounting-module.md`](./03-accounting-module.md) | Módulo Contable completo (Plan de Cuentas Bolivia, Partida Doble, Libros, CxC/CxP, Bancos, Estados Financieros) | P1 | SDD-01, SDD-02 |
| **SDD-04** | [`04-devops-dokploy-vps.md`](./04-devops-dokploy-vps.md) | Dockerfiles / Nixpacks para Dokploy, variables de entorno, migraciones, backups y verificación en VPS | P0 / P2 | SDD-01 |

---

## 2. Instalación y Uso de Skills (`opencode`)

Antes de iniciar la ejecución de cualquiera de las especificaciones `SDD-01` a `SDD-04`, el entorno del agente debe contar con las siguientes **5 skills oficiales**.

### 2.1 Comandos de instalación

Ejecutar desde la raíz del monorepo (`poli-erp/`):

```bash
npx skills add Kadajett/agent-nestjs-skills --skill nestjs-best-practices -a opencode
npx skills add vercel-labs/next-skills --skill next-best-practices -a opencode
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices -a opencode
npx skills add vercel-labs/agent-skills --skill web-design-guidelines -a opencode
npx skills add vercel/turborepo --skill turborepo -a opencode
```

### 2.2 Verificación de instalación

```bash
# Verificar que las skills quedaron registradas para opencode en el proyecto o perfil global
npx skills list -a opencode
```

### 2.3 Matriz de aplicación obligatoria de Skills por capa

| Skill | Cuándo debe consultarla el agente | Módulos / Tareas asociadas |
| :--- | :--- | :--- |
| `nestjs-best-practices` | Diseño de guards globales, interceptors, transacciones Prisma, módulos desacoplados, DTOs y testing | `apps/api/**` (`SDD-01`, `SDD-02`, `SDD-03`) |
| `next-best-practices` | App Router, Server vs Client Components, Route Handlers BFF, Middleware, `output: 'standalone'` y caching | `apps/web/src/app/**`, `middleware.ts`, `next.config.mjs` (`SDD-01`, `SDD-04`) |
| `vercel-react-best-practices` | Eliminación de waterfalls, estado derivado, memoización, hooks y gestión de re-renders en tablas/formularios | `apps/web/src/app/(dashboard)/**`, `hooks/**` (`SDD-01`, `SDD-02`, `SDD-03`) |
| `web-design-guidelines` | Accesibilidad (WCAG), jerarquía visual, formularios clínicos/contables, estados vacíos/error y responsividad | `apps/web/src/components/ui/**` y nuevas pantallas (`SDD-01`, `SDD-02`, `SDD-03`) |
| `turborepo` | Pipelines de build, `dependsOn`, caché remoto/local, scripts de paquetes internos (`@poli-erp/database`, `@poli-erp/shared`) | `turbo.json`, `package.json`, Docker/Nixpacks (`SDD-01`, `SDD-04`) |

---

## 3. Decisiones de Arquitectura (ADRs)

### ADR-001: Facturación Fiscal SIN en estado latente (Feature Flag)
- **Contexto:** En Bolivia, la emisión de facturas fiscales válidas ante el **SIN (Servicio de Impuestos Nacionales / SIAT)** requiere trámites, autorización de dosificación/modalidad, firma digital y homologación normativa que están fuera del alcance actual.
- **Decisión:**
  1. **No eliminar** los modelos Prisma `Billing`, `BillingItem`, `Payment`, ni `BillingModule` (`apps/api/src/modules/billing/`), manteniendo compatibilidad con datos y relaciones existentes.
  2. Introducir la bandera de entorno `ENABLE_FISCAL_INVOICING=false` (backend) y `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false` (frontend).
  3. Mientras la bandera sea `false`:
     - Las rutas `/api/billing` permanecen operativas solo a nivel interno si un módulo legacy las consulta, o marcadas como `deprecated`/`internal` en Swagger, sin exponer terminología de "Factura Fiscal" al usuario final.
     - En la UI, la sección se orienta íntegramente a **Órdenes de Servicio, Recibos y Caja** (`/receipts`, `/service-orders`, `/cash-sessions`), manteniendo `/billing` como redirección o vista unificada de **Cobros y Recibos** sin leyendas fiscales del SIN.
     - Todos los documentos impresos llevarán la leyenda configurable: `"DOCUMENTO DE CONTROL INTERNO — NO VÁLIDO PARA CRÉDITO FISCAL"`.

### ADR-002: Localización Bolivia (`BOB` / `es-BO`)
- **Contexto:** El código actual (`apps/web/src/lib/format.ts`) tiene hardcodeado `es-DO` y moneda `DOP`, mientras que la operación real es en Bolivia.
- **Decisión:** Agregar configuración de moneda y zona horaria en el modelo `Clinic` (`currency` default `'BOB'`, `currencySymbol` default `'Bs.'`, `locale` default `'es-BO'`, `timezone` default `'America/La_Paz'`, `nit` opcional) y parametrizar `formatCurrency()` en el frontend. Incluir `QR` (`QR_SIMPLE`) como método de pago de primera clase en Bolivia.

### ADR-003: Contabilidad de Partida Doble Integrada por Eventos/Servicios
- **Contexto:** No existe módulo contable en el código actual.
- **Decisión:** Crear `AccountingModule` en `apps/api/src/modules/accounting/` con partida doble estricta (`Debit == Credit`), `Decimal(14,2)`, períodos contables cerrables, Plan de Cuentas jerárquico boliviano y generación automática de asientos contables desde **Recibos de Pago**, **Cierres de Caja**, **Movimientos de Inventario** y **Cuentas por Cobrar/Pagar**.

### ADR-004: Stack de Librerías Recomendado (Mejoras de Robustez y Agilidad)
Se recomienda incorporar/depurar las siguientes dependencias antes o durante `SDD-01`–`SDD-03`:

| Acción | Paquete | Workspace | Justificación |
| :--- | :--- | :--- | :--- |
| **Eliminar** | `next-auth` | `apps/web` | Dependencia muerta sin uso que confunde el modelo de autenticación. |
| **Ajustar** | `@types/express` (`^4.17.21`) | `apps/api` | Alinear tipos con Express 4 usado por NestJS 10 (evita incompatibilidades con `^5.0.0`). |
| **Agregar** | `@tanstack/react-query` (`^5.x`) | `apps/web` | Elimina `useEffect` manuales repetitivos, unifica estados loading/error y habilita invalidación de caché coherente. |
| **Agregar** | `zod` + `react-hook-form` + `@hookform/resolvers` | `apps/web` | Validación declarativa de formularios complejos (HCE, recibos, asientos contables). |
| **Agregar** | `socket.io-client` (`^4.8.x`) | `apps/web` | Conectar Cola OPD al gateway `/queue` existente reemplazando polling ciego cada 5s (manteniendo fallback). |
| **Agregar** | `pdfkit` + `@types/pdfkit` | `apps/api` | Generación determinista de PDFs en servidor (Recibos A4/80mm, Órdenes de Servicio, Recetas QR, Libros Contables). |
| **Agregar** | `exceljs` | `apps/api` | Exportación real a `.xlsx` para reportes operativos, inventario y libros/balances contables. |
| **Agregar** | `qrcode` + `@types/qrcode` | `apps/api` | Generación de códigos QR reales en PDFs de recetas médicas y verificación interna de recibos. |
| **Agregar** | `eslint` + configs Next/Nest + `husky` *(opcional)* | Root / Apps | Reemplazar los scripts dummy `"lint": "echo ..."` por linting real en CI/build. |
| **Opcional** | `@aws-sdk/client-s3` *(o almacenamiento local persistente)* | `apps/api` | Soporte dual: disco local montado en volumen Docker (`/app/uploads`) por defecto en VPS + S3 opcional. |

### ADR-005: Despliegue Determinista en Dokploy (VPS)
- **Contexto:** El despliegue previo falló buscando `entrypoint.sh` y los scripts actuales mezclan `output: 'standalone'` con `next start` y `dotenv -e ../../.env`.
- **Decisión:** Proveer **Dockerfiles multi-stage** para `api` y `web` como método principal en Dokploy (y corregir `nixpacks.api.toml` / `nixpacks.web.toml` como respaldo), haciendo público `/api/health`, desacoplando la ejecución en producción de archivos `.env` en disco y documentando la configuración exacta de Traefik/WebSockets/Backups en VPS.

---

## 4. Plan de Ejecución por Fases (Roadmap)

```text
Fase 0 (Setup):
  └─ Instalar 5 skills (-a opencode) + limpiar polierp-api-*.log.txt + configurar ESLint y deps base

Fase 1 (SDD-01 — Estabilización y Hardening):
  ├─ Activar PermissionsGuard + RolesGuard globales + @Public() en /health
  ├─ Corregir fugas multi-tenant (Documents, Prescriptions), PasswordResetToken y AuditService
  ├─ Corregir bugs de lógica (Patients sortBy, LabOrders results, Appointments overlap/checkIn, Inventory $transaction)
  ├─ Optimizar JwtStrategy (cache permisos) y ReportsService (eliminar N+1)
  └─ Estandarizar Frontend (components/ui, React Query, Socket.IO en /queue, fixes de contrato API, moneda BOB)

Fase 2 (SDD-02 — Documentación Comercial y Clínica sin SIN):
  ├─ Feature flag ENABLE_FISCAL_INVOICING=false (Billing latente)
  ├─ Modelos y APIs de ServiceOrder, PaymentReceipt, CashVoucher, DocumentSequence
  ├─ Motor PDF (pdfkit + qrcode) para recibos 80mm/A4, órdenes de servicio, recetas y órdenes de lab
  └─ Subida real de archivos en DocumentsModule (volumen persistente / S3)

Fase 3 (SDD-03 — Módulo Contable Profesional):
  ├─ Esquema Prisma contable + Seed Plan de Cuentas Bolivia + Períodos Fiscales + Centros de Costo
  ├─ Motor de Asientos (Partida Doble CI/CE/CT) + Reversiones + Cierre de período
  ├─ Integración contable automática (Recibos, Arqueo de Caja, Inventario/Costo, CxC/CxP)
  └─ Reportes Contables (Diario, Mayor, Sumas y Saldos, EERR, Balance General, Conciliación) en UI + PDF/Excel

Fase 4 (SDD-04 — Despliegue VPS con Dokploy):
  ├─ Dockerfiles multi-stage + .dockerignore + fix scripts prod sin dotenv-cli obligatorio
  ├─ Pruebas de build local + simulación de contenedores
  └─ Despliegue en Dokploy (Postgres + API + Web + Volumen uploads + Backups automáticos + Smoke tests)
```

---

## 5. Criterios de Aceptación Globales del Proyecto

1. **Seguridad:** Ningún endpoint privado es accesible sin JWT válido ni sin el permiso RBAC correspondiente; `0` fugas entre sedes (`clinicId`).
2. **Integridad financiera y clínica:** Todas las numeraciones correlativas (`OS`, `REC`, `CI/CE/CT`) y ajustes de stock/saldos operan dentro de `$transaction`; todo asiento contable publicado cumple $\sum \text{Debe} = \sum \text{Haber}$.
3. **Alineación normativa Bolivia:** La aplicación no emite documentos etiquetados como "Factura válida para crédito fiscal SIN" mientras `ENABLE_FISCAL_INVOICING=false`; toda la operación se respalda con Órdenes de Servicio, Recibos y Comprobantes internos en `BOB (Bs.)`.
4. **Calidad y verificabilidad:** `pnpm build`, `pnpm lint` y `pnpm test` ejecutan con salida `0` y sin scripts dummy; tests unitarios y E2E cubren RBAC, recibos y partida doble contable.
5. **Despliegue VPS:** `apps/api` y `apps/web` arrancan en Dokploy sin errores de paths ni variables, con `GET /api/health` devolviendo `200 OK`, WebSockets `/queue` operativos sobre HTTPS/WSS y migraciones Prisma aplicadas idempotemente.
