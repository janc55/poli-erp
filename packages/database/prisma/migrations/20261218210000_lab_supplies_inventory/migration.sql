-- AlterTable
ALTER TABLE "lab_orders" ADD COLUMN     "suppliesConsumedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "lab_exam_supplies" (
    "id" TEXT NOT NULL,
    "examTypeId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_exam_supplies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lab_exam_supplies_productId_idx" ON "lab_exam_supplies"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "lab_exam_supplies_examTypeId_productId_key" ON "lab_exam_supplies"("examTypeId", "productId");

-- AddForeignKey
ALTER TABLE "lab_exam_supplies" ADD CONSTRAINT "lab_exam_supplies_examTypeId_fkey" FOREIGN KEY ("examTypeId") REFERENCES "lab_exam_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_exam_supplies" ADD CONSTRAINT "lab_exam_supplies_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
