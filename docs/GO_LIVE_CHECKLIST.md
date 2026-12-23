# Checklist de go-live — Fase 14

Completar en el VPS/Dokploy y adjuntar evidencia (captura, comando o fecha/hora).

## 1. Infraestructura

- [ ] PostgreSQL 18 con volumen persistente montado en `/var/lib/postgresql`.
- [ ] `SHOW data_directory;` devuelve `/var/lib/postgresql/18/docker`.
- [ ] Persistencia verificada: recrear el contenedor de BD y confirmar que los datos siguen.
- [ ] Red privada Docker; puerto `5432` no expuesto a Internet.
- [ ] Backups automáticos diarios configurados en Dokploy hacia S3/B2.
- [ ] Retención de backups: ______ días (recomendado 14–30).
- [ ] Restauración de prueba ejecutada en base temporal: fecha ______.
- [ ] Límites de memoria: API ____ MB, Web ____ MB, PostgreSQL ____ MB.

## 2. API

- [ ] Build type Dockerfile, context `.`, Dockerfile `apps/api/Dockerfile`.
- [ ] Dominio `https://api.<dominio>` con TLS y puerto interno `3001`.
- [ ] Variables de `.env.production.example` cargadas (sin valores demo).
- [ ] `JWT_SECRET` y `JWT_REFRESH_SECRET` con ≥ 32 caracteres aleatorios.
- [ ] `ENABLE_SWAGGER=false`.
- [ ] Volumen `poli-erp-uploads` montado en `/app/uploads`.
- [ ] `prisma migrate deploy` aplicado al arrancar (primera vez y redeploy).
- [ ] `seed:prod` ejecutado **una vez** y segundo deploy sin duplicados.
- [ ] Catálogos reales cargados: CIE-10 completo, especialidades, consultorios, servicios, aseguradoras, proveedores y productos.
- [ ] `SEED_DEMO_DATA` definido (por defecto `false` en producción).
- [ ] Dominio `policonsultorio.unior.edu.bo` verificado en Resend (SPF/DKIM).
- [ ] `RESEND_API_KEY` y `RESEND_FROM_EMAIL` configurados; `NOTIFICATIONS_DRY_RUN=false`.
- [ ] Correo de confirmación recibido al crear una cita.
- [ ] Recordatorios de 24 horas y 1 hora programados y correo de reprogramación recibido.
- [ ] Botón de WhatsApp abre `wa.me` con el mensaje y el teléfono correctos.
- [ ] Log de notificaciones visible en `/notifications`.
- [ ] Alta de usuario con correo de bienvenida recibido, primer ingreso con contraseña temporal y cambio obligatorio aplicado.
- [ ] Formulario `/contacto` del sitio guarda la consulta y aparece en `/contacts`.
- [ ] `/api/health` → `200` con `database: "up"`.

## 3. Web

- [ ] Build type Dockerfile, context `.`, Dockerfile `apps/web/Dockerfile`.
- [ ] Build arg `NEXT_PUBLIC_API_URL=https://api.<dominio>`.
- [ ] Dominio `https://erp.<dominio>` con TLS y puerto interno `3000`.
- [ ] `/login` responde `200`.
- [ ] Login real con el SUPER_ADMIN de producción.
- [ ] Sesión persiste al recargar.
- [ ] `/queue` conecta por `wss://` y recibe `queue:updated`.

## 4. Smoke funcional

Ejecutar:

```sh
API_URL=https://api.<dominio> \
WEB_URL=https://erp.<dominio> \
SMOKE_EMAIL=<admin> \
SMOKE_PASSWORD=<clave> \
EXPECT_SWAGGER=false \
node scripts/smoke-prod.mjs
```

- [ ] Health OK.
- [ ] Web `/login` OK.
- [ ] Swagger oculto (`404`).
- [ ] Socket.IO handshake OK.
- [ ] Login y `/auth/me` OK.
- [ ] Recibo PDF OK (si se proporcionó `RECEIPT_ID`).
- [ ] Upload/download de documento OK (si se proporcionó `SMOKE_PATIENT_ID`).
- [ ] Documento sobrevive a reinicio del contenedor API.
- [ ] Asiento contable visible en `/accounting`.

## 5. Operación

- [ ] Monitoreo uptime configurado sobre `/api/health` y `/login`.
- [ ] Alertas de caída/errores/backup enviadas a correo/Slack/Telegram.
- [ ] Logs de API y Web accesibles en Dokploy.
- [ ] Respaldo completo (`scripts/backup-all.sh`: base + uploads) ejecutado y subido a S3/R2/B2 (ver `docs/BACKUPS.md`).
- [ ] Cifrado de backups configurado y clave guardada fuera del bucket.
- [ ] Restauración de prueba ejecutada con `scripts/restore-postgres.sh` y `scripts/restore-uploads.sh` en base/carpeta temporal.
- [ ] Simulacro semanal `scripts/verify-restore.sh` programado y `BACKUP_ALERT_WEBHOOK_URL` configurado.
- [ ] Recuperación de contraseña probada con un correo real (forgot/reset).
- [ ] `/audit` revisado con un usuario ADMIN/ACCOUNTING y `/api/health` mostrando versión/uptime.
- [ ] Cierre de gestión contable revisado (ver `docs/ACCOUNTING_CLOSE.md`) y exportación de respaldo PDF/Excel guardada.
- [ ] Runbook de incidentes revisado (`docs/OPERATIONS.md`).
- [ ] Credenciales demo eliminadas y contraseña de SUPER_ADMIN rotada.

## 6. Cierre

- [ ] Workflow de GitHub Actions en verde (`.github/workflows/ci.yml`).
- [ ] `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` en verde.
- [ ] `pnpm audit --prod --audit-level=high` sin altas ni críticas.
- [ ] Fecha de go-live: ______.
- [ ] Responsable: ______.
