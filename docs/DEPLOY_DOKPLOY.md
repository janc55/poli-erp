# Despliegue en Dokploy (VPS)

Guía operativa para desplegar Poli-ERP con Dockerfiles multi-stage. Nixpacks queda como respaldo.

## 1. Arquitectura

```text
Internet (HTTPS/WSS)
  └── Traefik (Dokploy)
      ├── https://erp.tudominio.com             → Web ERP Next.js :3000
      ├── https://policonsultorio.tudominio.com → Sitio público Next.js :3002
      └── https://api.erp.tudominio.com         → API NestJS :3001
                                             ├── REST /api
                                             ├── Socket.IO /socket.io
                                             ├── /api/health (público)
                                             └── volumen /app/uploads
                                                    │
                                             PostgreSQL 18 (red interna)
```

## 2. Servicios en Dokploy

### 2.1 PostgreSQL

- Crear un servicio **Database → PostgreSQL 18** (imagen `postgres:18-alpine`).
- Volumen persistente en `/var/lib/postgresql`.
  - PostgreSQL 18 cambió `PGDATA` a `/var/lib/postgresql/18/docker`, por lo que el volumen debe montarse en el **directorio padre**.
  - **No** montar el volumen en `/var/lib/postgresql/data`: con la imagen 18 el contenedor no arranca (o, en imágenes antiguas, los datos acaban en un volumen anónimo y se pierden al recrear).
- Verificar dentro del contenedor que la ruta es la correcta:

  ```sh
  docker exec -it <container-db> psql -U <usuario> -d poli_erp -c "SHOW data_directory;"
  # Debe devolver: /var/lib/postgresql/18/docker
  ```

- No exponer el puerto `5432` a Internet.
- Configurar backups diarios a S3/Backblaze B2 con retención de 14–30 días.
- Guardar la URL interna: `postgresql://USER:PASSWORD@INTERNAL_HOST:5432/poli_erp?schema=public`.

> Si ya existiera una base PostgreSQL 15/16/17, no basta con cambiar la imagen: hay que migrarla con `pg_dump`/`pg_restore` o `pg_upgrade` sobre un volumen nuevo. Para una instalación nueva (caso de UNIOR) no aplica.

### 2.2 API (`poli-erp-api`)

- **Source:** repositorio Git, branch `main`.
- **Build type:** Dockerfile.
- **Build context:** `.` (raíz del monorepo).
- **Dockerfile path:** `apps/api/Dockerfile`.
- **Domain:** `https://api.tudominio.com` → puerto interno `3001`.
- **Volume:** `poli-erp-uploads` → `/app/uploads`.
- **Healthcheck HTTP:** `/api/health` (el endpoint es público y consulta la BD).

Variables obligatorias:

Plantilla completa: `.env.production.example`.

```env
NODE_ENV=production
API_PORT=3001
API_URL=https://api.tudominio.com
WEB_URL=https://erp.tudominio.com
DATABASE_URL=postgresql://USER:PASSWORD@INTERNAL_PG_HOST:5432/poli_erp?schema=public
CORS_ORIGIN=https://erp.tudominio.com,https://policonsultorio.tudominio.com
PUBLIC_CLINIC_CODE=UNIOR-MAIN
JWT_SECRET=<openssl rand -base64 48>
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=<openssl rand -base64 48>
JWT_REFRESH_EXPIRES_IN=7d
ENABLE_FISCAL_INVOICING=false
ENABLE_LEGACY_BILLING_WRITES=false
ENABLE_SWAGGER=false
STORAGE_DRIVER=local
STORAGE_LOCAL_PATH=/app/uploads
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100
RESEND_API_KEY=<re_...>
RESEND_FROM_EMAIL=citas@policonsultorio.unior.edu.bo
RESEND_FROM_NAME=Policonsultorio UNIOR
RESEND_REPLY_TO=
NOTIFICATIONS_ENABLED=true
NOTIFICATIONS_DRY_RUN=false
NOTIFICATIONS_RETENTION_DAYS=90
```

Para el primer seed (solo una vez):

```env
SUPER_ADMIN_EMAIL=admin@tudominio.com
SUPER_ADMIN_PASSWORD=<clave-larga-y-única>
SUPER_ADMIN_FIRST_NAME=Administrador
SUPER_ADMIN_LAST_NAME=General
```

El contenedor ejecuta `prisma migrate deploy` automáticamente en `apps/api/docker-entrypoint.sh`.

### 2.3 Web (`poli-erp-web`)

- **Build type:** Dockerfile.
- **Build context:** `.`
- **Dockerfile path:** `apps/web/Dockerfile`.
- **Domain:** `https://erp.tudominio.com` → puerto interno `3000`.
- **Build args** (se incrustan en el bundle, requieren rebuild al cambiar):
  - `NEXT_PUBLIC_API_URL=https://api.tudominio.com`
  - `NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false`
- **Runtime:** `PORT=3000`, `HOSTNAME=0.0.0.0`, `NODE_ENV=production`.
- **Datos del sitio:** noticias y promociones se administran desde el ERP en `/admin` (pestañas **Noticias** y **Promociones**). Requieren los permisos `site-content:read` / `site-content:write`, asignados a `ADMIN` y `SUPER_ADMIN`.

### 2.4 Sitio público (`poli-erp-site`)

- **Build type:** Dockerfile.
- **Build context:** `.` (raíz del monorepo).
- **Dockerfile path:** `apps/site/Dockerfile`.
- **Dominio:** `https://policonsultorio.unior.edu.bo` → puerto interno `3002`.
- **Build args** (se incrustan en el bundle, requieren rebuild al cambiar):
  - `NEXT_PUBLIC_API_URL=https://api.nettidev.com` (o el dominio real de la API)
  - `NEXT_PUBLIC_SITE_URL=https://policonsultorio.unior.edu.bo`
  - `NEXT_PUBLIC_ERP_URL=https://erp.nettidev.com` (o el dominio real del ERP)
- **Runtime:** `PORT=3002`, `HOSTNAME=0.0.0.0`, `NODE_ENV=production`.
- **Redirect:** `/admin/login` del sitio redirige al login del ERP (`NEXT_PUBLIC_ERP_URL/login`).
- **Reserva en línea:** consume `/api/public/booking/*` y `/api/public/news`, `/api/public/promotions`. La API debe tener `CORS_ORIGIN` con el dominio del sitio (no es obligatorio para SSR, pero sí para el wizard de reserva en el navegador).

Para que Traumatología y el resto de especialidades aparezcan en `/citas`, deben existir en el ERP con al menos un médico activo, especialidad asignada y horario configurado. En una instalación nueva, la migración y el seed crean la especialidad `TRAUMA`; el personal debe asignar los médicos y horarios correspondientes.

## 3. Migraciones y seed

El arranque de la API aplica migraciones pendientes:

```sh
prisma migrate deploy --schema=./packages/database/prisma/schema.prisma
```

Seed inicial (idempotente):

```sh
docker compose exec api pnpm --filter @poli-erp/database run seed:prod
```

En Dokploy, ejecutar una sola vez desde la consola del contenedor API o como job:

```sh
pnpm --filter @poli-erp/database run seed:prod
```

El seed de producción:

- crea/actualiza la clínica, permisos, roles, códigos CIE-10 base, plan de cuentas, centros de costo, gestión fiscal y mapeos;
- crea **solo** el `SUPER_ADMIN` definido por variables de entorno;
- **no** crea usuarios demo ni imprime contraseñas demo;
- por defecto **no** crea especialidades, consultorios, servicios, aseguradoras, proveedor, productos ni feriados demo;
- si se define `SEED_DEMO_DATA=true`, carga esos catálogos de ejemplo una sola vez para arrancar más rápido;
- falla si `NODE_ENV=production` y faltan `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD`.

## 4. Build local de imágenes

```sh
docker build -f apps/api/Dockerfile -t poli-erp-api .

docker build \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 \
  --build-arg NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false \
  -f apps/web/Dockerfile -t poli-erp-web .

docker build \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 \
  --build-arg NEXT_PUBLIC_SITE_URL=http://localhost:3002 \
  --build-arg NEXT_PUBLIC_ERP_URL=http://localhost:3000 \
  -f apps/site/Dockerfile -t poli-erp-site .
```

El build del sitio consulta la API para prerenderizar noticias y promociones. Si la API no está accesible durante el build, el sitio compila con contenido vacío y Next.js lo revalida automáticamente cada 5 minutos (`revalidate = 300`). En Dokploy, pasar como build arg la URL pública de la API para que el primer render ya incluya el contenido.

## 5. Smoke local con Docker Compose

```sh
docker compose up -d --build
docker compose exec api pnpm --filter @poli-erp/database run seed:prod
```

Verificaciones:

```sh
curl -i http://localhost:3001/api/health
curl -i http://localhost:3000/login
curl -i http://localhost:3002/
curl -i http://localhost:3001/api/public/news
```

- Health debe devolver `200` y `database: "up"`.
- Login con `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`.
- Probar `/queue` en el navegador y confirmar WebSocket.
- Subir un documento, reiniciar el contenedor API y descargarlo de nuevo:

```sh
docker compose restart api
```

El volumen `api_uploads` debe conservar el archivo.

Detener y limpiar:

```sh
docker compose down
# docker compose down -v   # elimina también la BD y uploads locales
```

## 6. Nixpacks (respaldo)

Si no se usa Dockerfile:

- API: `NIXPACKS_CONFIG_FILE=nixpacks.api.toml`.
- Web: `NIXPACKS_CONFIG_FILE=nixpacks.web.toml`.

Ambos configs ya ejecutan comandos sin `dotenv-cli` y usan las variables inyectadas por Dokploy.

## 7. Backups, monitoreo y operación

Guía completa de respaldo, cifrado, S3/R2/B2, retención y restauración:
[`docs/BACKUPS.md`](./BACKUPS.md).

- Configurar backups diarios de PostgreSQL y uploads con `scripts/backup-all.sh` (cron/job de Dokploy) hacia un bucket privado con versionado/lifecycle.
- Backup manual de respaldo:

```sh
DATABASE_URL='postgresql://...' BACKUP_DIR=/backups sh scripts/backup-postgres.sh
```

- Restauración de prueba:

```sh
DATABASE_URL='postgresql://.../poli_erp_restore' CONFIRM_RESTORE=yes \
  sh scripts/restore-postgres.sh /backups/poli-erp-<timestamp>.dump
```

- Monitoreo: `GET /api/health` cada 60 s y `GET /login` cada 5 min.
- Alertas: caída, 5xx repetidos, backup fallido, disco > 80 %, memoria > 90 %.
- Notificaciones: revisar `/notifications` para correos fallidos. La cola se procesa cada 30 s y reintenta hasta 3 veces. Los logs se eliminan a los 90 días.
- Resend: si los correos fallan, revisar la API key, el dominio verificado y los logs del contenedor API.
- Smoke de producción:

```sh
API_URL=https://api.<dominio> WEB_URL=https://erp.<dominio> \
SMOKE_EMAIL=<admin> SMOKE_PASSWORD=<clave> EXPECT_SWAGGER=false \
node scripts/smoke-prod.mjs
```

Ver `docs/OPERATIONS.md` y `docs/GO_LIVE_CHECKLIST.md`.

## 8. Checklist post-despliegue

- [ ] `docker build` de API y Web termina sin errores.
- [ ] PostgreSQL 18 con `data_directory = /var/lib/postgresql/18/docker`.
- [ ] Persistencia de BD verificada tras recrear el contenedor.
- [ ] API arranca sobre BD vacía y aplica migraciones.
- [ ] `/api/health` devuelve `200` con `database: "up"`.
- [ ] Login funciona contra la API sin errores CORS.
- [ ] La sesión persiste al recargar.
- [ ] `/queue` establece Socket.IO por `wss://`.
- [ ] Un documento subido sobrevive al reinicio del contenedor API.
- [ ] Backup de PostgreSQL ejecutado y restauración probada.
- [ ] `ENABLE_SWAGGER=false` en producción.
- [ ] Contraseñas demo ausentes; `SUPER_ADMIN_PASSWORD` rotada.
- [ ] Límites de memoria sugeridos: API 1024 MB, Web 512 MB, PostgreSQL 1024 MB.
