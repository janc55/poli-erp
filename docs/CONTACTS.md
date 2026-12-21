# Buzón interno de contactos

El formulario público de `/contacto` ya no depende solo de WhatsApp: registra la
consulta en el ERP y recepción puede darle seguimiento desde la pantalla
**Buzón de contacto** (`/contacts`).

## Flujo público

- Endpoint público: `POST /api/public/contact` (sin JWT, rate limit de 5 envíos
  cada 10 minutos por IP).
- Campos: `name`, `phone`, `email` (opcional), `service`, `message` (opcional) y
  el campo trampa `website` para bots.
- Se resuelve la sede con `resolvePublicClinic()` (`PUBLIC_CLINIC_CODE` o la
  primera clínica activa) y se guarda en `contact_messages` con estado `NEW`.
- El sitio muestra la confirmación y conserva un enlace opcional para continuar
  por WhatsApp.

## Gestión en el ERP

- `GET /api/contacts`: listado paginado con filtros `search` y `status`, siempre
  limitado a la clínica del usuario.
- `GET /api/contacts/:id`: detalle con el usuario que atendió.
- `PATCH /api/contacts/:id`: cambia `status` (`NEW`, `READ`, `ATTENDED`,
  `ARCHIVED`) y/o guarda una nota interna `notes`.
  - `READ` registra `readAt`.
  - `ATTENDED` registra `attendedAt` y `handledById`.
  - `NEW` limpia la gestión; `ARCHIVED` conserva la trazabilidad.
- Permisos: `contacts:read` y `contacts:write` para `SUPER_ADMIN`, `ADMIN` y
  `RECEPTION`. La migración `20261221140000_contact_messages` crea la tabla y los
  permisos para instalaciones existentes.
- Las actualizaciones quedan auditadas como `ContactMessage`.

## Pantalla `/contacts`

- Visible en el menú **Operación → Buzón de contacto** para administración y
  recepción.
- Tabla con fecha, contacto, servicio, mensaje y estado; búsqueda, filtro por
  estado y paginación.
- Detalle con enlaces de llamada, WhatsApp y correo, nota interna y acciones para
  marcar leído, atendido, archivar o reabrir.
- La exportación/aviso automático por correo no está incluido en esta versión.
