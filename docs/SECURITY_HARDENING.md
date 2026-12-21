# Endurecimiento web y plan de cookies HttpOnly

**Fecha:** 2026-12-21

## 1. Cabeceras de seguridad aplicadas

Se configuraron en `apps/web/next.config.mjs` y `apps/site/next.config.mjs` para todas las rutas:

- `Content-Security-Policy` (CSP):
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline'` (en producción; en desarrollo añade `'unsafe-eval'` para HMR)
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: blob: https:`
  - `font-src 'self' data:`
  - `connect-src 'self' <API>` y WebSocket de la API en Web ERP; en el sitio solo la API.
  - `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`.
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Strict-Transport-Security` (solo producción): `max-age=63072000; includeSubDomains`
- `poweredByHeader: false` en ambas aplicaciones.

Notas:

- La CSP usa `'unsafe-inline'` para scripts/estilos porque Next.js inyecta scripts de hidratación y el sitio publica JSON-LD inline. Es una mejora respecto a no tener CSP, pero conviene migrar a nonces/hashes en una fase posterior.
- El origen permitido en `connect-src` se calcula en build a partir de `NEXT_PUBLIC_API_URL`; si se cambia la URL de la API hay que reconstruir la imagen.
- Verificación local tras `next start`: `curl -I http://localhost:3000/login` y `curl -I http://localhost:3002/`.

## 2. Estado actual de la autenticación

Hoy el login devuelve `accessToken` y `refreshToken`; el frontend:

- los guarda en `localStorage`;
- copia el `accessToken` a una cookie no `HttpOnly` (`poli_auth`) para que el middleware de Next.js verifique la expiración;
- envía el `Authorization: Bearer` en cada petición a la API.

Riesgo principal: un XSS exitoso podría leer los tokens de `localStorage` y robar la sesión. La CSP y las cabeceras reducen la superficie, pero no eliminan el riesgo.

## 3. Plan de migración a cookies `HttpOnly` (BFF)

**Objetivo:** que JavaScript del navegador no pueda leer los tokens; que las cookies de sesión sean `HttpOnly`, `Secure` y `SameSite`.

### Fase 1 — BFF en Next.js (route handlers)

Crear rutas server-side en `apps/web/src/app/api/auth/` (mismo origen del ERP):

- `POST /api/auth/login`: reenvía credenciales a la API, guarda `accessToken`/`refreshToken` en cookies `HttpOnly; Secure; SameSite=Strict; Path=/` y devuelve solo el perfil del usuario.
- `POST /api/auth/refresh`: rota el refresh token y actualiza cookies.
- `POST /api/auth/logout`: revoca refresh token en la API y borra cookies.
- `GET /api/auth/me`: proxy autenticado usando la cookie.

### Fase 2 — Cliente y middleware

- `apps/web/src/lib/api/client.ts`: dejar de leer/escribir `localStorage`; usar cookies del mismo origen (`credentials: 'same-origin'`) y llamar al proxy/BFF o enviar cookie al BFF. Si se mantiene llamada directa a la API, evaluar `Authorization` inyectado por el BFF; lo recomendable es que el navegador hable solo con el mismo origen.
- `middleware.ts`: dejar de depender de una cookie legible por JS; si se mantiene validación en Edge, usar una cookie de sesión opaca `HttpOnly` o consultar sesión al servidor.
- Eliminar `localStorage` para tokens y limpiar cualquier token residual al desplegar.

### Fase 3 — CSRF y CORS

- Al usar cookies de sesión, agregar protección CSRF (token double-submit o `SameSite=Strict` combinado con verificación de `Origin`).
- Reducir CORS de la API si el navegador pasa a consumir solo el BFF del ERP (el sitio público mantiene sus endpoints públicos).
- Configurar `Secure` condicionado a `NODE_ENV=production` y dominio HTTPS.

### Fase 4 — Pruebas y despliegue

- Pruebas E2E de login, refresh, logout, expiración, CSRF y acceso a rutas protegidas.
- Validar WebSocket: obtener token de forma segura desde el BFF o usar cookie en handshake (Socket.IO permite `withCredentials`; requiere CORS con credenciales y validación CSRF/origen).
- Desplegar en staging, verificar CSP y luego producción; mantener compatibilidad temporal si se requiere.

**Esfuerzo estimado:** medio (2–4 días de desarrollo + pruebas). No es bloqueante para la auditoría si se documenta como riesgo aceptado con plan, pero conviene ejecutarlo antes de producción abierta a Internet.
