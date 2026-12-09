# SDD-04 — Entorno, Dockerización y Despliegue sin Fricción en VPS con Dokploy

> **Skills requeridas:** `turborepo`, `next-best-practices`, `nestjs-best-practices`  
> **Dependencias:** [`00-roadmap-and-skills.md`](./00-roadmap-and-skills.md), [`01-hardening-and-core-fixes.md`](./01-hardening-and-core-fixes.md)  
> **Objetivo:** Garantizar un despliegue repetible, cero-errores y observable en un VPS Linux usando **Dokploy** (Traefik + Docker / Nixpacks), eliminando los fallos históricos de rutas, `.env`, Prisma y Next.js `standalone`.

---

## 1. Diagnóstico de Problemas Actuales para Despliegue

1. **Dependencia obligatoria de `../../.env` en scripts de producción:**
   - `apps/api/package.json` (`"start:prod": "dotenv -e ../../.env -- node dist/main"`) y `apps/web/package.json` (`"start": "dotenv -e ../../.env -- next start"`) usan `dotenv-cli` apuntando a un archivo `.env` que **no existe** dentro de contenedores Dokploy (donde las variables se inyectan en el entorno del contenedor).
2. **Inconsistencia `output: 'standalone'` vs `next start`:**
   - `apps/web/next.config.mjs` declara `output: 'standalone'`, pero `nixpacks.web.toml` ejecuta `pnpm --filter @poli-erp/web start` (`next start`), lo cual ignora la compilación standalone y requiere mantener `node_modules` completos en runtime.
3. **Healthcheck bloqueado:**
   - `GET /api/health` en `apps/api/src/shared/health/health.controller.ts` requiere JWT por el `APP_GUARD` global, provocando reinicios en Dokploy/Traefik si se configura healthcheck HTTP.
4. **Ausencia de `.dockerignore` y Dockerfiles multi-stage:**
   - Sin `.dockerignore`, Docker copia `node_modules`, `.next`, `dist` y `.env` locales al contexto de build.
5. **Logs de error histórico en raíz:**
   - `polierp-api-20260714_165227.log.txt` evidencia fallos previos con `./apps/api/entrypoint.sh` y rutas de binario Prisma.
6. **Binding de red y graceful shutdown:**
   - `apps/api/src/main.ts` debe escuchar explícitamente en `'0.0.0.0'` y habilitar `app.enableShutdownHooks()` para que Prisma cierre conexiones limpiamente en redeploys de Dokploy.

---

## 2. Correcciones en Scripts y Configuración de Aplicaciones

### 2.1 Scripts `package.json` (Desacoplar Producción de `.env` en Disco)
- **`apps/api/package.json`:**
  - Mantener `dotenv -e ../../.env -- ...` **solo** en `dev`, `test`, `test:e2e`.
  - Cambiar `"build": "nest build"` y `"start:prod": "node dist/main"`.
- **`apps/web/package.json`:**
  - Mantener `dotenv -e ../../.env -- ...` **solo** en `dev`.
  - Cambiar `"build": "next build"` y `"start": "next start -H 0.0.0.0 -p ${PORT:-3000}"` (o ejecutar `server.js` en Docker standalone).
- **`packages/database/package.json`:**
  - Agregar variantes sin `dotenv-cli` para producción/CI o usar `dotenv` condicional, p. ej. `"migrate:deploy:ci": "prisma migrate deploy"`.

### 2.2 Bootstrap NestJS (`apps/api/src/main.ts`)
- Habilitar `app.enableShutdownHooks()`.
- Escuchar explícitamente en `'0.0.0.0'`:
  ```ts
  const port = Number(config.get('API_PORT', 3001));
  await app.listen(port, '0.0.0.0');
  ```
- Configurar `CORS_ORIGIN` soportando múltiples orígenes separados por coma (p. ej. `https://app.dominio.com,https://www.dominio.com`) si aplica.
- Healthcheck público (`@Public()` en `HealthController`) + endpoint ligero en web (`/api/health` Route Handler en Next.js o verificación de `/` / `/login`).

---

## 3. Estrategia Principal Recomendada para Dokploy: Dockerfiles Multi-Stage

En Dokploy, usar **Build type: Dockerfile** con `turbo prune` (o copia selectiva de workspace) ofrece 100% determinismo en compilación de Prisma, tamaño mínimo de imagen y compatibilidad total con `output: 'standalone'`.

### 3.1 `.dockerignore` (Raíz del monorepo)
```gitignore
node_modules
**/node_modules
.next
**/.next
dist
**/dist
.turbo
**/.turbo
.git
.env
.env.*
!.env.example
coverage
*.log
*.log.txt
uploads
```

### 3.2 Especificación `apps/api/Dockerfile`
Construcción desde la **raíz del monorepo** (`Build Context: .`, `Dockerfile Path: apps/api/Dockerfile`):
1. **Stage `base`:** `node:20-alpine`, `RUN apk add --no-cache openssl`, activar `corepack enable && corepack prepare pnpm@9.15.4 --activate`.
2. **Stage `builder`:**
   - Copiar `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, `tsconfig.base.json`.
   - Copiar `packages/database/package.json`, `packages/shared/package.json`, `apps/api/package.json`.
   - Ejecutar `pnpm install --frozen-lockfile`.
   - Copiar `packages/database`, `packages/shared`, `apps/api`.
   - Ejecutar **en orden secuencial estricto**:
     ```sh
     pnpm --filter @poli-erp/database exec prisma generate --schema=prisma/schema.prisma
     pnpm --filter @poli-erp/database build
     pnpm --filter @poli-erp/shared build
     pnpm --filter @poli-erp/api build
     ```
3. **Stage `runner`:** `node:20-alpine` (`apk add --no-cache openssl wget`), usuario no-root `nestjs`.
   - Copiar `node_modules` generados (o `pnpm deploy --filter=@poli-erp/api --prod /prod/api` + copiar cliente Prisma generado), `packages/database/prisma`, `packages/database/dist`, `packages/shared/dist`, `apps/api/dist`.
   - Crear directorio `/app/uploads` con permisos para usuario `nestjs` (punto de montaje para volumen Dokploy de documentos).
   - **Script de arranque (`apps/api/docker-entrypoint.sh`):**
     ```sh
     #!/bin/sh
     set -e
     echo "Applying Prisma migrations..."
     npx --no-install prisma migrate deploy --schema=./packages/database/prisma/schema.prisma
     echo "Starting Poli-ERP API..."
     exec node apps/api/dist/main.js
     ```
   - `HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- http://127.0.0.1:${API_PORT:-3001}/api/health || exit 1`.
   - Nota crítica: Verificar en pruebas locales que el binario `prisma` dentro de `runner` se invoque usando la ruta exacta del `node_modules` copiado (p. ej. `./node_modules/.bin/prisma` o `./apps/api/node_modules/.bin/prisma`), evitando repetir el error histórico de `entrypoint.sh`.

### 3.3 Especificación `apps/web/Dockerfile`
Construcción desde la **raíz del monorepo** (`Build Context: .`, `Dockerfile Path: apps/web/Dockerfile`):
1. **Stage `base`:** `node:20-alpine` + `corepack enable && corepack prepare pnpm@9.15.4 --activate`.
2. **Stage `builder`:**
   - Instalar dependencias con `pnpm install --frozen-lockfile`.
   - Declarar `ARG NEXT_PUBLIC_API_URL` y `ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL` **antes** de `next build` (en Next.js las variables `NEXT_PUBLIC_*` se incrustan en el bundle JS durante `build`).
   - Declarar `ARG NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false`.
   - Ejecutar `pnpm --filter @poli-erp/shared build && pnpm --filter @poli-erp/web build`.
3. **Stage `runner`:** `node:20-alpine`, usuario `nextjs` (`UID 1001`).
   - Copiar output `apps/web/.next/standalone` + `apps/web/.next/static` + `apps/web/public` (si existe).
   - `ENV HOSTNAME="0.0.0.0"` y `ENV PORT=3000`.
   - `CMD ["node", "apps/web/server.js"]`.
   - `HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD wget -qO- http://127.0.0.1:${PORT:-3000}/login || exit 1`.

### 3.4 Actualización de Respaldo para Nixpacks (`nixpacks.api.toml` / `nixpacks.web.toml`)
Si se decide mantener Nixpacks como alternativa en Dokploy:
- En `nixpacks.api.toml`: agregar `pkgs = ["openssl"]` en `[phases.setup]` y usar comando directo sin `dotenv-cli`:
  `cmd = "pnpm --filter @poli-erp/database exec prisma migrate deploy --schema=prisma/schema.prisma && node apps/api/dist/main.js"`.
- En `nixpacks.web.toml`: alinear `apps/web/next.config.mjs` o copiar `.next/static` al standalone y ejecutar `HOSTNAME=0.0.0.0 node apps/web/.next/standalone/apps/web/server.js` (si `output: 'standalone'` está activo).

---

## 4. Arquitectura de Despliegue en VPS con Dokploy

```text
Internet (HTTPS / WSS)
        │
  Traefik (Dokploy)
   ├── https://erp.tudominio.com      ──► Servicio Web (Next.js :3000)
   └── https://api.erp.tudominio.com  ──► Servicio API (NestJS :3001)
                                            ├── REST /api/*
                                            ├── Swagger /api/docs (deshabilitar o proteger en prod)
                                            ├── Socket.IO /socket.io/* (namespace /queue)
                                            ├── Volumen: /app/uploads (documentos pacientes)
                                            └── Red interna Docker ──► PostgreSQL 15+ (Dokploy DB)
```

### 4.1 Servicios en el Proyecto Dokploy
1. **Base de datos PostgreSQL 15/16 (Servicio Database en Dokploy):**
   - Volumen persistente para `/var/lib/postgresql/data`.
   - **Backups automáticos:** Configurar en Dokploy *Volume/Database Backups* diarios hacia S3/Backblaze B2 o almacenamiento externo con retención mínima de 14–30 días.
   - Conexión privada vía hostname interno de red Docker (no exponer puerto `5432` a Internet).
2. **Aplicación `poli-erp-api`:**
   - **Source:** Repo Git, branch `main`, Build type `Dockerfile`, Path `apps/api/Dockerfile`, Context `.`.
   - **Volume Mount:** Host/Docker Volume `poli-erp-uploads` → `/app/uploads`.
   - **Variables de entorno obligatorias:**
     ```env
     NODE_ENV=production
     API_PORT=3001
     DATABASE_URL=postgresql://USER:PASSWORD@INTERNAL_PG_HOST:5432/poli_erp?schema=public
     CORS_ORIGIN=https://erp.tudominio.com
     JWT_SECRET=<openssl rand -base64 48>
     JWT_EXPIRES_IN=15m
     JWT_REFRESH_SECRET=<openssl rand -base64 48>
     JWT_REFRESH_EXPIRES_IN=7d
     ENABLE_FISCAL_INVOICING=false
     STORAGE_DRIVER=local
     STORAGE_LOCAL_PATH=/app/uploads
     RATE_LIMIT_TTL=60
     RATE_LIMIT_MAX=100
     ```
   - **Domain & Proxy:** `https://api.erp.tudominio.com` (Puerto interno `3001`, Let's Encrypt HTTPS). Traefik enruta tráfico WebSocket (`Upgrade: websocket`, `Connection: Upgrade`) de forma nativa si el cliente apunta a `https://api.erp.tudominio.com`.
3. **Aplicación `poli-erp-web`:**
   - **Source:** Repo Git, branch `main`, Build type `Dockerfile`, Path `apps/web/Dockerfile`, Context `.`.
   - **Build Args & Env:**
     ```env
     NODE_ENV=production
     PORT=3000
     HOSTNAME=0.0.0.0
     NEXT_PUBLIC_API_URL=https://api.erp.tudominio.com
     NEXT_PUBLIC_ENABLE_FISCAL_INVOICING=false
     ```
   - **Domain:** `https://erp.tudominio.com` (Puerto interno `3000`, Let's Encrypt HTTPS).

### 4.2 Seguridad Operativa en VPS
- Desactivar o proteger Swagger (`/api/docs`) en producción mediante variable `ENABLE_SWAGGER=false`.
- Configurar límites de memoria en contenedores Dokploy (sugerido para VPS típico de 4–8 GB RAM: API `1024MB`, Web `512MB`, Postgres `1024MB`).
- Ejecutar `seed.ts` **una sola vez** en el despliegue inicial (o crear script `seed:prod` idempotente que solo cree la clínica, catálogo CIE-10, Plan de Cuentas Bolivia y un `SUPER_ADMIN` con contraseña rotada desde variable de entorno, nunca contraseñas demo en producción).

---

## 5. Checklist y Criterios de Verificación Post-Despliegue

- [ ] `docker build -f apps/api/Dockerfile .` y `docker build --build-arg NEXT_PUBLIC_API_URL=... -f apps/web/Dockerfile .` compilan localmente sin errores.
- [ ] Al arrancar `poli-erp-api` en Dokploy sobre una BD vacía, `prisma migrate deploy` crea todas las tablas y la API pasa a estado `Healthy`.
- [ ] `curl -i https://api.erp.tudominio.com/api/health` devuelve `200 OK` con `database: "up"`.
- [ ] El frontend carga en `https://erp.tudominio.com/login`, autentica contra la API sin errores de CORS y persiste la sesión al recargar.
- [ ] La pantalla `/queue` establece conexión Socket.IO (`101 Switching Protocols` en `wss://api.erp.tudominio.com/socket.io/...`) y recibe actualizaciones en tiempo real.
- [ ] Subir un documento en `/patients/[id]`, reiniciar el contenedor `poli-erp-api` y volver a descargarlo confirma persistencia real del volumen `/app/uploads`.
- [ ] El respaldo automático de PostgreSQL en Dokploy completa al menos una prueba de backup y restauración exitosa.
