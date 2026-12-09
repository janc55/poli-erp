-- Añadir columnas de multi-sede y fecha de cola a queue_entries.
ALTER TABLE "queue_entries" ADD COLUMN "clinicId" TEXT;
ALTER TABLE "queue_entries" ADD COLUMN "queueDate" DATE;

-- Backfill desde la cita asociada.
UPDATE "queue_entries" qe
SET "clinicId" = a."clinicId",
    "queueDate" = qe."checkedInAt"::date
FROM "appointments" a
WHERE a."id" = qe."appointmentId";

-- No debería quedar ninguna fila sin cita válida (FK), pero evitamos
-- que la migración falle de forma silenciosa en datos inconsistentes.
DELETE FROM "queue_entries"
WHERE "clinicId" IS NULL OR "queueDate" IS NULL;

-- Renumerar turnos existentes por clínica + especialidad + día para poder
-- crear la restricción única sin colisiones históricas.
WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "clinicId", "specialtyId", "queueDate"
      ORDER BY "checkedInAt", "id"
    ) AS rn
  FROM "queue_entries"
)
UPDATE "queue_entries" qe
SET "turnNumber" = ranked.rn
FROM ranked
WHERE qe."id" = ranked."id"
  AND qe."turnNumber" <> ranked.rn;

ALTER TABLE "queue_entries" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "queue_entries" ALTER COLUMN "queueDate" SET NOT NULL;

CREATE UNIQUE INDEX "queue_entries_clinicId_specialtyId_queueDate_turnNumber_key"
  ON "queue_entries"("clinicId", "specialtyId", "queueDate", "turnNumber");

CREATE INDEX "queue_entries_clinicId_queueDate_status_idx"
  ON "queue_entries"("clinicId", "queueDate", "status");

ALTER TABLE "queue_entries"
  ADD CONSTRAINT "queue_entries_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "clinics"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
