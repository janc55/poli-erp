-- Estandarización del catálogo de servicios:
-- área explícita + código generado con prefijo de área.

CREATE TYPE "ServiceArea" AS ENUM (
  'LABORATORY',
  'IMAGING',
  'CONSULTATION',
  'PROCEDURE',
  'OTHER'
);

ALTER TABLE "service_catalog_items"
  ADD COLUMN "area" "ServiceArea" NOT NULL DEFAULT 'OTHER';

-- Clasificar los códigos existentes antes de regenerarlos.
UPDATE "service_catalog_items"
SET "area" = CASE
  WHEN "code" LIKE 'CONS%' THEN 'CONSULTATION'::"ServiceArea"
  WHEN "code" LIKE 'LAB%' THEN 'LABORATORY'::"ServiceArea"
  WHEN "code" LIKE 'IMG%' OR "code" = 'ECG' THEN 'IMAGING'::"ServiceArea"
  WHEN "code" LIKE 'PRO%' OR "code" IN ('INY', 'CURAC') THEN 'PROCEDURE'::"ServiceArea"
  ELSE 'OTHER'::"ServiceArea"
END;

-- Regenerar todos los códigos con el formato AREA-XXXXXX.
DO $$
DECLARE
  item RECORD;
  prefix TEXT;
  candidate TEXT;
BEGIN
  FOR item IN
    SELECT "id", "clinicId", "area"
    FROM "service_catalog_items"
  LOOP
    prefix := CASE item."area"
      WHEN 'LABORATORY' THEN 'LAB'
      WHEN 'IMAGING' THEN 'IMG'
      WHEN 'CONSULTATION' THEN 'CON'
      WHEN 'PROCEDURE' THEN 'PRO'
      ELSE 'OTR'
    END;

    LOOP
      candidate := prefix || '-' || upper(
        substr(
          translate(
            md5(random()::text || clock_timestamp()::text || item."id"),
            '01',
            '23'
          ),
          1,
          6
        )
      );

      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM "service_catalog_items"
        WHERE "clinicId" = item."clinicId"
          AND "code" = candidate
      );
    END LOOP;

    UPDATE "service_catalog_items"
    SET "code" = candidate
    WHERE "id" = item."id";
  END LOOP;
END $$;

CREATE INDEX "service_catalog_items_clinicId_area_idx"
  ON "service_catalog_items"("clinicId", "area");
