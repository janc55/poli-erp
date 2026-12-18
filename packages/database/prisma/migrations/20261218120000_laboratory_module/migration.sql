-- CreateEnum
CREATE TYPE "LabOrderSource" AS ENUM ('INTERNAL', 'EXTERNAL', 'DIRECT');

-- CreateEnum
CREATE TYPE "LabOrderPriority" AS ENUM ('ROUTINE', 'URGENT');

-- CreateEnum
CREATE TYPE "LabOrderItemStatus" AS ENUM ('PENDING', 'ENTERED', 'VALIDATED');

-- CreateEnum
CREATE TYPE "LabResultFlag" AS ENUM ('NORMAL', 'LOW', 'HIGH', 'CRITICAL_LOW', 'CRITICAL_HIGH', 'ABNORMAL');

-- CreateEnum
CREATE TYPE "LabValueType" AS ENUM ('NUMBER', 'TEXT', 'SELECT', 'BOOLEAN');

-- AlterEnum
ALTER TYPE "DocumentSequenceType" ADD VALUE 'LAB_ORDER';

-- DropForeignKey
ALTER TABLE "lab_orders" DROP CONSTRAINT "lab_orders_doctorId_fkey";

-- DropForeignKey
ALTER TABLE "lab_orders" DROP CONSTRAINT "lab_orders_medicalRecordId_fkey";

-- DropIndex
DROP INDEX "lab_exam_types_code_key";

-- DropIndex
DROP INDEX "lab_orders_patientId_status_idx";

-- AlterTable
ALTER TABLE "lab_exam_types" DROP COLUMN "template",
ADD COLUMN     "clinicId" TEXT,
ADD COLUMN     "loincCode" TEXT,
ADD COLUMN     "method" TEXT,
ADD COLUMN     "requiresMedicalOrder" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sampleType" TEXT,
ADD COLUMN     "serviceCatalogItemId" TEXT,
ADD COLUMN     "turnaroundHours" INTEGER,
ADD COLUMN     "updatedAt" TIMESTAMP(3);

UPDATE "lab_exam_types"
SET "clinicId" = COALESCE("clinicId", (SELECT "id" FROM "clinics" ORDER BY "createdAt" LIMIT 1)),
    "updatedAt" = COALESCE("updatedAt", NOW());

ALTER TABLE "lab_exam_types"
ALTER COLUMN "clinicId" SET NOT NULL,
ALTER COLUMN "updatedAt" SET NOT NULL;

-- AlterTable
ALTER TABLE "lab_order_items" DROP COLUMN "completedAt",
DROP COLUMN "result",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "enteredAt" TIMESTAMP(3),
ADD COLUMN     "enteredByUserId" TEXT,
ADD COLUMN     "examCode" TEXT,
ADD COLUMN     "examName" TEXT,
ADD COLUMN     "sampleType" TEXT,
ADD COLUMN     "status" "LabOrderItemStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "unitPrice" DECIMAL(10,2),
ADD COLUMN     "updatedAt" TIMESTAMP(3),
ADD COLUMN     "validatedAt" TIMESTAMP(3),
ADD COLUMN     "validatedByUserId" TEXT;

UPDATE "lab_order_items" li
SET "examCode" = COALESCE(li."examCode", (SELECT et."code" FROM "lab_exam_types" et WHERE et."id" = li."examTypeId"), 'LEGACY'),
    "examName" = COALESCE(li."examName", (SELECT et."name" FROM "lab_exam_types" et WHERE et."id" = li."examTypeId"), 'Examen'),
    "unitPrice" = COALESCE(li."unitPrice", (SELECT et."price" FROM "lab_exam_types" et WHERE et."id" = li."examTypeId"), 0),
    "updatedAt" = COALESCE(li."updatedAt", NOW());

ALTER TABLE "lab_order_items"
ALTER COLUMN "examCode" SET NOT NULL,
ALTER COLUMN "examName" SET NOT NULL,
ALTER COLUMN "unitPrice" SET NOT NULL,
ALTER COLUMN "updatedAt" SET NOT NULL;

-- AlterTable
ALTER TABLE "lab_orders" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledByUserId" TEXT,
ADD COLUMN     "clinicId" TEXT,
ADD COLUMN     "collectedAt" TIMESTAMP(3),
ADD COLUMN     "collectedByUserId" TEXT,
ADD COLUMN     "collectionNotes" TEXT,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "deliveredByUserId" TEXT,
ADD COLUMN     "deliveryMethod" TEXT,
ADD COLUMN     "externalClinicName" TEXT,
ADD COLUMN     "externalDoctorName" TEXT,
ADD COLUMN     "externalOrderReference" TEXT,
ADD COLUMN     "orderNumber" TEXT,
ADD COLUMN     "priority" "LabOrderPriority" NOT NULL DEFAULT 'ROUTINE',
ADD COLUMN     "requestedByUserId" TEXT,
ADD COLUMN     "source" "LabOrderSource" NOT NULL DEFAULT 'INTERNAL',
ADD COLUMN     "validatedAt" TIMESTAMP(3),
ADD COLUMN     "validatedByUserId" TEXT,
ALTER COLUMN "medicalRecordId" DROP NOT NULL,
ALTER COLUMN "doctorId" DROP NOT NULL;

UPDATE "lab_orders" lo
SET "clinicId" = COALESCE(
        lo."clinicId",
        (SELECT mr."clinicId" FROM "medical_records" mr WHERE mr."id" = lo."medicalRecordId"),
        (SELECT "id" FROM "clinics" ORDER BY "createdAt" LIMIT 1)
    ),
    "orderNumber" = COALESCE(lo."orderNumber", 'LAB-LEGACY-' || substr(lo."id", 1, 8)),
    "requestedByUserId" = COALESCE(lo."requestedByUserId", lo."doctorId");

ALTER TABLE "lab_orders"
ALTER COLUMN "clinicId" SET NOT NULL,
ALTER COLUMN "orderNumber" SET NOT NULL,
ALTER COLUMN "requestedByUserId" SET NOT NULL;

-- CreateTable
CREATE TABLE "lab_exam_analytes" (
    "id" TEXT NOT NULL,
    "examTypeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT,
    "valueType" "LabValueType" NOT NULL DEFAULT 'NUMBER',
    "options" JSONB,
    "referenceMin" DECIMAL(12,4),
    "referenceMax" DECIMAL(12,4),
    "referenceText" TEXT,
    "criticalMin" DECIMAL(12,4),
    "criticalMax" DECIMAL(12,4),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_exam_analytes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_results" (
    "id" TEXT NOT NULL,
    "labOrderItemId" TEXT NOT NULL,
    "analyteId" TEXT NOT NULL,
    "analyteCode" TEXT NOT NULL,
    "analyteName" TEXT NOT NULL,
    "unit" TEXT,
    "valueNumeric" DECIMAL(12,4),
    "valueText" TEXT,
    "flag" "LabResultFlag",
    "referenceText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lab_exam_analytes_examTypeId_sortOrder_idx" ON "lab_exam_analytes"("examTypeId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "lab_exam_analytes_examTypeId_code_key" ON "lab_exam_analytes"("examTypeId", "code");

-- CreateIndex
CREATE INDEX "lab_results_analyteId_idx" ON "lab_results"("analyteId");

-- CreateIndex
CREATE UNIQUE INDEX "lab_results_labOrderItemId_analyteId_key" ON "lab_results"("labOrderItemId", "analyteId");

-- CreateIndex
CREATE UNIQUE INDEX "lab_exam_types_serviceCatalogItemId_key" ON "lab_exam_types"("serviceCatalogItemId");

-- CreateIndex
CREATE INDEX "lab_exam_types_clinicId_isActive_idx" ON "lab_exam_types"("clinicId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "lab_exam_types_clinicId_code_key" ON "lab_exam_types"("clinicId", "code");

-- CreateIndex
CREATE INDEX "lab_order_items_labOrderId_idx" ON "lab_order_items"("labOrderId");

-- CreateIndex
CREATE INDEX "lab_order_items_examTypeId_idx" ON "lab_order_items"("examTypeId");

-- CreateIndex
CREATE INDEX "lab_orders_clinicId_status_idx" ON "lab_orders"("clinicId", "status");

-- CreateIndex
CREATE INDEX "lab_orders_clinicId_patientId_idx" ON "lab_orders"("clinicId", "patientId");

-- CreateIndex
CREATE INDEX "lab_orders_clinicId_createdAt_idx" ON "lab_orders"("clinicId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "lab_orders_clinicId_orderNumber_key" ON "lab_orders"("clinicId", "orderNumber");

-- AddForeignKey
ALTER TABLE "lab_exam_types" ADD CONSTRAINT "lab_exam_types_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_exam_types" ADD CONSTRAINT "lab_exam_types_serviceCatalogItemId_fkey" FOREIGN KEY ("serviceCatalogItemId") REFERENCES "service_catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_exam_analytes" ADD CONSTRAINT "lab_exam_analytes_examTypeId_fkey" FOREIGN KEY ("examTypeId") REFERENCES "lab_exam_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_medicalRecordId_fkey" FOREIGN KEY ("medicalRecordId") REFERENCES "medical_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_collectedByUserId_fkey" FOREIGN KEY ("collectedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_cancelledByUserId_fkey" FOREIGN KEY ("cancelledByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_deliveredByUserId_fkey" FOREIGN KEY ("deliveredByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_order_items" ADD CONSTRAINT "lab_order_items_enteredByUserId_fkey" FOREIGN KEY ("enteredByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_order_items" ADD CONSTRAINT "lab_order_items_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_labOrderItemId_fkey" FOREIGN KEY ("labOrderItemId") REFERENCES "lab_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_analyteId_fkey" FOREIGN KEY ("analyteId") REFERENCES "lab_exam_analytes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Permisos del módulo de laboratorio
INSERT INTO "permissions" ("id", "code", "module", "action", "createdAt") VALUES
  (gen_random_uuid(), 'laboratory:read', 'laboratory', 'READ', NOW()),
  (gen_random_uuid(), 'laboratory:request', 'laboratory', 'WRITE', NOW()),
  (gen_random_uuid(), 'laboratory:collect', 'laboratory', 'WRITE', NOW()),
  (gen_random_uuid(), 'laboratory:process', 'laboratory', 'WRITE', NOW()),
  (gen_random_uuid(), 'laboratory:validate', 'laboratory', 'WRITE', NOW()),
  (gen_random_uuid(), 'laboratory:manage', 'laboratory', 'WRITE', NOW()),
  (gen_random_uuid(), 'laboratory:cancel', 'laboratory', 'DELETE', NOW()),
  (gen_random_uuid(), 'laboratory:deliver', 'laboratory', 'WRITE', NOW())
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permissionId")
SELECT gen_random_uuid(), r.role::"Role", p."id"
FROM (VALUES ('SUPER_ADMIN'), ('ADMIN')) AS r(role)
JOIN "permissions" p ON p."code" IN (
  'laboratory:read', 'laboratory:request', 'laboratory:collect',
  'laboratory:process', 'laboratory:validate', 'laboratory:manage',
  'laboratory:cancel', 'laboratory:deliver'
)
ON CONFLICT ("role", "permissionId") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permissionId")
SELECT gen_random_uuid(), r.role::"Role", p."id"
FROM (VALUES ('DOCTOR'), ('RECEPTION'), ('ACCOUNTING'), ('LAB'), ('NURSE')) AS r(role)
JOIN "permissions" p ON
  (r.role = 'DOCTOR' AND p."code" IN ('laboratory:read', 'laboratory:request')) OR
  (r.role = 'RECEPTION' AND p."code" IN ('laboratory:read', 'laboratory:request', 'laboratory:deliver')) OR
  (r.role = 'ACCOUNTING' AND p."code" = 'laboratory:read') OR
  (r.role = 'NURSE' AND p."code" = 'laboratory:read') OR
  (r.role = 'LAB' AND p."code" IN (
    'laboratory:read', 'laboratory:collect', 'laboratory:process',
    'laboratory:validate', 'laboratory:cancel', 'laboratory:deliver'
  ))
ON CONFLICT ("role", "permissionId") DO NOTHING;
