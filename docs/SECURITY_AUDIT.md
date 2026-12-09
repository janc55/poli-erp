# Auditoría de seguridad — Fase 13

**Fecha:** 2026-12-04  
**Alcance:** API NestJS, Web Next.js, autenticación, RBAC, aislamiento multi-sede, WebSocket, uploads, cabeceras, rate limiting y dependencias.

## 1. Dependencias

Comandos ejecutados:

```sh
pnpm audit --prod
pnpm audit
```

Resultado final (lockfile actualizado):

| Ámbito | Críticas | Altas | Moderadas | Bajas |
| :--- | ---: | ---: | ---: | ---: |
| Producción (`--prod`) | **0** | **0** | 8 | 0 |
| Todo el monorepo | **0** | **0** | 18 | 2 |

Principales acciones:

- Next.js actualizado de 14 a **15.5.29** y React a **19.3.1**.
- Overrides de seguridad para `multer`, `lodash`, `js-yaml`, `fast-uri`, `postcss`, `brace-expansion`, `engine.io`, `ws`, `proxy-addr`, `body-parser`, `socket.io-parser`, `handlebars`, `cross-spawn`, `glob`, `picomatch` y `tmp`.
- Vitest/Vite actualizados para el tooling de pruebas.

Las 8 moderadas de producción corresponden a avisos de `@nestjs/core` (requiere Nest 11), `qs`, `file-type` y `uuid`; no hay rutas de explotación directa identificadas en los flujos del ERP y su corrección implica saltos mayores de framework. Se mantienen en seguimiento.

## 2. Autenticación y RBAC

- Pipeline global: `JwtAuthGuard` → `RolesGuard` → `PermissionsGuard`.
- `GET /api/health` es público y valida la base de datos.
- `SUPER_ADMIN` conserva acceso transversal; el resto requiere permisos explícitos.
- Contraseñas con bcrypt coste 12, JWT con secreto obligatorio y expiración.
- Reset de contraseña con token hasheado, expiración y revocación de refresh tokens.
- Pruebas E2E:
  - recepción recibe `403` en `/users`, `/inventory/products` y `/accounting/accounts`;
  - JWT inválido recibe `401`;
  - health responde `200` sin token.

## 3. Aislamiento multi-sede (IDOR)

Pruebas E2E con dos clínicas:

- Clínica A consultando paciente de Clínica B → `404`.
- Clínica B consultando paciente de Clínica A → `404`.
- Documentos de paciente de otra sede → `404`.
- Historias clínicas de paciente de otra sede → `404` (se añadió validación de pertenencia en `findByPatient`).

Los servicios de citas, recetas, órdenes de laboratorio, recibos, caja, inventario y contabilidad filtran por `clinicId` o por una relación que lo contiene.

## 4. WebSocket y uploads

- El namespace `/queue` valida JWT en `handleConnection`.
- La sala se construye con el `clinicId` del token, ignorando cualquier clínica enviada por el cliente.
- Las actualizaciones se emiten solo a `queue:<clinicId>:<specialtyId>` y `queue:<clinicId>:all`.
- Uploads: límite de tamaño configurable, MIME permitido (PDF/JPEG/PNG/WebP), nombre saneado y clave aleatoria por clínica/paciente.
- Descarga y borrado validan que el documento pertenezca a la clínica autenticada.

## 5. Cabeceras, CORS y abuso

- Helmet activo en `main.ts`.
- CORS multi-origen mediante `CORS_ORIGIN` separado por comas.
- Rate limiting global configurable (`RATE_LIMIT_TTL`, `RATE_LIMIT_MAX`).
- Login limitado a 5 intentos/60 s; recuperación de contraseña a 3/60 s.
- Prueba E2E confirma `429` tras intentos abusivos de login.

## 6. Swagger y secretos

- Swagger se desactiva con `ENABLE_SWAGGER=false` en producción.
- `.env` excluido de Git y de Docker (`.dockerignore`).
- `JWT_SECRET` exige al menos 32 caracteres en producción.
- Seed de producción no crea usuarios demo ni imprime contraseñas.

## 7. Evidencias automatizadas

```sh
pnpm --filter @poli-erp/api test:e2e
```

Resultado: **13/13 pruebas E2E en verde** (auth, flujo crítico y seguridad).
