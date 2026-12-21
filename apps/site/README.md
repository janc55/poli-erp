# Sitio público — Policonsultorio UNIOR

Sitio web público independiente (`@poli-erp/site`) construido con Next.js App Router, TypeScript y Tailwind CSS. Consume la API pública de Poli-ERP para noticias, promociones y reserva de citas en línea.

## Desarrollo local

Requisitos: Node 22+, pnpm 9+, API de Poli-ERP corriendo en `http://localhost:3001` y PostgreSQL con migraciones/seed aplicados.

```sh
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev:api   # puerto 3001
pnpm dev:site  # http://localhost:3002
```

Variables relevantes en el `.env` de la raíz:

```env
CORS_ORIGIN="http://localhost:3000,http://localhost:3002"
NEXT_PUBLIC_API_URL="http://localhost:3001"
NEXT_PUBLIC_SITE_URL="http://localhost:3002"
NEXT_PUBLIC_ERP_URL="http://localhost:3000"
```

`NEXT_PUBLIC_*` se incrusta en el build; si cambian, hay que reconstruir.

## Rutas principales

- `/` — Inicio
- `/servicios` y `/servicios/[slug]` — Especialidades y servicios de apoyo diagnóstico
- `/nosotros`
- `/noticias` y `/noticias/[slug]` — Contenido dinámico administrado desde el ERP
- `/promociones` — Promociones vigentes administradas desde el ERP
- `/citas` — Reserva en línea (especialidad → médico → fecha/hora → datos del paciente)
- `/contacto`
- `/privacidad`
- `/admin/login` — Redirige al login del ERP (`NEXT_PUBLIC_ERP_URL/login`)

## Contenido y reserva

- El contenido institucional (servicios, contacto, FAQ, texto de nosotros/privacidad) vive versionado en `src/content`.
- Noticias y promociones se cargan desde `/api/public/news` y `/api/public/promotions` con revalidación de 5 minutos.
- La reserva usa `/api/public/booking/specialties`, `/doctors`, `/availability` y `POST /appointments`.
- Solo aparecen especialidades activas con médicos activos asignados y horarios configurados. En desarrollo, el seed asigna un médico demo a Traumatología.
- La API debe permitir el origen del sitio en `CORS_ORIGIN` para las llamadas del navegador en el wizard de reserva.
- La dirección visual (clara, roja y fotográfica, sin negro dominante) está documentada en `DESIGN.md`; las fotos, sus nombres y cómo cargarlas están en `IMAGES.md`.

## Calidad

```sh
pnpm --filter @poli-erp/site lint
pnpm --filter @poli-erp/site typecheck
pnpm --filter @poli-erp/site build:local
```

El sitio incluye metadatos por página, canonical, Open Graph, JSON-LD (`MedicalClinic`, `Service`, `FAQPage`, `NewsArticle`), `sitemap.xml`, `robots.txt`, manifest y estilos accesibles con soporte de `prefers-reduced-motion`.

## Despliegue

El Dockerfile multi-stage se construye desde la raíz del monorepo:

```sh
docker build \
  --build-arg NEXT_PUBLIC_API_URL=https://api.nettidev.com \
  --build-arg NEXT_PUBLIC_SITE_URL=https://policonsultorio.unior.edu.bo \
  --build-arg NEXT_PUBLIC_ERP_URL=https://erp.nettidev.com \
  -f apps/site/Dockerfile -t poli-erp-site .
```

En Dokploy: build por Dockerfile, contexto `.`, puerto interno `3002`, dominio `policonsultorio.unior.edu.bo`. Ver `docs/DEPLOY_DOKPLOY.md`.
