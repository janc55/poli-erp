-- Aislar proveedores por clínica (multi-sede).
-- Los proveedores existentes se asignan a la clínica de sus productos o,
-- si no tienen productos, a la primera clínica creada.

ALTER TABLE "suppliers" ADD COLUMN "clinicId" TEXT;

UPDATE "suppliers" s
SET "clinicId" = COALESCE(
  (
    SELECT p."clinicId"
    FROM "products" p
    WHERE p."supplierId" = s."id"
    ORDER BY p."createdAt" ASC
    LIMIT 1
  ),
  (
    SELECT c."id"
    FROM "clinics" c
    ORDER BY c."createdAt" ASC
    LIMIT 1
  )
);

ALTER TABLE "suppliers" ALTER COLUMN "clinicId" SET NOT NULL;

DROP INDEX IF EXISTS "suppliers_code_key";

CREATE UNIQUE INDEX "suppliers_clinicId_code_key" ON "suppliers"("clinicId", "code");
CREATE INDEX "suppliers_clinicId_isActive_idx" ON "suppliers"("clinicId", "isActive");

ALTER TABLE "suppliers"
  ADD CONSTRAINT "suppliers_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "clinics"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
