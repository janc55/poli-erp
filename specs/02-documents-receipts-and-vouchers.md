# SDD-02 — Documentación Comercial, Recibos, Órdenes de Servicio y Comprobantes (Facturación SIN Latente)

> **Skills requeridas:** `nestjs-best-practices`, `next-best-practices`, `vercel-react-best-practices`, `web-design-guidelines`  
> **Dependencias:** [`00-roadmap-and-skills.md`](./00-roadmap-and-skills.md), [`01-hardening-and-core-fixes.md`](./01-hardening-and-core-fixes.md)  
> **Contexto normativo (Bolivia):** La emisión de facturación fiscal autorizada por el SIN (SIAT) queda **fuera de alcance**. El módulo `Billing` existente permanece **latente** en el código sin eliminarse y deshabilitado por feature flag para el usuario final. Toda la operación de cobro, respaldo y registro se canaliza mediante **Órdenes de Servicio**, **Recibos / Comprobantes de Pago**, **Comprobantes de Egreso/Devolución** y **Documentos Clínicos Imprimibles**.

---

## 1. Estrategia de Facturación Latente (SIN)

### 1.1 Feature Flag y Convivencia
- **Variables de entorno:**
  - Backend: `ENABLE_FISCAL_INVOICING=false` (default `false`).
  - Frontend: `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false` (default `false`).
- **Comportamiento cuando `ENABLE_FISCAL_INVOICING=false`:**
  1. **No eliminar** las tablas `billings`, `billing_items`, `payments` ni `apps/api/src/modules/billing/`. Los endpoints `/api/billing/*` se mantienen intactos para compatibilidad histórica y pruebas existentes, pero:
     - Se agrega un `FiscalFeatureGuard` opcional o configuración en `BillingController` si se desea bloquear creación de nuevas facturas fiscales (`403` o `501` en `POST /api/billing` cuando `ENABLE_FISCAL_INVOICING=false`), **O** se mantiene operativo solo como almacenamiento interno sin exponer UI fiscal. *Recomendación SDD:* dejar `GET` habilitado para lectura histórica y redirigir el flujo operativo en UI a `/service-orders` y `/receipts`.
  2. **UI de Sidebar y Rutas:**
     - En `apps/web/src/components/layout/sidebar.tsx`: reemplazar la etiqueta `"Pagos / Caja"` → `"Cobros y Recibos"` apuntando a `/receipts` (o `/billing` refactorizada como centro de Órdenes de Servicio + Recibos + Caja cuando la bandera sea `false`).
     - Prohibido mostrar en UI o PDFs palabras como `"Factura Fiscal"`, `"NIT Autorizado SIN"`, `"CUF"`, `"CUFD"` o `"Válido para Crédito Fiscal"`.
     - Todo comprobante impreso incluye pie legal configurable: `"DOCUMENTO DE CONTROL INTERNO — NO VÁLIDO PARA CRÉDITO FISCAL"`.

---

## 2. Modelo de Datos Prisma (`packages/database/prisma/schema.prisma`)

### 2.1 Extensión de `Clinic` y Enums
- Agregar campos de configuración en `Clinic`:
  ```prisma
  // En model Clinic:
  nit               String?
  legalName         String?
  currency          String   @default("BOB")
  currencySymbol    String   @default("Bs.")
  locale            String   @default("es-BO")
  timezone          String   @default("America/La_Paz")
  nonFiscalFooter   String   @default("DOCUMENTO DE CONTROL INTERNO — NO VÁLIDO PARA CRÉDITO FISCAL")
  logoUrl           String?
  ```
- Extender `PaymentMethod` (manteniendo compatibilidad):
  ```prisma
  enum PaymentMethod {
    CASH
    CARD
    TRANSFER
    QR         // QR Simple Bolivia
    INSURANCE
    MIXED
  }
  ```
- Nuevos enums:
  ```prisma
  enum ServiceOrderStatus {
    DRAFT
    PENDING_PAYMENT
    PARTIALLY_PAID
    PAID
    CANCELLED
  }

  enum ServiceOrderSource {
    APPOINTMENT
    CONSULTATION
    LAB_ORDER
    PRESCRIPTION
    DIRECT_SALE
  }

  enum ReceiptStatus {
    ISSUED
    VOIDED
  }

  enum CashVoucherType {
    INCOME     // Ingreso extraordinario de caja (no vinculado a orden)
    EXPENSE    // Egreso / gasto menor de caja
    REFUND     // Devolución a paciente por anulación
  }

  enum DocumentSequenceType {
    SERVICE_ORDER   // OS-YYYY-NNNNNN
    RECEIPT         // REC-YYYY-NNNNNN
    CASH_VOUCHER    // VAL-YYYY-NNNNNN
    JOURNAL_INCOME  // CI-YYYY-NNNNNN (SDD-03)
    JOURNAL_EXPENSE // CE-YYYY-NNNNNN (SDD-03)
    JOURNAL_TRANSFER// CT-YYYY-NNNNNN (SDD-03)
  }
  ```

### 2.2 Nuevos Modelos Documentales y de Cobro

```prisma
model DocumentSequence {
  id         String               @id @default(uuid())
  clinicId   String
  type       DocumentSequenceType
  year       Int
  prefix     String
  lastNumber Int                  @default(0)
  updatedAt  DateTime             @updatedAt

  clinic Clinic @relation(fields: [clinicId], references: [id])

  @@unique([clinicId, type, year])
  @@map("document_sequences")
}

model ServiceOrder {
  id                 String             @id @default(uuid())
  clinicId           String
  patientId          String
  appointmentId      String?            @unique
  medicalRecordId    String?
  labOrderId         String?            @unique
  prescriptionId     String?            @unique
  createdById        String
  orderNumber        String             // OS-2026-000001
  source             ServiceOrderSource @default(DIRECT_SALE)
  subtotal           Decimal            @db.Decimal(12, 2)
  discount           Decimal            @default(0) @db.Decimal(12, 2)
  insuranceCovered   Decimal            @default(0) @db.Decimal(12, 2)
  patientPayable     Decimal            @db.Decimal(12, 2) // subtotal - discount - insuranceCovered
  paidAmount         Decimal            @default(0) @db.Decimal(12, 2)
  balance            Decimal            @db.Decimal(12, 2)
  status             ServiceOrderStatus @default(PENDING_PAYMENT)
  notes              String?
  cancellationReason String?
  cancelledAt        DateTime?
  isActive           Boolean            @default(true)
  createdAt          DateTime           @default(now())
  updatedAt          DateTime           @updatedAt

  clinic        Clinic             @relation(fields: [clinicId], references: [id])
  patient       Patient            @relation(fields: [patientId], references: [id])
  appointment   Appointment?       @relation(fields: [appointmentId], references: [id])
  medicalRecord MedicalRecord?     @relation(fields: [medicalRecordId], references: [id])
  labOrder      LabOrder?          @relation(fields: [labOrderId], references: [id])
  prescription  Prescription?      @relation(fields: [prescriptionId], references: [id])
  createdBy     User               @relation("ServiceOrderCreator", fields: [createdById], references: [id])
  items         ServiceOrderItem[]
  receipts      PaymentReceipt[]

  @@unique([clinicId, orderNumber])
  @@index([clinicId, status, createdAt])
  @@index([patientId, createdAt])
  @@map("service_orders")
}

model ServiceOrderItem {
  id                   String  @id @default(uuid())
  serviceOrderId       String
  serviceCatalogItemId String?
  productId            String?
  labExamTypeId        String?
  description          String
  quantity             Int     @default(1)
  unitPrice            Decimal @db.Decimal(12, 2)
  discount             Decimal @default(0) @db.Decimal(12, 2)
  total                Decimal @db.Decimal(12, 2)

  serviceOrder       ServiceOrder        @relation(fields: [serviceOrderId], references: [id], onDelete: Cascade)
  serviceCatalogItem ServiceCatalogItem? @relation(fields: [serviceCatalogItemId], references: [id])
  product            Product?            @relation(fields: [productId], references: [id])
  labExamType        LabExamType?        @relation(fields: [labExamTypeId], references: [id])

  @@map("service_order_items")
}

model PaymentReceipt {
  id                 String        @id @default(uuid())
  clinicId           String
  serviceOrderId     String?
  patientId          String
  cashSessionId      String?
  issuedById         String
  voidedById         String?
  receiptNumber      String        // REC-2026-000001
  currency           String        @default("BOB")
  amount             Decimal       @db.Decimal(12, 2)
  receivedAmount     Decimal?      @db.Decimal(12, 2) // Efectivo entregado por el paciente
  changeAmount       Decimal?      @db.Decimal(12, 2) // Cambio devuelto
  method             PaymentMethod
  paymentDetails     Json?         // Para pagos MIXED: [{ method, amount, reference }]
  reference          String?       // Nro operación QR / Transferencia / Voucher POS
  concept            String        // Glosa legible del recibo
  status             ReceiptStatus @default(ISSUED)
  voidReason         String?
  voidedAt           DateTime?
  issuedAt           DateTime      @default(now())
  journalEntryId     String?       @unique // Enlace a asiento contable (SDD-03)
  createdAt          DateTime      @default(now())

  clinic       Clinic        @relation(fields: [clinicId], references: [id])
  serviceOrder ServiceOrder? @relation(fields: [serviceOrderId], references: [id])
  patient      Patient       @relation(fields: [patientId], references: [id])
  cashSession  CashSession?  @relation(fields: [cashSessionId], references: [id])
  issuedBy     User          @relation("ReceiptIssuer", fields: [issuedById], references: [id])
  voidedBy     User?         @relation("ReceiptVoider", fields: [voidedById], references: [id])

  @@unique([clinicId, receiptNumber])
  @@index([clinicId, issuedAt])
  @@index([cashSessionId, status])
  @@map("payment_receipts")
}

model CashVoucher {
  id            String          @id @default(uuid())
  clinicId      String
  cashSessionId String
  createdById   String
  voucherNumber String          // VAL-2026-000001
  type          CashVoucherType
  amount        Decimal         @db.Decimal(12, 2)
  beneficiary   String          // A quién se paga o de quién se recibe
  concept       String
  reference     String?
  status        ReceiptStatus   @default(ISSUED)
  voidReason    String?
  issuedAt      DateTime        @default(now())
  journalEntryId String?        @unique // Enlace a asiento contable (SDD-03)

  clinic      Clinic      @relation(fields: [clinicId], references: [id])
  cashSession CashSession @relation(fields: [cashSessionId], references: [id])
  createdBy   User        @relation("CashVoucherCreator", fields: [createdById], references: [id])

  @@unique([clinicId, voucherNumber])
  @@index([cashSessionId, type])
  @@map("cash_vouchers")
}
```

> **Nota sobre `CashSession.close`:** El cálculo de `expectedAmount` en `CashSessionsService` debe sumar:
> `openingAmount + SUM(PaymentReceipt CASH ISSUED) + SUM(Payment.amount CASH legacy) + SUM(CashVoucher INCOME ISSUED) - SUM(CashVoucher EXPENSE/REFUND ISSUED)`.

---

## 3. Reglas de Negocio y Generación Secuencial Atómica

1. **`DocumentSequenceService` (`apps/api/src/shared/sequences/`):**
   - Método `nextNumber(tx, clinicId, type, prefix)` ejecutado **siempre** dentro de una transacción `prisma.$transaction`:
     - Ejecuta `upsert` atómico con `increment: 1` sobre `(clinicId, type, currentYear)`.
     - Devuelve formato `${prefix}-${year}-${seq.toString().padStart(6, '0')}` (ej. `OS-2026-000001`, `REC-2026-000001`, `VAL-2026-000001`).
   - Garantiza **cero colisiones** y **cero saltos injustificados** en concurrencia.
2. **Ciclo de Vida de Orden de Servicio (`ServiceOrdersModule`):**
   - Creación manual desde recepción/caja o generación automática desde:
     - Cita (`POST /api/service-orders/from-appointment/:appointmentId`) usando catálogo de servicios + descuento de convenio si el paciente tiene `PatientInsurance` vigente.
     - Orden de laboratorio (`POST /api/service-orders/from-lab-order/:labOrderId`) sumando `LabExamType.price`.
     - Receta médica (`POST /api/service-orders/from-prescription/:prescriptionId`) tomando `Product.salePrice`.
   - Una orden `PAID` o con recibos `ISSUED` activos no puede eliminarse ni cancelarse sin antes anular los recibos asociados.
3. **Ciclo de Vida de Recibos (`ReceiptsModule`):**
   - Emitir un recibo (`POST /api/receipts`) requiere validar que:
     - Si el método incluye `CASH`, exista una `CashSession` en estado `OPEN` (asociada automáticamente o validada por `cashSessionId`).
     - Si se vincula a `serviceOrderId`, `amount > 0` y `amount <= serviceOrder.balance`.
     - Si `method === 'MIXED'`, la suma de `paymentDetails` coincida exactamente con `amount`.
   - Dentro de `prisma.$transaction`:
     1. Genera `receiptNumber` (`REC-YYYY-NNNNNN`).
     2. Crea `PaymentReceipt`.
     3. Actualiza `ServiceOrder.paidAmount`, `balance` y `status` (`PARTIALLY_PAID` o `PAID`).
     4. Dispara registro contable automático si está habilitado el mapeo contable (`SDD-03`).
     5. Registra en `AuditService`.
   - **Anulación de Recibo (`POST /api/receipts/:id/void`):**
     - Requiere `voidReason` obligatorio y permiso `receipts:void` (restringido a `ADMIN`, `SUPER_ADMIN`, `ACCOUNTING`, o supervisor de caja).
     - No borra la fila; cambia `status = VOIDED`, recalcula `ServiceOrder.paidAmount`/`balance`/`status` y genera **contra-asiento de reversión** en `AccountingModule` (`SDD-03`).
     - Si el recibo corresponde a una `CashSession` ya cerrada (`CLOSED`), exige generar un `CashVoucher` de tipo `REFUND` en la sesión abierta actual (no altera retroactivamente arqueos cerrados).

---

## 4. Motor de Documentación Imprimible (PDF) y Gestión de Archivos

### 4.1 `PdfModule` (`apps/api/src/shared/pdf/` con `pdfkit` + `qrcode`)
Centralizar la generación de documentos PDF en el backend para garantizar fidelidad de impresión en cualquier dispositivo/navegador:

| Documento | Endpoint | Formatos | Contenido obligatorio |
| :--- | :--- | :--- | :--- |
| **Recibo / Comprobante de Pago** | `GET /api/receipts/:id/pdf?format=a4\|ticket80` | A4 y Térmico 80mm | Logo/datos clínica, Nro `REC-...`, fecha/hora, paciente (Nombre + CI/DNI), detalle de servicios, método pago (`QR`/`CASH`/etc.), monto en `Bs.`, literal en español (ej. *"Son: Ciento cincuenta 00/100 Bolivianos"*), cajero, QR interno de verificación y leyenda `nonFiscalFooter`. |
| **Orden de Servicio** | `GET /api/service-orders/:id/pdf` | A4 y 80mm | Nro `OS-...`, origen (cita/lab/farmacia), detalle de ítems, cobertura seguro/copago, saldo pendiente. |
| **Vale / Comprobante de Caja** | `GET /api/cash-sessions/vouchers/:id/pdf` | A4 y 80mm | Nro `VAL-...`, tipo (Ingreso/Egreso/Devolución), beneficiario, concepto, firma de recibido/entregado. |
| **Arqueo y Cierre de Caja** | `GET /api/cash-sessions/:id/report/pdf` | A4 | Monto apertura, desglose por método (`CASH`, `QR`, `CARD`, `TRANSFER`, `INSURANCE`), listado de recibos y vales, esperado vs declarado, diferencia y firmas. |
| **Receta Médica** | `GET /api/prescriptions/:id/pdf` | A4 / Media carta | Datos médico + matrícula profesional, paciente, medicamentos (dosis, frecuencia, duración), QR real (`qrcode`) y firma. |
| **Orden / Resultados de Lab** | `GET /api/lab-orders/:id/pdf` | A4 | Exámenes solicitados, plantilla de resultados estructurados, fecha de validación y firma responsable. |
| **Informe / Resumen HCE** | `GET /api/medical-records/:id/pdf` | A4 | Motivo, signos vitales, diagnósticos CIE-10, tratamiento, estado de firma y fecha. |

### 4.2 Almacenamiento Real de Documentos (`DocumentsModule`)
- Reemplazar el registro de URL plana por subida `multipart/form-data` (`@nestjs/platform-express` `FileInterceptor` + `multer`):
  - Estrategia pluggable `StorageProvider`:
    - `LocalDiskStorageProvider` (default en VPS/Dokploy): guarda en `STORAGE_LOCAL_PATH` (p. ej. `/app/uploads`) bajo ruta aislada `${clinicId}/${patientId}/${uuid}.${ext}`, servido vía endpoint autenticado `GET /api/documents/:id/download` (nunca carpeta pública estática sin auth).
    - `S3StorageProvider` (opcional cuando `S3_ACCESS_KEY` y `S3_BUCKET` están definidos).
  - Validación estricta: whitelist MIME (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`), tamaño máximo `10 MB`, sanitización de nombre de archivo.

---

## 5. Endpoints API Nuevos (Resumen)

```text
# Órdenes de Servicio
GET    /api/service-orders
POST   /api/service-orders
POST   /api/service-orders/from-appointment/:appointmentId
POST   /api/service-orders/from-lab-order/:labOrderId
POST   /api/service-orders/from-prescription/:prescriptionId
GET    /api/service-orders/:id
POST   /api/service-orders/:id/cancel
GET    /api/service-orders/:id/pdf

# Recibos y Comprobantes de Pago
GET    /api/receipts
POST   /api/receipts
GET    /api/receipts/:id
POST   /api/receipts/:id/void
GET    /api/receipts/:id/pdf

# Vales de Caja (Ingresos / Egresos / Devoluciones)
GET    /api/cash-sessions/:id/vouchers
POST   /api/cash-sessions/:id/vouchers
POST   /api/cash-sessions/vouchers/:voucherId/void
GET    /api/cash-sessions/vouchers/:voucherId/pdf
GET    /api/cash-sessions/:id/report/pdf

# Configuración Clínica & Documentos PDF / Uploads
GET/PUT /api/clinic/settings
POST    /api/documents/upload
GET     /api/documents/:id/download
GET     /api/prescriptions/:id/pdf
GET     /api/lab-orders/:id/pdf
GET     /api/medical-records/:id/pdf
```

---

## 6. Interfaz de Usuario (Next.js App Router)

1. **`/billing` → Centro de Cobros, Recibos y Caja (o rutas dedicadas `/service-orders`, `/receipts`):**
   - **Tab 1 — Órdenes de Servicio:** Crear orden desde catálogo/paciente/cita, visualizar saldo, botón directo `"Cobrar / Emitir Recibo"` e imprimir PDF.
   - **Tab 2 — Recibos y Comprobantes:** Listado filtrable por fecha, método (`CASH`, `QR`, `CARD`, `TRANSFER`, `INSURANCE`), estado (`ISSUED`, `VOIDED`); modal de emisión con cálculo automático de cambio en `Bs.` y soporte de pago mixto; botones `"Imprimir Ticket 80mm"` / `"Imprimir A4"` y `"Anular"`.
   - **Tab 3 — Caja y Vales:** Apertura/cierre de caja con arqueo guiado, registro de vales de ingreso/egreso menor y descarga del cierre en PDF.
2. **Integración en Flujos Clínicos:**
   - Botón `"Imprimir Receta (PDF)"` en `/medical-records/[id]`.
   - Botón `"Imprimir Orden/Resultados (PDF)"` en órdenes de laboratorio.
   - Tab `"Documentos"` en `/patients/[id]` con drag-and-drop de subida real (`multipart`), previsualización PDF/imagen y descarga autenticada.
3. **`/settings` — Tab "Clínica y Comprobantes":**
   - Edición de nombre legal, NIT (opcional), dirección, teléfono, pie de comprobante no fiscal y moneda (`BOB` / `Bs.`).

---

## 7. Criterios de Aceptación (SDD-02)

- [ ] Con `ENABLE_FISCAL_INVOICING=false`, ninguna pantalla muestra opciones de facturación SIN ni textos fiscales engañosos.
- [ ] Al generar una Orden de Servicio desde cita/receta/lab y cobrarla en caja, se asignan códigos correlativos únicos `OS-YYYY-NNNNNN` y `REC-YYYY-NNNNNN` sin colisiones bajo peticiones concurrentes.
- [ ] El pago en efectivo calcula el cambio y exige sesión de caja `OPEN`; los pagos por `QR` y `MIXED` se reflejan desglosados en el arqueo de caja.
- [ ] Todos los PDFs (Recibo 80mm/A4, Orden de Servicio, Arqueo de Caja, Receta con QR, Lab, HCE) descargan con `Content-Type: application/pdf` y muestran la moneda `Bs.` y la leyenda no fiscal.
- [ ] Subir un archivo en `/patients/[id]` lo almacena de forma persistente y un usuario de otra clínica recibe `404` al intentar descargarlo.
