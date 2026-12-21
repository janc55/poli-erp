-- CreateEnum
CREATE TYPE "ImagingModality" AS ENUM ('X_RAY', 'ULTRASOUND', 'CT', 'MRI', 'MAMMOGRAPHY', 'FLUOROSCOPY', 'OTHER');

-- CreateEnum
CREATE TYPE "ImagingOrderStatus" AS ENUM ('REQUESTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ImagingOrderSource" AS ENUM ('INTERNAL', 'EXTERNAL', 'DIRECT');

-- CreateEnum
CREATE TYPE "ImagingOrderPriority" AS ENUM ('ROUTINE', 'URGENT');

-- CreateEnum
CREATE TYPE "ImagingOrderItemStatus" AS ENUM ('PENDING', 'ACQUIRED', 'VALIDATED');

-- AlterEnum
ALTER TYPE "DocumentSequenceType" ADD VALUE 'IMAGING_ORDER';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'IMAGING_REPORT_READY';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'IMAGING';

-- AlterEnum
ALTER TYPE "ServiceOrderSource" ADD VALUE 'IMAGING_ORDER';

-- AlterTable
ALTER TABLE "notification_messages" ADD COLUMN     "imagingOrderId" TEXT;

-- AlterTable
ALTER TABLE "service_order_items" ADD COLUMN     "imagingStudyTypeId" TEXT;

-- AlterTable
ALTER TABLE "service_orders" ADD COLUMN     "imagingOrderId" TEXT;

-- CreateTable
CREATE TABLE "imaging_study_types" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "modality" "ImagingModality" NOT NULL DEFAULT 'X_RAY',
    "category" TEXT,
    "bodyPart" TEXT,
    "description" TEXT,
    "preparationInstructions" TEXT,
    "durationMinutes" INTEGER,
    "turnaroundHours" INTEGER,
    "requiresMedicalOrder" BOOLEAN NOT NULL DEFAULT true,
    "requiresContrast" BOOLEAN NOT NULL DEFAULT false,
    "requiresPregnancyCheck" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(10,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "serviceCatalogItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "imaging_study_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imaging_study_supplies" (
    "id" TEXT NOT NULL,
    "studyTypeId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imaging_study_supplies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imaging_orders" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "source" "ImagingOrderSource" NOT NULL DEFAULT 'INTERNAL',
    "priority" "ImagingOrderPriority" NOT NULL DEFAULT 'ROUTINE',
    "medicalRecordId" TEXT,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT,
    "requestedByUserId" TEXT NOT NULL,
    "externalDoctorName" TEXT,
    "externalClinicName" TEXT,
    "externalOrderReference" TEXT,
    "clinicalIndication" TEXT,
    "notes" TEXT,
    "status" "ImagingOrderStatus" NOT NULL DEFAULT 'REQUESTED',
    "validatedAt" TIMESTAMP(3),
    "validatedByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "cancelReason" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "deliveredByUserId" TEXT,
    "deliveryMethod" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "imaging_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imaging_order_items" (
    "id" TEXT NOT NULL,
    "imagingOrderId" TEXT NOT NULL,
    "studyTypeId" TEXT NOT NULL,
    "studyCode" TEXT NOT NULL,
    "studyName" TEXT NOT NULL,
    "modality" "ImagingModality" NOT NULL,
    "bodyPart" TEXT,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "status" "ImagingOrderItemStatus" NOT NULL DEFAULT 'PENDING',
    "acquisitionNotes" TEXT,
    "safetyChecklist" JSONB,
    "performedAt" TIMESTAMP(3),
    "performedByUserId" TEXT,
    "suppliesConsumedAt" TIMESTAMP(3),
    "technique" TEXT,
    "findings" TEXT,
    "impression" TEXT,
    "recommendation" TEXT,
    "reportNotes" TEXT,
    "reportedAt" TIMESTAMP(3),
    "reportedByUserId" TEXT,
    "validatedAt" TIMESTAMP(3),
    "validatedByUserId" TEXT,
    "externalStudyUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "imaging_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imaging_order_item_corrections" (
    "id" TEXT NOT NULL,
    "imagingOrderItemId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "previousReport" JSONB NOT NULL,
    "correctedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imaging_order_item_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imaging_study_attachments" (
    "id" TEXT NOT NULL,
    "imagingOrderItemId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imaging_study_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "imaging_study_types_serviceCatalogItemId_key" ON "imaging_study_types"("serviceCatalogItemId");

-- CreateIndex
CREATE INDEX "imaging_study_types_clinicId_isActive_idx" ON "imaging_study_types"("clinicId", "isActive");

-- CreateIndex
CREATE INDEX "imaging_study_types_clinicId_modality_idx" ON "imaging_study_types"("clinicId", "modality");

-- CreateIndex
CREATE UNIQUE INDEX "imaging_study_types_clinicId_code_key" ON "imaging_study_types"("clinicId", "code");

-- CreateIndex
CREATE INDEX "imaging_study_supplies_productId_idx" ON "imaging_study_supplies"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "imaging_study_supplies_studyTypeId_productId_key" ON "imaging_study_supplies"("studyTypeId", "productId");

-- CreateIndex
CREATE INDEX "imaging_orders_clinicId_status_idx" ON "imaging_orders"("clinicId", "status");

-- CreateIndex
CREATE INDEX "imaging_orders_clinicId_patientId_idx" ON "imaging_orders"("clinicId", "patientId");

-- CreateIndex
CREATE INDEX "imaging_orders_clinicId_createdAt_idx" ON "imaging_orders"("clinicId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "imaging_orders_clinicId_orderNumber_key" ON "imaging_orders"("clinicId", "orderNumber");

-- CreateIndex
CREATE INDEX "imaging_order_items_imagingOrderId_idx" ON "imaging_order_items"("imagingOrderId");

-- CreateIndex
CREATE INDEX "imaging_order_items_studyTypeId_idx" ON "imaging_order_items"("studyTypeId");

-- CreateIndex
CREATE INDEX "imaging_order_item_corrections_imagingOrderItemId_idx" ON "imaging_order_item_corrections"("imagingOrderItemId");

-- CreateIndex
CREATE INDEX "imaging_study_attachments_imagingOrderItemId_idx" ON "imaging_study_attachments"("imagingOrderItemId");

-- CreateIndex
CREATE INDEX "notification_messages_imagingOrderId_idx" ON "notification_messages"("imagingOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "service_orders_imagingOrderId_key" ON "service_orders"("imagingOrderId");

-- AddForeignKey
ALTER TABLE "notification_messages" ADD CONSTRAINT "notification_messages_imagingOrderId_fkey" FOREIGN KEY ("imagingOrderId") REFERENCES "imaging_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_types" ADD CONSTRAINT "imaging_study_types_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_types" ADD CONSTRAINT "imaging_study_types_serviceCatalogItemId_fkey" FOREIGN KEY ("serviceCatalogItemId") REFERENCES "service_catalog_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_supplies" ADD CONSTRAINT "imaging_study_supplies_studyTypeId_fkey" FOREIGN KEY ("studyTypeId") REFERENCES "imaging_study_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_supplies" ADD CONSTRAINT "imaging_study_supplies_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_medicalRecordId_fkey" FOREIGN KEY ("medicalRecordId") REFERENCES "medical_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_cancelledByUserId_fkey" FOREIGN KEY ("cancelledByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_orders" ADD CONSTRAINT "imaging_orders_deliveredByUserId_fkey" FOREIGN KEY ("deliveredByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_items" ADD CONSTRAINT "imaging_order_items_imagingOrderId_fkey" FOREIGN KEY ("imagingOrderId") REFERENCES "imaging_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_items" ADD CONSTRAINT "imaging_order_items_studyTypeId_fkey" FOREIGN KEY ("studyTypeId") REFERENCES "imaging_study_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_items" ADD CONSTRAINT "imaging_order_items_performedByUserId_fkey" FOREIGN KEY ("performedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_items" ADD CONSTRAINT "imaging_order_items_reportedByUserId_fkey" FOREIGN KEY ("reportedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_items" ADD CONSTRAINT "imaging_order_items_validatedByUserId_fkey" FOREIGN KEY ("validatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_item_corrections" ADD CONSTRAINT "imaging_order_item_corrections_imagingOrderItemId_fkey" FOREIGN KEY ("imagingOrderItemId") REFERENCES "imaging_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_order_item_corrections" ADD CONSTRAINT "imaging_order_item_corrections_correctedByUserId_fkey" FOREIGN KEY ("correctedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_attachments" ADD CONSTRAINT "imaging_study_attachments_imagingOrderItemId_fkey" FOREIGN KEY ("imagingOrderItemId") REFERENCES "imaging_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imaging_study_attachments" ADD CONSTRAINT "imaging_study_attachments_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_imagingOrderId_fkey" FOREIGN KEY ("imagingOrderId") REFERENCES "imaging_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_items" ADD CONSTRAINT "service_order_items_imagingStudyTypeId_fkey" FOREIGN KEY ("imagingStudyTypeId") REFERENCES "imaging_study_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

