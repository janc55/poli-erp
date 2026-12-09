# Performance y consultas — Fase 13

**Fecha:** 2026-12-04  
**Método:** `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` sobre PostgreSQL local + revisión de servicios.

## 1. Consultas calientes

| Consulta | Índice utilizado | Filas | Tiempo |
| :--- | :--- | ---: | ---: |
| Listado de pacientes por sede y apellido | `patients_clinicId_lastName_firstName_idx` | 1 | ~0.04 ms |
| Citas por sede y rango de fecha | `appointments_clinicId_dateTime_idx` | 2 | ~0.03 ms |
| Cola del día por sede/estado | `queue_entries` (tabla pequeña; unique/index por sede+fecha) | 0 | ~0.03 ms |
| Órdenes de servicio por sede/estado | `service_orders_clinicId_status_createdAt_idx` (tabla pequeña) | 0 | ~0.02 ms |
| Recibos por sede ordenados por fecha | `payment_receipts_clinicId_issuedAt_idx` | 0 | ~0.04 ms |
| Asientos por sede/estado/fecha | `journal_entries_clinicId_entryDate_status_idx` (tabla pequeña) | 0 | ~0.03 ms |
| Sumas y saldos por cuenta | join `journal_entries` + `journal_entry_lines` | 0 | ~0.02 ms |
| Productos bajo stock mínimo | `products_clinicId_code_key` + filtro | 1 | ~0.05 ms |

Los planes con `Seq Scan` corresponden a tablas con 0–2 filas, donde PostgreSQL prefiere escanear la tabla completa; con volumen real se apoyará en los índices existentes.

## 2. Índices relevantes

- `Patient(clinicId, lastName, firstName)` y `(clinicId, phone)`.
- `Appointment(clinicId, dateTime)`, `(doctorId, dateTime)`, `(patientId, dateTime)`, `(clinicId, status)`.
- `QueueEntry(clinicId, specialtyId, queueDate, turnNumber)` único y `(clinicId, queueDate, status)`.
- `PaymentReceipt(clinicId, issuedAt)`, `(cashSessionId, status)`.
- `ServiceOrder(clinicId, orderNumber)` único, `(clinicId, status, createdAt)`.
- `JournalEntry(clinicId, entryNumber)` único, `(clinicId, entryDate, status)`, `(sourceType, sourceId)`.
- `JournalEntryLine(accountId)`.
- `InventoryMovement(productId, createdAt)`.
- `Document(patientId, type)`.
- `Audit(entity, entityId)` y `(userId, createdAt)`.

## 3. N+1 y agregaciones

- `ReportsService.doctorProductivity`: una consulta `groupBy` por médico/estado + una consulta de médicos.
- `ReportsService.clinical`: un `groupBy` de diagnósticos + una consulta de códigos CIE-10.
- Inventario: `lowStock` usa filtro SQL `stock <= minStock`, sin cargar todo en memoria.
- Contabilidad: reportes usan `groupBy` por cuenta y agregados en base de datos.
- Cola OPD: listado y ocupación resuelven relaciones en una sola consulta Prisma.

## 4. Recomendaciones de seguimiento

- Repetir `EXPLAIN ANALYZE` con datos de producción (>50k citas/recibos) y ajustar estadísticas/índices.
- Medir tamaño de PDFs generados y considerar compresión si superan 1 MB.
- Mantener `pnpm audit --prod` en CI y revisar anualmente los avisos moderados de Nest/qs.
