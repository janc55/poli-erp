# Checklist de pruebas manuales — Poli-ERP UNIOR

**Fecha:** 2026-12-29  
**Entorno local esperado:**
- ERP Web: `http://localhost:3000`
- API: `http://localhost:3001` (`/api/health`)
- Sitio público: `http://localhost:3002`

**Usuarios de prueba (seed local):**

| Rol | Email | Contraseña |
| --- | --- | --- |
| SUPER_ADMIN | `admin@unior.local` | `Admin123!` |
| ADMIN | `admin2@unior.local` | `Admin123!` |
| DOCTOR | `doctor@unior.local` | `Doctor123!` |
| NURSE | `enfermera@unior.local` | `Enferm123!` |
| RECEPTION | `recepcion@unior.local` | `Recep123!` |
| ACCOUNTING | `contable@unior.local` | `Conta123!` |
| PHARMACY | `farmacia@unior.local` | `Farma123!` |
| LAB | `lab@unior.local` | `Lab123!` |
| IMAGING | `imagenologia@unior.local` | `Imagen123!` |

> **Correos:** usa un correo tuyo real para probar envíos. Si no quieres enviar correos reales, inicia la API con `NOTIFICATIONS_DRY_RUN=true`; en desarrollo el alta de usuario mostrará la contraseña temporal de prueba. Con `NOTIFICATIONS_DRY_RUN=false` y `RESEND_API_KEY` real se envía el correo por Resend.

**Recomendaciones antes de empezar:**
- [ ] Recargar con `Ctrl+F5` (o ventana incógnita) para evitar caché vieja.
- [ ] Anotar fecha/hora del inicio de las pruebas.
- [ ] No usar datos de pacientes reales; usar pacientes/usuarios de prueba.
- [ ] Tener abierta la consola del navegador (F12) para detectar errores.

---

## 1. Autenticación y cuenta

- [ ] `/login` carga correctamente en escritorio y móvil.
- [ ] Login con credenciales incorrectas muestra error claro y no permite entrar.
- [ ] Login con cada rol de la tabla redirige al dashboard y el sidebar muestra solo opciones permitidas.
- [ ] Cerrar sesión limpia la sesión y redirige a `/login`; al intentar entrar directo a `/patients` sin sesión redirige a login.
- [ ] “¿Olvidaste tu contraseña?” lleva a `/forgot-password`.
- [ ] Solicitud de recuperación con email existente: mensaje genérico y correo recibido con diseño de marca.
- [ ] El enlace del correo abre `/reset-password?token=...`; permite definir nueva contraseña.
- [ ] Tras resetear: la contraseña anterior falla y la nueva permite iniciar sesión.
- [ ] Cambio voluntario de contraseña desde `/settings` funciona y luego permite iniciar con la nueva.
- [ ] `GET /api/health` responde `status: ok`, `database: up`, `version` y `uptimeSeconds`.

## 2. Alta de usuarios, bienvenida y contraseña temporal

- [ ] Entrar como `SUPER_ADMIN` → **Usuarios → + Nuevo usuario**.
- [ ] La opción **“Enviar correo de bienvenida con contraseña temporal”** aparece marcada por defecto.
- [ ] Crear un usuario de prueba con un **correo real tuyo** y rol RECEPTION; el campo contraseña no se pide cuando la opción está marcada.
- [ ] Recibir el correo de bienvenida con:
  - [ ] usuario (email),
  - [ ] contraseña temporal,
  - [ ] botón/enlace para ingresar al ERP,
  - [ ] aviso de que deberá cambiarla al primer inicio.
- [ ] En **Usuarios**, el usuario nuevo muestra la etiqueta **“Cambio de contraseña pendiente”**.
- [ ] Iniciar sesión con la contraseña temporal: el sistema redirige a `/change-password`.
- [ ] Intentar entrar manualmente a `/patients` o `/dashboard` con la contraseña aún sin cambiar: debe redirigir a `/change-password` o bloquear el acceso.
- [ ] En `/change-password`:
  - [ ] Validación de contraseña menor a 8 caracteres.
  - [ ] Validación de que la nueva no sea igual a la temporal.
  - [ ] Confirmación que no coincide muestra error.
  - [ ] Con datos válidos actualiza la contraseña, cierra sesión y redirige al login con aviso de éxito.
- [ ] La contraseña temporal ya no permite iniciar sesión.
- [ ] La contraseña nueva permite iniciar sesión normalmente y ya no redirige a `/change-password`.
- [ ] La etiqueta “Cambio de contraseña pendiente” desaparece del usuario.
- [ ] Probar alta sin marcar la opción de bienvenida: exige contraseña inicial y crea el usuario sin forzar cambio.
- [ ] Editar un usuario y asignarle una nueva contraseña: al iniciar con ella debe pedir cambio obligatorio.
- [ ] Si el correo falla (por ejemplo sin API key y sin dry-run), el usuario se crea y la pantalla muestra advertencia para definir contraseña manualmente.

## 3. Administración, roles y permisos

- [ ] Como `ADMIN` no puede crear ni administrar usuarios `SUPER_ADMIN`.
- [ ] No es posible desactivar al usuario con el que se está logueado.
- [ ] Crear/editar/desactivar/reactivar usuarios funciona y queda reflejado en la lista.
- [ ] Editar especialidades y horarios de un médico desde **Usuarios** funciona.
- [ ] En **Administración → Roles y permisos**:
  - [ ] `SUPER_ADMIN` es inmutable y no se puede quitar permisos.
  - [ ] Se puede otorgar/retirar un permiso a un rol no superadmin (ej. LAB, RECEPTION).
  - [ ] Los cambios se reflejan tras refrescar/relogin del usuario afectado.
- [ ] En **Configuración** (admin) guardar datos de la clínica y verificar que persisten al recargar.

## 4. Pacientes

- [ ] **Pacientes** lista pacientes, permite buscar por CI/nombre/teléfono/email y paginar.
- [ ] **Pacientes → + Nuevo paciente**: valida campos obligatorios y crea correctamente.
- [ ] Click en el nombre del paciente abre `/patients/[id]`.
- [ ] **Editar** desde la fila de la lista abre el modal completo de edición.
- [ ] **Editar paciente** desde el detalle abre el mismo modal completo.
- [ ] Guardar cambios de: datos personales, contacto, contacto de emergencia e información clínica.
- [ ] Al reabrir el detalle, todos los campos editados se muestran actualizados.
- [ ] Intentar cambiar el CI a uno ya existente en otro paciente muestra error de conflicto.
- [ ] Pestañas del detalle: Información, Historial clínico, Citas, Facturación, Documentos, Timeline cargan sin errores.
- [ ] Desactivar un paciente lo quita del listado activo.
- [ ] `SUPER_ADMIN` ve y descarga **Exportar Excel**; `RECEPTION` no lo ve y recibe error si intenta el endpoint.
- [ ] Un `DOCTOR` no puede editar pacientes (no ve botones de edición).

## 5. Buzón de contactos del sitio

- [ ] En `http://localhost:3002/contacto`, completar nombre, teléfono/WhatsApp, correo opcional, servicio y mensaje.
- [ ] Al enviar: aparece confirmación de que la consulta quedó registrada y enlace opcional para continuar por WhatsApp.
- [ ] El enlace de WhatsApp abre con el mensaje precargado correctamente.
- [ ] Como `RECEPTION` o `ADMIN`, entrar a **Operación → Buzón de contacto**.
- [ ] La consulta aparece con estado **Nuevo**, nombre, teléfono, servicio y mensaje.
- [ ] Buscar por nombre/teléfono/correo/servicio/mensaje funciona.
- [ ] Filtrar por estados Nuevo/Leído/Atendido/Archivado funciona.
- [ ] Abrir detalle: muestra todos los datos y enlaces de llamar, WhatsApp y correo.
- [ ] Guardar nota interna y verificar que persiste al reabrir.
- [ ] **Marcar leído** → estado Leído.
- [ ] **Marcar atendido** → estado Atendido y muestra usuario/fecha de atención.
- [ ] **Archivar** → estado Archivado; **Reabrir** vuelve a Leído.
- [ ] En `/audit` se registran los cambios de estado/notas del `ContactMessage`.
- [ ] Usuario `DOCTOR` no ve el menú y recibe `403` si intenta abrir `/contacts` o llamar a `/api/contacts`.
- [ ] Validar que un mensaje sin nombre o sin teléfono no se envía.
- [ ] (Opcional técnico) Honeypot/rate limit: enviar varias solicitudes seguidas para verificar límite de envíos.

## 6. Citas y agenda

- [ ] **Citas → Nueva cita**: crear cita dentro de horario del médico y sin solapamiento.
- [ ] Rechazar cita fuera de horario, en feriado o solapada.
- [ ] Reprogramar cita y verificar actualización de fecha/hora.
- [ ] Cancelar cita con motivo y verificar estado.
- [ ] Check-in en **Cola OPD**; llamar paciente y completar atención.
- [ ] “Reenviar confirmación” genera correo de cita.
- [ ] Crear una cita a más de 24 horas y revisar **Notificaciones**:
  - [ ] aparece confirmación enviada/pendiente,
  - [ ] aparecen programados dos recordatorios (24 h y 1 h).
- [ ] Reprogramar una cita programa nuevamente los recordatorios y no duplica los anteriores.
- [ ] Cancelar una cita cancela recordatorios pendientes.
- [ ] Reserva web en `http://localhost:3002/citas`:
  - [ ] Especialidades/médicos/disponibilidad cargan.
  - [ ] Solicitud enviada queda como pendiente de confirmación.
  - [ ] Recepción la visualiza y puede confirmarla.
  - [ ] No permite reservar dos veces el mismo horario.

## 7. Correos y notificaciones

- [ ] En **Notificaciones** se listan correos con estado, destinatario, asunto y fechas.
- [ ] Reintentar un correo fallido funciona (o muestra error claro).
- [ ] Correo de cita confirmada/reprogramada/recordatorio usa diseño de marca (degradado rojo + logo).
- [ ] Correo de resultados de laboratorio listos al médico se envía al validar la orden.
- [ ] Correo de informe de imagenología listo al médico se envía al validar el estudio.
- [ ] Correo de recuperación de contraseña y bienvenida usan el mismo diseño.
- [ ] Revisar en Gmail/Outlook: logo visible, botón/enlace funcional y texto legible en móvil.

## 8. Historia clínica, recetas, laboratorio e imagenología

### HCE y recetas
- [ ] Crear historia clínica para paciente con motivo, signos vitales y diagnóstico CIE-10.
- [ ] Firmar HCE y descargar/imprimir PDF.
- [ ] Consultar versiones de HCE si se edita.
- [ ] Crear receta desde HCE, descargar PDF/QR y dispensar desde farmacia.

### Laboratorio
- [ ] Como `LAB`, crear/consultar catálogo de exámenes.
- [ ] Crear orden directa o desde HCE; verificar orden de servicio/adelanto si aplica.
- [ ] Examen que requiere orden médica bloquea solicitud directa.
- [ ] Tomar muestra: descuenta insumo de inventario y no permite si no hay stock.
- [ ] Registrar resultados, validar y corregir con trazabilidad; descargar PDF.
- [ ] Entregar resultados y verificar permisos por rol.

### Imagenología
- [ ] Como `IMAGING`, consultar catálogo de estudios.
- [ ] Crear estudio directo/interno/externo; bloquear directo si requiere orden médica.
- [ ] Realizar estudio con checklist de seguridad; descuento de insumos.
- [ ] Registrar informe, validar, corregir con trazabilidad.
- [ ] Adjuntar archivo o enlace PACS y descargar PDF.
- [ ] Marcar entrega y verificar correo al médico tratante.

## 9. Órdenes de servicio, recibos y caja

- [ ] Crear orden de servicio desde cita, laboratorio, imagenología o directa.
- [ ] Agregar servicios, aplicar seguro/convenio si aplica y registrar adelanto.
- [ ] Cobrar saldo con pago en efectivo, QR, tarjeta, transferencia o mixto.
- [ ] Emitir recibo: verificar correlativo `REC-...`, PDF A4 y 80 mm, QR.
- [ ] Anular recibo con motivo: recalcula saldo y conserva historial.
- [ ] Abrir sesión de caja, registrar ingreso/egreso (vale) y anular vale.
- [ ] Cerrar caja con arqueo: verificar diferencia/sobrante/faltante y PDF de arqueo.
- [ ] **Recibos → Exportar Excel** descarga libro con filtros aplicados.
- [ ] **Caja → Vales → Exportar vales** descarga Excel.
- [ ] Permisos: recepción no puede entrar a contabilidad; contabilidad no crea recibos si no corresponde.

## 10. Contabilidad

- [ ] Como `ACCOUNTING`, revisar plan de cuentas y mapeos contables.
- [ ] Crear asiento manual: totalizador vivo, no permite contabilizar si Debe ≠ Haber.
- [ ] Contabilizar asiento, verlo en Libro Diario y PDF; revertir con motivo.
- [ ] Verificar asientos automáticos generados por:
  - [ ] recibo de caja,
  - [ ] vale de caja,
  - [ ] movimiento de inventario,
  - [ ] pago de CxC/CxP.
- [ ] Cerrar y reabrir un período; verificar bloqueo de asientos en período cerrado.
- [ ] CxC: crear cuenta, pago parcial, pago total, rechazo de sobrepago.
- [ ] CxP: crear cuenta, pago parcial/total.
- [ ] Exportar CxC/CxP a Excel y antigüedad de saldos (`Antigüedad`).
- [ ] Bancos: crear cuenta, conciliar movimiento.
- [ ] Cierre de gestión: revisar vista previa, exportar PDF/Excel, cerrar y probar reapertura (solo roles permitidos).
- [ ] Estados financieros: Libro Mayor, Sumas y Saldos, Resultados, Balance General y exportaciones PDF/XLSX.

## 11. Inventario

- [ ] Crear producto con **Stock inicial > 0** y verificar que se genera movimiento `OPENING` y stock correcto.
- [ ] Producto con stock inicial 0 no genera apertura.
- [ ] Registrar movimiento `IN`, `OUT`, `ADJUSTMENT`, `RETURN`; validar stock y kardex.
- [ ] Intentar salida mayor al stock disponible: debe bloquear.
- [ ] Crear lote con vencimiento y revisar pestaña **Por vencer** y **Stock bajo**.
- [ ] **Órdenes de compra**:
  - [ ] Crear orden borrador con proveedor y líneas; total calculado.
  - [ ] Emitir orden (`OC-YYYY-NNNNNN`).
  - [ ] Recibir parcialmente: estado Parcial, stock actualizado y CxP con saldo parcial.
  - [ ] Recibir resto: estado Recibida, stock final y CxP con saldo total.
  - [ ] Cancelar orden en borrador/emitida sin recepciones.
- [ ] **Conteos**:
  - [ ] Iniciar conteo seleccionando productos; stock esperado visible.
  - [ ] Guardar cantidades contadas y ver diferencias.
  - [ ] Aplicar conteo: stock final ajustado, movimiento `ADJUSTMENT` y asiento si aplica.
  - [ ] Cancelar conteo en borrador no altera stock.
- [ ] Importar/exportar productos y proveedores desde Excel.
- [ ] Exportar inventario y verificar hojas Productos, Lotes, Movimientos y Proveedores.

## 12. Reportes y auditoría

- [ ] Dashboard muestra métricas correctas para administración.
- [ ] Reportes: pestañas Operativo, Financiero, Clínico, Laboratorio, Imagenología cargan según rol.
- [ ] Citas por rango, productividad médica y financiero muestran datos coherentes.
- [ ] Exportar Excel desde Operativo, Financiero, Clínico, Laboratorio e Imagenología.
- [ ] Reporte clínico CSV funciona.
- [ ] `/audit` (admin/contabilidad): filtrar por acción, entidad, usuario y fechas; ver detalle JSON; paginación.
- [ ] Verificar que acciones recientes de:
  - [ ] usuarios,
  - [ ] pacientes,
  - [ ] contactos,
  - [ ] inventario,
  - [ ] contabilidad,
  - [ ] exportaciones
  aparecen en auditoría.
- [ ] Recepción no puede acceder a `/audit` ni a `/api/audit` (`403`).

## 13. Sitio público

- [ ] Navegar por: Inicio, Servicios, detalle de servicio, Nosotros, Noticias, Promociones, Citas, Contacto y Privacidad.
- [ ] Menú y pie de página funcionan en escritorio y móvil.
- [ ] Enlaces de teléfono, WhatsApp y redes sociales abren correctamente.
- [ ] Imágenes cargan sin errores (no cambiar fotos todavía).
- [ ] Formulario de contacto guarda y ofrece continuar por WhatsApp.
- [ ] Reserva web funciona de punta a punta.
- [ ] `sitemap.xml`, `robots.txt` y metadatos/SEO básicos cargan.
- [ ] Página inexistente muestra 404 correcta.

## 14. Seguridad, multi-sede y observabilidad

- [ ] Acceder a URLs de otro rol (ej. `/accounting` como recepción) muestra error/redirección, no datos.
- [ ] Llamadas directas a API sin token o con token inválido responden `401`.
- [ ] Cabeceras de seguridad presentes en Web y sitio (CSP, X-Content-Type-Options, X-Frame-Options, etc. en DevTools → Network).
- [ ] Logout y expiración de sesión funcionan; refresh de token no rompe la navegación.
- [ ] Usuario desactivado no puede iniciar sesión.
- [ ] Health endpoint y `x-request-id` visibles en respuestas.
- [ ] Logs de API muestran request ID, usuario, método, estado y duración (revisar consola de API).
- [ ] (Opcional) Verificar aislamiento entre sedes con un usuario de otra clínica: no debe ver pacientes/productos/contactos de la sede ajena.

## 15. UI/UX general

- [ ] Navegación en móvil (menú lateral), tablet y escritorio sin desbordes.
- [ ] Modo claro y modo oscuro legibles en login, dashboard, tablas, modales y formularios.
- [ ] Todos los modales cierran con botón X, botón Cancelar y tecla Escape cuando aplique.
- [ ] Formularios muestran etiquetas, mensajes de error claros y estados de carga.
- [ ] Tablas paginan y muestran estados vacíos correctamente.
- [ ] Fechas, horas y montos en `Bs.` se muestran de forma coherente según zona `America/La_Paz`.
- [ ] No hay errores rojos en consola del navegador durante flujos normales.
- [ ] Botones y enlaces de acciones críticas piden confirmación cuando corresponde.

---

## Registro de hallazgos

Usar una fila por inconveniente encontrado:

| Fecha | Módulo | Pasos para reproducir | Resultado esperado | Resultado obtenido | Severidad | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |

**Severidad sugerida:** Crítica (bloquea operación/pérdida de datos), Alta (flujo principal roto), Media (workaround disponible), Baja (visual/texto).

---

## Flujos mínimos para dar por aprobada la ronda

- [ ] Login + recuperación de contraseña.
- [ ] Alta de usuario con correo de bienvenida + cambio obligatorio de contraseña.
- [ ] Paciente: crear → editar → ver detalle.
- [ ] Contacto desde sitio → buzón → marcar atendido.
- [ ] Cita: crear → confirmar → check-in/cola.
- [ ] Laboratorio o imagenología: orden → resultado/informe → validar/PDF.
- [ ] Caja: abrir → recibo → cerrar caja → PDF.
- [ ] Inventario: producto con apertura → movimiento → orden de compra → conteo.
- [ ] Reportes: exportar Excel.
- [ ] Contabilidad: asiento manual y estado financiero.
- [ ] Buzón de contactos y `/audit` con permisos correctos.
