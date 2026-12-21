# Cierre de gestión y exportaciones contables

## Exportaciones disponibles

Desde **Contabilidad** se puede exportar a PDF y Excel:

- Libro Mayor por cuenta (`general-ledger`).
- Balance de Sumas y Saldos (`trial-balance`).
- Estado de Resultados (`income-statement`).
- Balance General (`balance-sheet`).
- **Libro Diario** (`journal-book`): asientos contabilizados del rango de fechas,
  una fila por línea, con totales Debe/Haber. Botones PDF/Excel en la pestaña
  Libro Diario.
- **Cierre de Gestión** (`closing-summary`): resumen de la gestión con Estado de
  Resultados, Balance General, resultado del período, estado de cierre y asiento
  de cierre. Botones PDF/Excel en Resumen y períodos.
- **Cuentas por Cobrar** y **Cuentas por Pagar** (`receivables`, `payables`) en
  Excel desde la pestaña CxC / CxP / Bancos.
- **Antigüedad de saldos** (`receivables-aging`, `payables-aging`) en Excel con
  tramos por vencer, 1-30, 31-60, 61-90 y >90 días.
- **Recibos de Caja** (`receipts`) y **Vales de Caja** (`cash-vouchers`) en Excel,
  con filtro de estado/fechas y botones desde Recibos y Caja respectivamente.

El formato PDF usa el servicio pdfkit existente; el Excel se genera con `exceljs`.
Todas las exportaciones requieren el permiso `accounting:export` (el endpoint de
reportes ya lo exige).

## Cierre contable de gestión (fin de año)

El cierre de gestión es el cierre contable interno del Policonsultorio. El
**cierre fiscal/tributario** lo realiza la Universidad; este módulo no genera
declaraciones fiscales, pero deja los estados contables y el asiento de cierre
listos para entregar como respaldo.

### Qué hace el cierre

Al cerrar una gestión (`POST /api/accounting/fiscal-years/:id/close`):

1. Valida que la gestión no esté cerrada, que no existan asientos en borrador en
   el rango y que el período que contiene la fecha de cierre (diciembre) esté
   abierto.
2. Calcula saldos de todas las cuentas de Ingreso, Costo y Gasto con asientos
   contabilizados del año (excluyendo asientos de cierre previos).
3. Genera un asiento contable `TRANSFER` con `sourceType = PERIOD_CLOSING`:
   - Debita las cuentas de ingreso para dejarlas en cero.
   - Acredita las cuentas de costo y gasto para dejarlas en cero.
   - Lleva el resultado a `3.1.03.001 Resultado de la Gestión`.
   - Traspasa el resultado a `3.1.02.001 Resultados Acumulados` (si hay ganancia
     acredita Resultados Acumulados; si hay pérdida lo debita).
4. Cierra los períodos que estaban abiertos y marca `FiscalYear.isClosed = true`.
5. Registra auditoría (`FiscalYear`, acción `CLOSE`).

El Estado de Resultados excluye los asientos `PERIOD_CLOSING`, por lo que después
del cierre sigue mostrando el resultado operativo del año. El Balance General y
el Balance de Sumas y Saldos incluyen el asiento de cierre.

### Flujo recomendado antes de cerrar

1. Revisar que todas las operaciones del año estén registradas y contabilizadas
   (recibos, caja, inventario, CxC/CxP, ajustes).
2. Contabilizar o eliminar asientos en borrador.
3. Conciliar bancos y revisar cierres de caja del año.
4. Opcional: cerrar meses anteriores (enero–noviembre) dejando diciembre abierto.
5. Abrir **Contabilidad → Resumen y períodos → Cierre de gestión**:
   - Revisar la vista previa: ingresos, costos/gastos, resultado neto y bloqueos.
   - Descargar **Cierre PDF/Excel** como borrador o respaldo.
   - Pulsar **Cerrar gestión**, escribir el motivo y confirmar.
6. Guardar el PDF/Excel del cierre y respaldar la base de datos.

### Reapertura

Solo un `SUPER_ADMIN` o un usuario de Contabilidad (`ACCOUNTING`) pueden reabrir
una gestión cerrada (`POST /api/accounting/fiscal-years/:id/reopen`). La
reapertura:

- Verifica que no haya períodos bloqueados.
- Revierte el asiento de cierre (contra-asiento en la misma fecha de cierre).
- Vuelve a abrir los períodos y marca `isClosed = false`.
- Queda auditada con el motivo.

Después de corregir, se puede cerrar nuevamente; se genera un nuevo asiento de
cierre.

### Nota sobre el cierre fiscal

Como el Policonsultorio depende de la Universidad, el cierre fiscal (impuestos,
declaraciones, libros fiscales) se realiza a nivel Universidad. Si más adelante
se necesita, se pueden agregar exportaciones específicas (por ejemplo libro de
compras/ventas, resumen de ingresos por método de pago o conciliación de
recibos); actualmente los reportes anteriores cubren el control contable interno.
