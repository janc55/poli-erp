# Runbook de operaciones

## 1. Rutina diaria

- Revisar `/api/health` (uptime, `database: "up"`).
- Revisar errores 5xx en logs de API y Web.
- Confirmar que el backup automático terminó correctamente.
- Revisar cola OPD y caja del día si hay incidentes reportados.

## 2. Backup y restauración

Guía completa (scripts, cifrado, alertas por webhook, S3/R2/B2, cron, simulacro de restauración y pruebas):
[`docs/BACKUPS.md`](./BACKUPS.md). Alertas, auditoría y healthcheck: [`docs/OBSERVABILITY.md`](./OBSERVABILITY.md).

### Backup manual

```sh
export DATABASE_URL='postgresql://...'
export BACKUP_DIR=/backups
export RETENTION_DAYS=30
# Opcional: export BACKUP_S3_URI=s3://bucket/poli-erp
sh scripts/backup-postgres.sh
```

El script genera `poli-erp-<timestamp>.dump` con permisos restrictivos y aplica retención.

> Requisito de versión: el cliente `pg_dump`/`pg_restore` debe ser **igual o mayor** que el servidor. Con PostgreSQL 18, ejecuta los scripts desde un entorno con cliente 18 o dentro del contenedor de la base.

### Restauración

Nunca restaurar sobre producción sin ventana de mantenimiento:

```sh
export DATABASE_URL='postgresql://.../poli_erp_restore'
export CONFIRM_RESTORE=yes
sh scripts/restore-postgres.sh /backups/poli-erp-20261204T030000Z.dump
```

Validar después:

```sh
pnpm --filter @poli-erp/database exec prisma migrate status
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM clinics;"
```

Cada nuevo contacto enviado desde `/contacto` queda en el buzón interno del ERP
(`/contacts`, permisos `contacts:read`/`contacts:write`) con estados Nuevo, Leído,
Atendido y Archivado, notas internas y enlaces para llamar o responder por
WhatsApp/correo. Ver [`docs/CONTACTS.md`](./CONTACTS.md).

### Alta de usuarios con contraseña temporal

En **Usuarios → + Nuevo usuario**, por defecto está marcada la opción **Enviar correo de bienvenida con contraseña temporal**:

1. La API genera una contraseña temporal aleatoria (no se muestra en producción), la guarda hasheada y envía el correo de bienvenida vía Resend.
2. El usuario ingresa con esa contraseña temporal y el sistema lo lleva a `/change-password`.
3. Hasta que cambie la contraseña, la API bloquea el resto de endpoints protegidos (solo permite `/auth/me`, `/auth/change-password` y `/auth/logout`).
4. Al guardar la contraseña nueva se cierran las sesiones y el usuario inicia sesión nuevamente.

Si se desmarca la opción, el administrador debe definir una contraseña inicial (se mantiene el flujo anterior). Si el sistema no puede enviar el correo, el usuario igual queda creado y la pantalla lo advierte para que se defina una contraseña desde **Editar usuario**. En desarrollo con `NOTIFICATIONS_DRY_RUN=true` la respuesta incluye una contraseña temporal de depuración solo fuera de producción.

## 3. Notificaciones por correo

Plantillas y marca: [`docs/EMAILS.md`](./EMAILS.md). Observabilidad y alertas: [`docs/OBSERVABILITY.md`](./OBSERVABILITY.md).

- La cola de correos vive en la tabla `notification_messages` y se procesa cada 30 segundos.
- Confirmación: al crear la cita; recordatorios: 24 horas y 1 hora antes; reprogramación: al cambiar la fecha.
- Revisar `/notifications` para ver pendientes, enviados y fallidos.
- Reintentar fallidos desde la misma pantalla o desde el detalle de la cita.
- Los logs se eliminan a los 90 días (`NOTIFICATIONS_RETENTION_DAYS`).
- Si Resend falla, revisar `RESEND_API_KEY`, el dominio verificado y los logs del contenedor API.
- Para detener temporalmente los envíos: `NOTIFICATIONS_ENABLED=false` o `NOTIFICATIONS_DRY_RUN=true`.

## 4. Despliegue y rollback

1. Merge a `main` con CI en verde.
2. Dokploy → API/Web → Deploy (Dockerfile).
3. Verificar `/api/health` y `/login`.
4. Ejecutar `scripts/smoke-prod.mjs`.
5. Si falla: rollback a la imagen/commit anterior en Dokploy y restaurar backup solo si hubo migración destructiva.

Las migraciones son aditivas; el rollback normal no requiere restaurar la base.

## 5. Monitoreo y alertas

- Uptime checks: `GET /api/health` cada 60 s y `GET /login` cada 5 min.
- Alertas: caída > 2 min, 5xx repetidos, backup fallido, disco > 80%, memoria > 90%.
- Herramientas sugeridas: Uptime Kuma, Dokploy notifications, Grafana/Netdata si el VPS lo permite.
- Logs: conservar al menos 14 días; no registrar tokens ni contraseñas.

## 6. Incidentes

| Síntoma | Primera acción |
| :--- | :--- |
| API unhealthy | `docker logs`, verificar `DATABASE_URL`, espacio en disco y salud de PostgreSQL. |
| 502/504 en Web | Verificar que API esté healthy y el dominio apunte al puerto correcto. |
| Error de migración | No reiniciar en bucle; revisar log de Prisma y `_prisma_migrations`. |
| Uploads no persisten | Verificar volumen `poli-erp-uploads` y permisos sobre `/app/uploads`. |
| Socket no conecta | Revisar TLS/WSS, CORS y que el proxy permita `Upgrade`. |
| Login 429 | Esperar la ventana de 60 s o revisar `RATE_LIMIT_*`. |

## 7. Rotación de secretos

- Rotar `SUPER_ADMIN_PASSWORD` desde la UI o con el seed de producción.
- Rotar JWT secret invalida todas las sesiones; hacerlo en ventana de mantenimiento.
- Rotar claves S3 y actualizar variables en Dokploy.

## 8. Consultas útiles

```sh
curl -i https://api.<dominio>/api/health
curl -I https://erp.<dominio>/login
docker stats --no-stream
pnpm --filter @poli-erp/database exec prisma migrate status
```
