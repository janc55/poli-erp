# Observabilidad, auditoría y alertas

## Logs de la API

- Middleware global `RequestIdMiddleware`: toma `x-request-id` entrante o genera un UUID, lo guarda en `req.headers` y lo devuelve en la respuesta `x-request-id`.
- `LoggingInterceptor` registra cada petición HTTP con método, ruta, estado, duración, `req=<request-id>` y `user=<id>` cuando hay usuario autenticado.
- `GlobalExceptionFilter` registra errores 4xx/5xx con el `requestId` y lo incluye en el cuerpo JSON de error (`requestId`), facilitando cruzar el error con el log.
- No se registran contraseñas, tokens ni cuerpos de peticiones sensibles.

## Healthcheck

`GET /api/health` (público) devuelve:

```json
{
  "status": "ok",
  "service": "poli-erp-api",
  "version": "0.1.0",
  "database": "up",
  "uptimeSeconds": 3600,
  "timestamp": "2026-12-21T00:00:00.000Z"
}
```

Configurar en el monitor (Uptime Kuma, Dokploy, etc.) cada 60 s; si `status != ok` o `database != up`, alertar.

## Registro de auditoría

- El backend registra mutaciones y exportaciones relevantes en la tabla `audits` (`AuditService`).
- El endpoint `GET /api/audit` expone el registro paginado y filtrable por texto, acción, entidad, usuario y rango de fechas. Requiere permiso `audit:read` (ADMIN, ACCOUNTING y SUPER_ADMIN) y filtra por la clínica del usuario autenticado.
- La pantalla **Auditoría** (`/audit`) del ERP permite buscar, filtrar, ver detalles JSON (datos anteriores/nuevos), usuario, IP y User-Agent.
- Se recomienda revisar periódicamente accesos/exportaciones y conservar la base de auditoría dentro de los respaldos.

## Alertas de respaldo

Los scripts de respaldo envían una notificación opcional a `BACKUP_ALERT_WEBHOOK_URL` al terminar:

- `status: "ok"` con el archivo generado;
- `status: "error"` con el código de salida si falla.

Payload JSON:

```json
{
  "event": "backup",
  "status": "ok",
  "message": "Backup PostgreSQL completado: /backups/poli-erp-20261221T030000Z.dump",
  "host": "vps-produccion",
  "timestamp": "2026-12-21T03:00:05Z"
}
```

Puede apuntar a un webhook de Slack/Discord/Telegram vía gateway, Healthchecks o un endpoint propio. Si el envío falla, el respaldo **no** se aborta; se registra un aviso en el log.

Ver `docs/BACKUPS.md` para el cron de respaldo diario y el simulacro semanal `verify-restore.sh`.

## Recomendaciones externas (Dokploy/VPS)

- Uptime: monitorizar `GET /api/health` cada 60 s y `GET /login` cada 5 min.
- Alertas: backup fallido, disco > 80 %, memoria > 90 %, 5xx repetidos, caída > 2 min.
- Logs: conservar al menos 14 días en Dokploy; no imprimir tokens/contraseñas.
- Errores de aplicación: evaluar Sentry/GlitchTip con `DSN` y `release` (no incluido en esta fase para no agregar dependencias no configuradas).
- Métricas: evaluar Prometheus/Netdata si el VPS lo permite; `uptimeSeconds` y `/api/health` sirven de base mínima.
- Alertas de correo fallido: revisar `/notifications` y configurar alertas sobre `status = FAILED`.
