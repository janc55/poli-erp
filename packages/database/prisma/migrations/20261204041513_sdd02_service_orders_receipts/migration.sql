-- CreateEnum
CREATE TYPE "ServiceOrderStatus" AS ENUM ('DRAFT', 'PENDING_PAYMENT', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ServiceOrderSource" AS ENUM ('APPOINTMENT', 'CONSULTATION', 'LAB_ORDER', 'PRESCRIPTION', 'DIRECT_SALE');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('ISSUED', 'VOIDED');

-- CreateEnum
CREATE TYPE "CashVoucherType" AS ENUM ('INCOME', 'EXPENSE', 'REFUND');

-- CreateEnum
CREATE TYPE "DocumentSequenceType" AS ENUM ('SERVICE_ORDER', 'RECEIPT', 'CASH_VOUCHER', 'JOURNAL_INCOME', 'JOURNAL_EXPENSE', 'JOURNAL_TRANSFER');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'QR';

-- AlterTable
ALTER TABLE "clinics" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'BOB',
ADD COLUMN     "currencySymbol" TEXT NOT NULL DEFAULT 'Bs.',
ADD COLUMN     "legalName" TEXT,
ADD COLUMN     "locale" TEXT NOT NULL DEFAULT 'es-BO',
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "nit" TEXT,
ADD COLUMN     "nonFiscalFooter" TEXT NOT NULL DEFAULT 'DOCUMENTO DE CONTROL INTERNO — NO VÁLIDO PARA CRÉDITO FISCAL',
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'America/La_Paz';

-- CreateTable
CREATE TABLE "document_sequences" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "type" "DocumentSequenceType" NOT NULL,
    "year" INTEGER NOT NULL,
    "prefix" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_orders" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "medicalRecordId" TEXT,
    "labOrderId" TEXT,
    "prescriptionId" TEXT,
    "createdById" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "source" "ServiceOrderSource" NOT NULL DEFAULT 'DIRECT_SALE',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "insuranceCovered" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "patientPayable" DECIMAL(12,2) NOT NULL,
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(12,2) NOT NULL,
    "status" "ServiceOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "notes" TEXT,
    "cancellationReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_order_items" (
    "id" TEXT NOT NULL,
    "serviceOrderId" TEXT NOT NULL,
    "serviceCatalogItemId" TEXT,
    "productId" TEXT,
    "labExamTypeId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "service_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_receipts" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "serviceOrderId" TEXT,
    "patientId" TEXT NOT NULL,
    "cashSessionId" TEXT,
    "issuedById" TEXT NOT NULL,
    "voidedById" TEXT,
    "receiptNumber" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BOB',
    "amount" DECIMAL(12,2) NOT NULL,
    "receivedAmount" DECIMAL(12,2),
    "changeAmount" DECIMAL(12,2),
    "method" "PaymentMethod" NOT NULL,
    "paymentDetails" JSONB,
    "reference" TEXT,
    "concept" TEXT NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'ISSUED',
    "voidReason" TEXT,
    "voidedAt" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "journalEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_vouchers" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "cashSessionId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "voucherNumber" TEXT NOT NULL,
    "type" "CashVoucherType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "beneficiary" TEXT NOT NULL,
    "concept" TEXT NOT NULL,
    "reference" TEXT,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'ISSUED',
    "voidReason" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "journalEntryId" TEXT,

    CONSTRAINT "cash_vouchers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_sequences_clinicId_type_year_key" ON "document_sequences"("clinicId", "type", "year");

-- CreateIndex
CREATE UNIQUE INDEX "service_orders_appointmentId_key" ON "service_orders"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "service_orders_labOrderId_key" ON "service_orders"("labOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "service_orders_prescriptionId_key" ON "service_orders"("prescriptionId");

-- CreateIndex
CREATE INDEX "service_orders_clinicId_status_createdAt_idx" ON "service_orders"("clinicId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "service_orders_patientId_createdAt_idx" ON "service_orders"("patientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "service_orders_clinicId_orderNumber_key" ON "service_orders"("clinicId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipts_journalEntryId_key" ON "payment_receipts"("journalEntryId");

-- CreateIndex
CREATE INDEX "payment_receipts_clinicId_issuedAt_idx" ON "payment_receipts"("clinicId", "issuedAt");

-- CreateIndex
CREATE INDEX "payment_receipts_cashSessionId_status_idx" ON "payment_receipts"("cashSessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipts_clinicId_receiptNumber_key" ON "payment_receipts"("clinicId", "receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "cash_vouchers_journalEntryId_key" ON "cash_vouchers"("journalEntryId");

-- CreateIndex
CREATE INDEX "cash_vouchers_cashSessionId_type_idx" ON "cash_vouchers"("cashSessionId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "cash_vouchers_clinicId_voucherNumber_key" ON "cash_vouchers"("clinicId", "voucherNumber");

-- AddForeignKey
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_medicalRecordId_fkey" FOREIGN KEY ("medicalRecordId") REFERENCES "medical_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "lab_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_items" ADD CONSTRAINT "service_order_items_serviceOrderId_fkey" FOREIGN KEY ("serviceOrderId") REFERENCES "service_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_items" ADD CONSTRAINT "service_order_items_serviceCatalogItemId_fkey" FOREIGN KEY ("serviceCatalogItemId") REFERENCES "service_catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_items" ADD CONSTRAINT "service_order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_items" ADD CONSTRAINT "service_order_items_labExamTypeId_fkey" FOREIGN KEY ("labExamTypeId") REFERENCES "lab_exam_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_serviceOrderId_fkey" FOREIGN KEY ("serviceOrderId") REFERENCES "service_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "cash_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_vouchers" ADD CONSTRAINT "cash_vouchers_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_vouchers" ADD CONSTRAINT "cash_vouchers_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_vouchers" ADD CONSTRAINT "cash_vouchers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
