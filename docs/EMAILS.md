# Correos transaccionales

Los correos del sistema se generan en `apps/api/src/shared/mail/email-layout.ts` y se envían con `sendTransactionalEmail()` en `apps/api/src/shared/mail/email-sender.ts` a través de Resend.

## Identidad visual

- Cabecera con degradado de marca: `linear-gradient(135deg, #911A1C 0%, #C82022 52%, #EE312E 100%)` y color sólido de respaldo `#C82022` para clientes que no soportan gradientes (Outlook).
- Logo horizontal (`apps/api/src/assets/brand/logo.png`) embebido como imagen inline con CID (`cid:unior-logo`). No depende de que el destinatario tenga imágenes externas habilitadas ni de un dominio público de assets.
- Tarjeta blanca sobre fondo `#F5F5F5`, títulos en `#911A1C`, texto `#374151`, acentos y botones con el mismo degradado rojo.
- Botón CTA con degradado y enlace de respaldo cuando aplica.
- Pie con nombre, dirección, teléfono, WhatsApp, sitio web y aviso de seguridad.
- Tablas y estilos inline para compatibilidad con Gmail, Outlook y Apple Mail; texto plano (`text`) siempre incluido.

## Plantillas disponibles

| Plantilla | Archivo/función | Notas |
| --- | --- | --- |
| Confirmación de cita | `NotificationsService.buildConfirmation` | Detalle de fecha, hora, médico, especialidad, consultorio, lugar y código; CTA de WhatsApp. |
| Solicitud web recibida | `NotificationsService.buildBookingRequest` | Aviso destacado de que está pendiente de confirmación por recepción. |
| Recordatorio de cita | `NotificationsService.buildReminder` | Se envía 24 horas y 1 hora antes (`REMINDER_24H_MINUTES` / `REMINDER_1H_MINUTES`). |
| Cita reprogramada | `NotificationsService.buildRescheduled` | Incluye nueva fecha/hora. |
| Resultados de laboratorio listos | `buildLabReadyEmail` | Enlace al sistema; no incluye valores clínicos. |
| Informe de imagenología listo | `buildImagingReadyEmail` | Enlace al sistema; no incluye hallazgos clínicos. |
| Restablecer contraseña | `buildPasswordResetEmail` | Enlace de un solo uso al ERP, vence en 60 minutos. |
| Bienvenida / cuenta nueva | `buildWelcomeEmail` | Incluye usuario (email), contraseña temporal y enlace de ingreso; indica que deberá cambiarla al iniciar sesión. Se envía desde `UsersService.create` cuando se marca `sendWelcomeEmail`. |

## Variables de entorno

- `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`, `RESEND_REPLY_TO`.
- `NOTIFICATIONS_DRY_RUN=true`: no envía nada real; registra el correo en log (útil en desarrollo/CI).
- `NOTIFICATIONS_ENABLED=false`: detiene el procesamiento de la cola.
- `WEB_URL` (o `NEXT_PUBLIC_ERP_URL`): URL base del ERP para enlaces de resultados, informes y restablecimiento de contraseña. En producción: `https://erp.tudominio.com`.
- `CLINIC_PUBLIC_*`: nombre, dirección, teléfono, WhatsApp y sitio usados en la cabecera/pie y enlaces de WhatsApp.

## Probar localmente

Con `NOTIFICATIONS_DRY_RUN=true` los correos no salen; se registran en el log de la API y quedan en la tabla `notification_messages`.

Para verlos en un cliente real sin afectar pacientes:

1. Configurar `RESEND_API_KEY` y un `RESEND_FROM_EMAIL` verificado.
2. Crear una cita de prueba con un email propio (o usar “Reenviar confirmación” desde una cita de prueba).
3. Revisar la vista en Gmail/Outlook; el logo debe aparecer inline. En la consola de Resend el HTML puede no mostrar la imagen inline, es una limitación conocida de su dashboard.

Para recuperación de contraseña, llamar a `POST /api/auth/forgot-password` con un email real propio; el enlace apunta a `${WEB_URL}/reset-password?token=...`.
