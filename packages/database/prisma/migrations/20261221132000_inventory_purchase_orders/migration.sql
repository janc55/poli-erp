-- Órdenes de compra, vínculo con CxP y backfill de movimientos de apertura.

CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'ORDERED', 'PARTIAL', 'RECEIVED', 'CANCELLED');

CREATE TABLE "purchase_orders" (
  "id" TEXT NOT NULL,
  "clinicId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "orderedById" TEXT NOT NULL,
  "receivedById" TEXT,
  "orderNumber" TEXT NOT NULL,
  "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "expectedDate" DATE,
  "notes" TEXT,
  "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "orderedAt" TIMESTAMP(3),
  "receivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "purchase_order_items" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "unitCost" DECIMAL(10,2) NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "purchase_orders_clinicId_orderNumber_key"
  ON "purchase_orders"("clinicId", "orderNumber");
CREATE INDEX "purchase_orders_clinicId_status_createdAt_idx"
  ON "purchase_orders"("clinicId", "status", "createdAt");
CREATE UNIQUE INDEX "purchase_order_items_orderId_productId_key"
  ON "purchase_order_items"("orderId", "productId");
CREATE INDEX "purchase_order_items_productId_idx"
  ON "purchase_order_items"("productId");

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "clinics"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_supplierId_fkey"
  FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_orderedById_fkey"
  FOREIGN KEY ("orderedById") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_receivedById_fkey"
  FOREIGN KEY ("receivedById") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "purchase_order_items"
  ADD CONSTRAINT "purchase_order_items_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "purchase_orders"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "purchase_order_items"
  ADD CONSTRAINT "purchase_order_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "accounts_payable" ADD COLUMN "purchaseOrderId" TEXT;
CREATE UNIQUE INDEX "accounts_payable_purchaseOrderId_key"
  ON "accounts_payable"("purchaseOrderId");
ALTER TABLE "accounts_payable"
  ADD CONSTRAINT "accounts_payable_purchaseOrderId_fkey"
  FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Los productos existentes con stock y sin kardex reciben un movimiento de apertura.
INSERT INTO "inventory_movements" (
  "id", "productId", "userId", "type", "quantity", "reason", "reference", "createdAt"
)
SELECT
  gen_random_uuid()::text,
  p."id",
  u."id",
  'OPENING'::"InventoryMovementType",
  p."stock",
  'Stock inicial (migración)',
  'APERTURA',
  p."createdAt"
FROM "products" p
JOIN LATERAL (
  SELECT id
  FROM "users"
  WHERE "clinicId" = p."clinicId"
  ORDER BY CASE WHEN "role" = 'SUPER_ADMIN' THEN 0 ELSE 1 END, "createdAt" ASC
  LIMIT 1
) u ON TRUE
WHERE p."stock" > 0
  AND NOT EXISTS (
    SELECT 1 FROM "inventory_movements" m WHERE m."productId" = p."id"
  );
