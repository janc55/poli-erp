-- Buzón interno de contactos recibidos desde el sitio público.

CREATE TYPE "ContactMessageStatus" AS ENUM ('NEW', 'READ', 'ATTENDED', 'ARCHIVED');

CREATE TABLE "contact_messages" (
  "id" TEXT NOT NULL,
  "clinicId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "service" TEXT NOT NULL,
  "message" TEXT,
  "status" "ContactMessageStatus" NOT NULL DEFAULT 'NEW',
  "notes" TEXT,
  "readAt" TIMESTAMP(3),
  "attendedAt" TIMESTAMP(3),
  "handledById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "contact_messages_clinicId_status_createdAt_idx"
  ON "contact_messages"("clinicId", "status", "createdAt");

ALTER TABLE "contact_messages"
  ADD CONSTRAINT "contact_messages_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "clinics"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "contact_messages"
  ADD CONSTRAINT "contact_messages_handledById_fkey"
  FOREIGN KEY ("handledById") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Permisos para el buzón de contactos (recepción y administración).
INSERT INTO "permissions" ("id", "code", "module", "action", "description", "createdAt")
SELECT gen_random_uuid()::text, 'contacts:read', 'contacts', 'READ', 'Ver buzón de contactos del sitio', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "permissions" WHERE "code" = 'contacts:read');

INSERT INTO "permissions" ("id", "code", "module", "action", "description", "createdAt")
SELECT gen_random_uuid()::text, 'contacts:write', 'contacts', 'WRITE', 'Gestionar contacto del sitio', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "permissions" WHERE "code" = 'contacts:write');

INSERT INTO "role_permissions" ("id", "role", "permissionId")
SELECT gen_random_uuid()::text, r.role, p."id"
FROM (VALUES ('SUPER_ADMIN'::"Role"), ('ADMIN'::"Role"), ('RECEPTION'::"Role")) AS r(role)
CROSS JOIN "permissions" p
WHERE p."code" IN ('contacts:read', 'contacts:write')
  AND NOT EXISTS (
    SELECT 1 FROM "role_permissions" rp
    WHERE rp."role" = r.role AND rp."permissionId" = p."id"
  );
