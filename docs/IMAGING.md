# Módulo de Imagenología

Módulo operativo del ERP para Tomografía, Ecografía y Rayos X. Funciona con el patrón de bandeja de órdenes (sin agendamiento de salas/equipos ni visor DICOM).

## Flujo operativo

1. **Solicitud**: recepción o médico crea la orden desde `/imaging-orders/new` o desde la pestaña **Imagenología** de la HCE.
   - `INTERNAL`: requiere historia clínica y médico solicitante.
   - `EXTERNAL`: requiere médico o clínica de origen.
   - `DIRECT`: solo permite estudios con `requiresMedicalOrder = false`.
   - Se congela el precio y se genera la orden de servicio con cobertura de seguro.
2. **Pago/adelanto**: recepción registra el pago en Órdenes de servicio. Imagenología solo puede realizar el estudio si existe al menos un adelanto, está pagado/cubierto por seguro o un administrador autoriza sin pago.
3. **Realización**: Imagenología registra el estudio en `/imaging-orders/[id]`.
   - Se exige checklist de embarazo si el estudio lo requiere.
   - Se exige revisión de alergias y consentimiento informado si requiere contraste.
   - Se consumen los insumos configurados con referencia `IMG:<orderNumber>`.
   - El ítem pasa a `ACQUIRED` y la orden a `IN_PROGRESS`.
4. **Informe**: Imagenología guarda borrador (`technique`, `findings`, `impression`, `recommendation`, `reportNotes`) y luego valida.
   - La validación exige técnica, hallazgos e impresión diagnóstica.
   - Al validar todos los estudios la orden pasa a `COMPLETED` y se notifica al médico solicitante de órdenes internas.
5. **Corrección**: sobre informes validados, con motivo obligatorio y snapshot del informe anterior.
6. **Entrega**: solo órdenes completadas; registra fecha, responsable y método.
7. **Adjuntos**: PDF/JPG/PNG/WebP de hasta 10 MB por ítem mediante `StorageService` (local o S3). No se admite DICOM; para visores externos existe el campo de enlace de imágenes/PACS.

## Estados

- Orden: `REQUESTED` → `IN_PROGRESS` → `COMPLETED` / `CANCELLED`.
- Ítem: `PENDING` → `ACQUIRED` → `VALIDATED`.

## Privacidad y permisos

- Todo filtrado por `clinicId`; un ID de otra sede responde `404`.
- `DOCTOR`: solo órdenes propias o de pacientes con cita con ese médico; únicamente ve informes validados.
- `RECEPTION` / `ACCOUNTING`: datos administrativos y de pago; sin hallazgos, impresión ni adjuntos clínicos.
- `IMAGING`: acceso clínico completo, realización, informes, validación, corrección, adjuntos, cancelación y entrega.
- Permisos: `imaging:read`, `imaging:request`, `imaging:perform`, `imaging:report`, `imaging:validate`, `imaging:manage`, `imaging:cancel`, `imaging:deliver`.

## Catálogo

Administración → **Estudios de imagenología** (`/admin`). Campos principales: modalidad, categoría, región, precio, duración, tiempo de entrega, indicaciones de preparación, orden médica requerida, contraste, control de embarazo e insumos. Cada estudio se sincroniza con `ServiceCatalogItem` en el área `IMAGING`.

El catálogo puede cargarse masivamente desde Excel con **Importar Excel** en Administración (ver `docs/CATALOG_IMPORT.md`).

El seed demo carga estudios frecuentes de Tomografía, Ecografía y Rayos X. En producción el catálogo real se carga desde Administración.

## Integraciones

- **Órdenes de servicio**: origen `IMAGING_ORDER`, vínculo `imagingOrderId` y ítems con `imagingStudyTypeId`.
- **Inventario**: consumo de insumos al realizar el estudio.
- **Notificaciones**: `IMAGING_REPORT_READY` al médico solicitante; nunca incluye hallazgos en el correo.
- **PDF**: `/api/imaging-orders/:id/pdf` con datos del paciente, estudios, informes y QR de verificación.
- **Reportes**: `/api/reports/imaging` y pestaña **Imagenología** en `/reports`.

## Fuera de alcance

- Agenda de cupos/salas/equipos.
- Integración DICOM/PACS con visor de imágenes.
- Solicitud pública desde el sitio web.
