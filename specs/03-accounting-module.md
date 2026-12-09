# SDD-03 — Módulo Contable Profesional (Partida Doble / Estándar Bolivia)

> **Skills requeridas:** `nestjs-best-practices`, `next-best-practices`, `vercel-react-best-practices`, `web-design-guidelines`  
> **Dependencias:** [`00-roadmap-and-skills.md`](./00-roadmap-and-skills.md), [`01-hardening-and-core-fixes.md`](./01-hardening-and-core-fixes.md), [`02-documents-receipts-and-vouchers.md`](./02-documents-receipts-and-vouchers.md)  
> **Objetivo:** Dotar a Poli-ERP de un sistema contable formal de **partida doble**, multi-sede (`clinicId`), con Plan de Cuentas jerárquico adaptado a Bolivia (`BOB`), períodos fiscales cerrables, comprobantes contables (`CI`, `CE`, `CT`), automatización contable desde Caja/Recibos/Inventario, gestión de CxC/CxP, bancos y estados financieros exportables en PDF/Excel.

---

## 1. Principios Contables Inviolables

1. **Partida Doble Estricta:** Ningún asiento (`JournalEntry`) puede pasar a estado `POSTED` si:
   $$\sum \text{debit} \neq \sum \text{credit} \quad \text{o si} \quad \sum \text{debit} \le 0$$
   Toda línea debe tener `(debit > 0 && credit == 0)` o `(credit > 0 && debit == 0)` (nunca ambos > 0 ni negativos).
2. **Precisión Monetaria:** Todos los importes usan `Decimal(14, 2)` en PostgreSQL y aritmética entera en centavos o `Prisma.Decimal` en TypeScript (prohibido operar saldos contables con `Number` flotante sin redondeo exacto a 2 decimales).
3. **Cuentas de Movimiento vs. Cuentas de Agrupación:** Solo las cuentas con `allowMovements = true` (cuentas analíticas hoja) pueden recibir líneas de asiento. Las cuentas padre consolidan saldos jerárquicamente.
4. **Inmutabilidad y Trazabilidad:**
   - Un asiento `POSTED` **jamás se edita ni se elimina**. Toda corrección se realiza mediante **Contra-asiento de Reversión** (`POST /api/accounting/journal-entries/:id/reverse`) que invierte Debe/Haber, enlaza `reversedEntryId` y marca el original como `REVERSED`.
   - Solo los asientos en estado `DRAFT` pueden editarse o eliminarse.
5. **Control de Períodos Fiscales:** Ningún asiento puede contabilizarse en una fecha cuyo `FiscalPeriod` esté en estado `CLOSED` o `LOCKED` (ni fuera de un período abierto).

---

## 2. Modelo de Datos Prisma (`packages/database/prisma/schema.prisma`)

### 2.1 Enums Contables
```prisma
enum AccountType {
  ASSET       // 1 - Activo (Naturaleza DEBIT)
  LIABILITY   // 2 - Pasivo (Naturaleza CREDIT)
  EQUITY      // 3 - Patrimonio (Naturaleza CREDIT)
  REVENUE     // 4 - Ingresos (Naturaleza CREDIT)
  COST        // 5 - Costo de Servicios / Ventas (Naturaleza DEBIT)
  EXPENSE     // 6 - Gastos Operativos (Naturaleza DEBIT)
}

enum NormalBalance {
  DEBIT
  CREDIT
}

enum FiscalPeriodStatus {
  OPEN
  CLOSED
  LOCKED
}

enum VoucherCategory {
  INCOME    // CI - Comprobante de Ingreso
  EXPENSE   // CE - Comprobante de Egreso
  TRANSFER  // CT - Comprobante de Traspaso / Diario
}

enum JournalEntryStatus {
  DRAFT
  POSTED
  REVERSED
}

enum JournalSourceType {
  MANUAL
  PAYMENT_RECEIPT
  CASH_VOUCHER
  CASH_SESSION_CLOSE
  INVENTORY_MOVEMENT
  RECEIVABLE_PAYMENT
  PAYABLE_PAYMENT
  PERIOD_CLOSING
}

enum AccountingEventCode {
  RECEIPT_CASH
  RECEIPT_BANK_QR_CARD
  RECEIPT_INSURANCE
  CASH_VOUCHER_INCOME
  CASH_VOUCHER_EXPENSE
  CASH_SHORTAGE
  CASH_OVERAGE
  INVENTORY_PURCHASE
  INVENTORY_CONSUMPTION
  INVENTORY_ADJUSTMENT_LOSS
  INVENTORY_ADJUSTMENT_GAIN
}

enum ReceivablePayableStatus {
  OPEN
  PARTIAL
  PAID
  OVERDUE
  CANCELLED
}
```

### 2.2 Modelos Contables

```prisma
model Account {
  id             String        @id @default(uuid())
  clinicId       String
  parentId       String?
  code           String        // Ej. "1.1.01.001"
  name           String        // Ej. "Caja Moneda Nacional (Bs.)"
  level          Int           // 1..5
  type           AccountType
  normalBalance  NormalBalance
  allowMovements Boolean       @default(false) // true solo en cuentas analíticas
  isSystem       Boolean       @default(false) // protegida contra borrado
  isActive       Boolean       @default(true)
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  clinic          Clinic             @relation(fields: [clinicId], references: [id])
  parent          Account?           @relation("AccountHierarchy", fields: [parentId], references: [id])
  children        Account[]          @relation("AccountHierarchy")
  journalLines    JournalEntryLine[]
  bankAccounts    BankAccount[]
  debitMappings   AccountingMapping[] @relation("DebitAccount")
  creditMappings  AccountingMapping[] @relation("CreditAccount")

  @@unique([clinicId, code])
  @@index([clinicId, type, allowMovements])
  @@map("accounts")
}

model FiscalYear {
  id        String   @id @default(uuid())
  clinicId  String
  year      Int      // Ej. 2026
  name      String   // "Gestión 2026"
  startDate DateTime @db.Date
  endDate   DateTime @db.Date
  isClosed  Boolean  @default(false)
  createdAt DateTime @default(now())

  clinic  Clinic         @relation(fields: [clinicId], references: [id])
  periods FiscalPeriod[]

  @@unique([clinicId, year])
  @@map("fiscal_years")
}

model FiscalPeriod {
  id           String             @id @default(uuid())
  fiscalYearId String
  clinicId     String
  month        Int                // 1..12
  name         String             // "2026-12"
  startDate    DateTime           @db.Date
  endDate      DateTime           @db.Date
  status       FiscalPeriodStatus @default(OPEN)
  closedById   String?
  closedAt     DateTime?

  fiscalYear     FiscalYear     @relation(fields: [fiscalYearId], references: [id], onDelete: Cascade)
  clinic         Clinic         @relation(fields: [clinicId], references: [id])
  journalEntries JournalEntry[]

  @@unique([clinicId, startDate])
  @@index([clinicId, status])
  @@map("fiscal_periods")
}

model CostCenter {
  id        String   @id @default(uuid())
  clinicId  String
  code      String   // Ej. "CC-MED", "CC-FARM", "CC-LAB", "CC-ADM"
  name      String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())

  clinic       Clinic             @relation(fields: [clinicId], references: [id])
  journalLines JournalEntryLine[]

  @@unique([clinicId, code])
  @@map("cost_centers")
}

model JournalEntry {
  id              String             @id @default(uuid())
  clinicId        String
  fiscalPeriodId  String
  entryNumber     String             // CI-2026-000001 / CE-2026-000001 / CT-2026-000001
  category        VoucherCategory
  entryDate       DateTime           @db.Date
  description     String             // Glosa general del comprobante
  reference       String?            // Nro Recibo / Vale / Documento respaldo
  sourceType      JournalSourceType  @default(MANUAL)
  sourceId        String?
  status          JournalEntryStatus @default(DRAFT)
  totalDebit      Decimal            @db.Decimal(14, 2)
  totalCredit     Decimal            @db.Decimal(14, 2)
  createdById     String
  postedById      String?
  postedAt        DateTime?
  reversedEntryId String?            @unique
  createdAt       DateTime           @default(now())
  updatedAt       DateTime           @updatedAt

  clinic        Clinic             @relation(fields: [clinicId], references: [id])
  fiscalPeriod  FiscalPeriod       @relation(fields: [fiscalPeriodId], references: [id])
  createdBy     User               @relation("JournalCreator", fields: [createdById], references: [id])
  postedBy      User?              @relation("JournalPoster", fields: [postedById], references: [id])
  reversedEntry JournalEntry?      @relation("JournalReversal", fields: [reversedEntryId], references: [id])
  reversedBy    JournalEntry?      @relation("JournalReversal")
  lines         JournalEntryLine[]

  @@unique([clinicId, entryNumber])
  @@index([clinicId, entryDate, status])
  @@index([sourceType, sourceId])
  @@map("journal_entries")
}

model JournalEntryLine {
  id             String  @id @default(uuid())
  journalEntryId String
  lineNumber     Int
  accountId      String
  costCenterId   String?
  description    String?
  debit          Decimal @default(0) @db.Decimal(14, 2)
  credit         Decimal @default(0) @db.Decimal(14, 2)

  journalEntry JournalEntry @relation(fields: [journalEntryId], references: [id], onDelete: Cascade)
  account      Account      @relation(fields: [accountId], references: [id])
  costCenter   CostCenter?  @relation(fields: [costCenterId], references: [id])

  @@index([accountId])
  @@map("journal_entry_lines")
}

model AccountingMapping {
  id              String              @id @default(uuid())
  clinicId        String
  eventCode       AccountingEventCode
  debitAccountId  String
  creditAccountId String
  description     String
  isActive        Boolean             @default(true)

  clinic        Clinic  @relation(fields: [clinicId], references: [id])
  debitAccount  Account @relation("DebitAccount", fields: [debitAccountId], references: [id])
  creditAccount Account @relation("CreditAccount", fields: [creditAccountId], references: [id])

  @@unique([clinicId, eventCode])
  @@map("accounting_mappings")
}

model BankAccount {
  id             String   @id @default(uuid())
  clinicId       String
  accountId      String   // Cuenta contable vinculada (1.1.02.xxx)
  bankName       String   // Ej. "Banco Unión", "BNB", "BCP"
  accountNumber  String
  currency       String   @default("BOB")
  currentBalance Decimal  @default(0) @db.Decimal(14, 2)
  isActive       Boolean  @default(true)
  createdAt      DateTime @default(now())

  clinic       Clinic              @relation(fields: [clinicId], references: [id])
  account      Account             @relation(fields: [accountId], references: [id])
  reconciliations BankReconciliation[]

  @@unique([clinicId, accountNumber])
  @@map("bank_accounts")
}

model BankReconciliation {
  id               String   @id @default(uuid())
  bankAccountId    String
  clinicId         String
  periodEnd        DateTime @db.Date
  statementBalance Decimal  @db.Decimal(14, 2)
  bookBalance      Decimal  @db.Decimal(14, 2)
  difference       Decimal  @db.Decimal(14, 2)
  notes            String?
  reconciledById   String
  createdAt        DateTime @default(now())

  bankAccount  BankAccount @relation(fields: [bankAccountId], references: [id])
  clinic       Clinic      @relation(fields: [clinicId], references: [id])
  reconciledBy User        @relation(fields: [reconciledById], references: [id])

  @@map("bank_reconciliations")
}

model AccountsReceivable {
  id                  String                  @id @default(uuid())
  clinicId            String
  patientId           String?
  insuranceProviderId String?
  serviceOrderId      String?
  documentNumber      String
  issueDate           DateTime                @db.Date
  dueDate             DateTime                @db.Date
  originalAmount      Decimal                 @db.Decimal(12, 2)
  paidAmount          Decimal                 @default(0) @db.Decimal(12, 2)
  balance             Decimal                 @db.Decimal(12, 2)
  status              ReceivablePayableStatus @default(OPEN)
  notes               String?
  createdAt           DateTime                @default(now())
  updatedAt           DateTime                @updatedAt

  clinic            Clinic             @relation(fields: [clinicId], references: [id])
  patient           Patient?           @relation(fields: [patientId], references: [id])
  insuranceProvider InsuranceProvider? @relation(fields: [insuranceProviderId], references: [id])

  @@index([clinicId, status, dueDate])
  @@map("accounts_receivable")
}

model AccountsPayable {
  id             String                  @id @default(uuid())
  clinicId       String
  supplierId     String?
  doctorId       String?                 // Honorarios médicos por liquidar
  documentNumber String
  issueDate      DateTime                @db.Date
  dueDate        DateTime                @db.Date
  originalAmount Decimal                 @db.Decimal(12, 2)
  paidAmount     Decimal                 @default(0) @db.Decimal(12, 2)
  balance        Decimal                 @db.Decimal(12, 2)
  status         ReceivablePayableStatus @default(OPEN)
  notes          String?
  createdAt      DateTime                @default(now())
  updatedAt      DateTime                @updatedAt

  clinic   Clinic    @relation(fields: [clinicId], references: [id])
  supplier Supplier? @relation(fields: [supplierId], references: [id])
  doctor   User?     @relation("DoctorPayables", fields: [doctorId], references: [id])

  @@index([clinicId, status, dueDate])
  @@map("accounts_payable")
}
```

---

## 3. Plan de Cuentas Base (Seed Estándar Bolivia para Policonsultorio)

Incluir en `packages/database/prisma/seed.ts` (y en un endpoint `POST /api/accounting/accounts/seed-default` para nuevas sedes):

```text
1         ACTIVO (ASSET / DEBIT)
1.1       ACTIVO CORRIENTE
1.1.01    DISPONIBILIDADES EN CAJA
1.1.01.001  Caja General Moneda Nacional (Bs.)         [movement]
1.1.01.002  Caja Chica / Fondo Fijo                    [movement]
1.1.02    BANCOS E INSTITUCIONES FINANCIERAS
1.1.02.001  Bancos Moneda Nacional (Cuentas / QR)      [movement]
1.1.03    EXIGIBLE (CUENTAS POR COBRAR)
1.1.03.001  Cuentas por Cobrar Pacientes               [movement]
1.1.03.002  Cuentas por Cobrar Aseguradoras/Convenios  [movement]
1.1.04    BIENES DE CAMBIO (INVENTARIOS)
1.1.04.001  Inventario de Medicamentos (Farmacia)      [movement]
1.1.04.002  Inventario de Insumos Médicos              [movement]
1.2       ACTIVO NO CORRIENTE
1.2.01.001  Equipos Médicos y Mobiliario               [movement]
1.2.01.002  (-) Depreciación Acumulada Equipos         [movement, CREDIT]

2         PASIVO (LIABILITY / CREDIT)
2.1       PASIVO CORRIENTE
2.1.01.001  Cuentas por Pagar Proveedores              [movement]
2.1.01.002  Honorarios Médicos por Pagar               [movement]
2.1.02.001  Sueldos y Cargas Sociales por Pagar        [movement]
2.1.03.001  Anticipos de Pacientes                     [movement]

3         PATRIMONIO (EQUITY / CREDIT)
3.1.01.001  Capital Social / Institucional             [movement]
3.1.02.001  Resultados Acumulados                      [movement]
3.1.03.001  Resultado de la Gestión                    [movement]

4         INGRESOS (REVENUE / CREDIT)
4.1.01.001  Ingresos por Consultas Médicas             [movement]
4.1.02.001  Ingresos por Servicios de Laboratorio      [movement]
4.1.03.001  Ingresos por Farmacia / Medicamentos       [movement]
4.1.04.001  Ingresos por Procedimientos                [movement]
4.2.01.001  Otros Ingresos / Sobrantes de Caja         [movement]

5         COSTO DE SERVICIOS Y VENTAS (COST / DEBIT)
5.1.01.001  Costo de Medicamentos Dispensados          [movement]
5.1.02.001  Costo de Insumos y Reactivos Médicos       [movement]
5.1.03.001  Honorarios Médicos Directos                [movement]

6         GASTOS OPERATIVOS (EXPENSE / DEBIT)
6.1.01.001  Sueldos y Salarios Administrativos         [movement]
6.1.02.001  Servicios Básicos (Agua, Luz, Internet)    [movement]
6.1.03.001  Gastos Menores de Caja                     [movement]
6.1.04.001  Mermas, Vencimientos y Faltantes de Caja   [movement]
```

---

## 4. Automatización Contable (Integración Transaccional)

`AccountingPostingService` expone `postAutomaticEntry(tx, clinicId, actorId, eventCode, payload)` ejecutándose **dentro de la misma transacción** de la operación origen (con opción de activar/desactivar por evento en `AccountingMapping`):

| Evento (`AccountingEventCode`) | Disparador | Comprobante | Debe (`Debit`) | Haber (`Credit`) |
| :--- | :--- | :--- | :--- | :--- |
| `RECEIPT_CASH` | Recibo `CASH` en `ReceiptsService` | `CI` | `1.1.01.001` Caja MN | `4.1.xx` Ingreso según origen (o `1.1.03.001` si salda CxC) |
| `RECEIPT_BANK_QR_CARD` | Recibo `QR`, `CARD` o `TRANSFER` | `CI` | `1.1.02.001` Bancos MN | `4.1.xx` Ingreso según origen |
| `RECEIPT_INSURANCE` | Cobertura aseguradora en `ServiceOrder` | `CT` | `1.1.03.002` CxC Aseguradoras | `4.1.xx` Ingreso según origen |
| *(Anulación de recibo)* | `ReceiptsService.void` | `CT` | Contra-asiento automático invirtiendo líneas del `journalEntryId` original |
| `CASH_VOUCHER_EXPENSE` | `CashVoucher` tipo `EXPENSE` | `CE` | `6.1.03.001` Gastos Menores | `1.1.01.001` Caja MN |
| `CASH_SHORTAGE` / `CASH_OVERAGE` | `CashSessionsService.close` con `difference != 0` | `CT` | Faltante: `6.1.04.001` / Sobrante: `1.1.01.001` | Faltante: `1.1.01.001` / Sobrante: `4.2.01.001` |
| `INVENTORY_CONSUMPTION` | `InventoryMovement` `OUT` | `CT` | `5.1.01.001` / `5.1.02.001` Costo | `1.1.04.001` / `1.1.04.002` Inventario |
| `INVENTORY_PURCHASE` | `InventoryMovement` `IN` (con referencia compra) | `CT` / `CE` | `1.1.04.001` / `1.1.04.002` Inventario | `2.1.01.001` CxP Proveedores |

---

## 5. Libros y Estados Financieros + Endpoints API

### 5.1 Endpoints (`apps/api/src/modules/accounting/accounting.controller.ts`)
Permisos RBAC: `accounting:read`, `accounting:write`, `accounting:close`, `accounting:export` (asignados a `SUPER_ADMIN`, `ADMIN`, `ACCOUNTING` en `seed.ts`).

```text
# Plan de Cuentas y Centros de Costo
GET    /api/accounting/accounts                  # Árbol jerárquico + filtro
POST   /api/accounting/accounts
PUT    /api/accounting/accounts/:id
POST   /api/accounting/accounts/seed-default
GET    /api/accounting/cost-centers
POST   /api/accounting/cost-centers
GET/PUT /api/accounting/mappings                 # Configuración de cuentas automáticas

# Períodos Fiscales
GET    /api/accounting/fiscal-years
POST   /api/accounting/fiscal-years              # Crea gestión + 12 períodos mensuales
POST   /api/accounting/periods/:id/close         # Cierra mes (impide asientos nuevos)
POST   /api/accounting/periods/:id/reopen        # Solo SUPER_ADMIN / ACCOUNTING con auditoría

# Libro Diario / Asientos Contables
GET    /api/accounting/journal-entries           # Filtros: start, end, category, status, accountId
POST   /api/accounting/journal-entries           # Crea en DRAFT o POSTED directo (si balanceado)
GET    /api/accounting/journal-entries/:id
PUT    /api/accounting/journal-entries/:id       # Solo DRAFT
POST   /api/accounting/journal-entries/:id/post  # Valida Debe==Haber + período OPEN -> POSTED
POST   /api/accounting/journal-entries/:id/reverse # Contra-asiento de reversión
GET    /api/accounting/journal-entries/:id/pdf   # Comprobante CI/CE/CT imprimible

# Cuentas por Cobrar, Por Pagar y Bancos
GET/POST /api/accounting/receivables
POST     /api/accounting/receivables/:id/pay
GET/POST /api/accounting/payables
POST     /api/accounting/payables/:id/pay
GET/POST /api/accounting/bank-accounts
POST     /api/accounting/bank-accounts/:id/reconcile

# Libros y Estados Financieros (JSON + Exportación PDF/Excel)
GET    /api/accounting/reports/general-ledger?accountId=&start=&end=      # Libro Mayor
GET    /api/accounting/reports/trial-balance?start=&end=                  # Balance de Sumas y Saldos
GET    /api/accounting/reports/income-statement?start=&end=&costCenterId= # Estado de Resultados
GET    /api/accounting/reports/balance-sheet?asOf=                        # Balance General
GET    /api/accounting/reports/export?type=...&format=pdf|xlsx            # Exportación real pdfkit / exceljs
```

---

## 6. Interfaz de Usuario (`/accounting` en Next.js)

Agregar ítem `"Contabilidad"` en la sección Administración/Finanzas del `Sidebar` (`apps/web/src/components/layout/sidebar.tsx`), visible para roles `SUPER_ADMIN`, `ADMIN`, `ACCOUNTING`:
1. **Tab Resumen & Períodos:** KPIs contables del mes (Ingresos, Costos/Gastos, Resultado Neto, Saldo Caja/Bancos, CxC vencidas, CxP pendientes), estado de períodos mensuales (`OPEN`/`CLOSED`) con botón de cierre.
2. **Tab Libro Diario (Comprobantes):** Tabla paginada con badges `CI`/`CE`/`CT` y `DRAFT`/`POSTED`/`REVERSED`; modal/página de creación de asiento dinámico con totalizador en vivo (`Total Debe`, `Total Haber`, indicador visual `Cuadrado / Descuadrado` que bloquea contabilizar si hay diferencia), impresión de comprobante en PDF y reversión con motivo.
3. **Tab Libro Mayor:** Selector de cuenta analítica + rango de fechas, mostrando saldo anterior, movimientos cronológicos y saldo acumulado.
4. **Tab Plan de Cuentas y Mapeo:** Vista en árbol expandible por niveles (1–5), creación de subcuentas y pantalla de configuración de `AccountingMapping` y `CostCenter`.
5. **Tab Estados Financieros:** Sub-vistas para **Balance de Sumas y Saldos**, **Estado de Resultados** (con filtro por Centro de Costo) y **Balance General** con ecuación contable verificada (`Activo == Pasivo + Patrimonio + Resultado`), con botones de exportación **PDF** y **Excel (.xlsx)**.
6. **Tab CxC / CxP y Bancos:** Control de cuentas por cobrar a pacientes/aseguradoras, cuentas por pagar a proveedores/médicos y conciliaciones bancarias.

---

## 7. Criterios de Aceptación (SDD-03)

- [ ] No se puede contabilizar (`POSTED`) ningún asiento donde `totalDebit != totalCredit`, `totalDebit <= 0`, que apunte a una cuenta con `allowMovements = false` o cuya fecha corresponda a un `FiscalPeriod` en estado `CLOSED`.
- [ ] Un asiento `POSTED` no puede editarse ni eliminarse; su única corrección es mediante reversión (`REVERSED` + contra-asiento enlazado).
- [ ] Al emitir o anular un `PaymentReceipt` (`SDD-02`), se genera automáticamente el comprobante contable `CI` o su contra-asiento `CT` en la misma transacción.
- [ ] El Balance General cumple matemáticamente `Activo = Pasivo + Patrimonio + Resultado del Período` y el Balance de Sumas y Saldos cumple `Σ Sumas Debe = Σ Sumas Haber` y `Σ Saldos Deudores = Σ Saldos Acreedores`.
- [ ] Los 4 reportes principales (Diario, Mayor, Sumas y Saldos, Estado de Resultados/Balance) se exportan correctamente en `.pdf` y `.xlsx`.
