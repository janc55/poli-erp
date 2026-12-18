-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'LAB_RESULT_READY';

-- AlterTable
ALTER TABLE "notification_messages" ADD COLUMN     "labOrderId" TEXT;

-- CreateTable
CREATE TABLE "lab_order_item_corrections" (
    "id" TEXT NOT NULL,
    "labOrderItemId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "previousResults" JSONB NOT NULL,
    "previousResultNotes" TEXT,
    "correctedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_order_item_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lab_order_item_corrections_labOrderItemId_idx" ON "lab_order_item_corrections"("labOrderItemId");

-- CreateIndex
CREATE INDEX "notification_messages_labOrderId_idx" ON "notification_messages"("labOrderId");

-- AddForeignKey
ALTER TABLE "notification_messages" ADD CONSTRAINT "notification_messages_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "lab_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_order_item_corrections" ADD CONSTRAINT "lab_order_item_corrections_labOrderItemId_fkey" FOREIGN KEY ("labOrderItemId") REFERENCES "lab_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_order_item_corrections" ADD CONSTRAINT "lab_order_item_corrections_correctedByUserId_fkey" FOREIGN KEY ("correctedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
