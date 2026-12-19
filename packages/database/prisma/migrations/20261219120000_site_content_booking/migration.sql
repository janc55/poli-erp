-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "bookedOnline" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "news_articles" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT,
    "content" TEXT NOT NULL,
    "coverImageUrl" TEXT,
    "category" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "shortDescription" TEXT NOT NULL,
    "fullDescription" TEXT,
    "imageUrl" TEXT,
    "discountPercentage" DECIMAL(5,2),
    "validityNotes" TEXT,
    "startDate" DATE,
    "endDate" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "news_articles_clinicId_published_publishedAt_idx" ON "news_articles"("clinicId", "published", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_clinicId_slug_key" ON "news_articles"("clinicId", "slug");

-- CreateIndex
CREATE INDEX "promotions_clinicId_isActive_startDate_endDate_idx" ON "promotions"("clinicId", "isActive", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "promotions_clinicId_slug_key" ON "promotions"("clinicId", "slug");

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permisos del sitio público
INSERT INTO "permissions" ("id", "code", "module", "action", "createdAt") VALUES
  (gen_random_uuid(), 'site-content:read', 'site-content', 'READ', NOW()),
  (gen_random_uuid(), 'site-content:write', 'site-content', 'WRITE', NOW())
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permissionId")
SELECT gen_random_uuid(), r.role::"Role", p."id"
FROM (VALUES ('SUPER_ADMIN'), ('ADMIN')) AS r(role)
JOIN "permissions" p ON p."code" IN ('site-content:read', 'site-content:write')
ON CONFLICT ("role", "permissionId") DO NOTHING;

-- Traumaología para reservas en línea (se agrega a cada sede que no la tenga)
INSERT INTO "specialties" ("id", "clinicId", "name", "code", "description", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid(), c."id", 'Traumatología', 'TRAUMA',
       'Diagnóstico y tratamiento de lesiones del sistema musculoesquelético',
       true, NOW(), NOW()
FROM "clinics" c
WHERE NOT EXISTS (
  SELECT 1 FROM "specialties" s WHERE s."clinicId" = c."id" AND s."code" = 'TRAUMA'
);
