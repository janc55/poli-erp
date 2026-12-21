-- Conteos físicos de inventario.

CREATE TYPE "InventoryCountStatus" AS ENUM ('DRAFT', 'APPLIED', 'CANCELLED');

CREATE TABLE "inventory_counts" (
  "id" TEXT NOT NULL,
  "clinicId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "appliedById" TEXT,
  "status" "InventoryCountStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "appliedAt" TIMESTAMP(3),
  CONSTRAINT "inventory_counts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_count_items" (
  "id" TEXT NOT NULL,
  "countId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "expectedStock" INTEGER NOT NULL,
  "countedStock" INTEGER,
  "difference" INTEGER,
  "notes" TEXT,
  CONSTRAINT "inventory_count_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_count_items_countId_productId_key"
  ON "inventory_count_items"("countId", "productId");
CREATE INDEX "inventory_count_items_productId_idx"
  ON "inventory_count_items"("productId");
CREATE INDEX "inventory_counts_clinicId_status_createdAt_idx"
  ON "inventory_counts"("clinicId", "status", "createdAt");

ALTER TABLE "inventory_counts"
  ADD CONSTRAINT "inventory_counts_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "clinics"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "inventory_counts"
  ADD CONSTRAINT "inventory_counts_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "inventory_counts"
  ADD CONSTRAINT "inventory_counts_appliedById_fkey"
  FOREIGN KEY ("appliedById") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "inventory_count_items"
  ADD CONSTRAINT "inventory_count_items_countId_fkey"
  FOREIGN KEY ("countId") REFERENCES "inventory_counts"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "inventory_count_items"
  ADD CONSTRAINT "inventory_count_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
