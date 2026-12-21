# Inventario: importación y exportación

## Exportación

En **Inventario → Productos → Exportar Excel** se descarga un libro `.xlsx` con:

- **Productos**: código, nombre, categoría, descripción, unidad, precios de compra
  y venta, stock actual, stock mínimo/máximo, ubicación, fabricante,
  presentación, concentración, proveedor, activo y fechas.
- **Lotes**: código y nombre del producto, lote, vencimiento y cantidad actual.
- **Movimientos**: fecha, producto, tipo, cantidad, lote, motivo, referencia y
  usuario.
- **Proveedores**: código, nombre, teléfono, correo, dirección y activo.

La exportación incluye productos activos e inactivos. Queda registrada en
auditoría como `EXPORT` sobre `Inventory`.

## Importación de productos

En **Inventario → Productos → Importar Excel**:

- Descarga la plantilla (`/api/inventory/products/import-template`).
- Columnas obligatorias: **Nombre** y **Categoría**.
- Categorías válidas: Medicamento genérico, Medicamento de marca, Medicamento
  controlado, Insumo médico, Equipo médico, Material de oficina.
- Columnas opcionales: Código, Descripción, Unidad, Precio compra (Bs),
  Precio venta (Bs), Stock inicial, Stock mínimo, Stock máximo, Ubicación,
  Fabricante, Presentación, Concentración, Código proveedor y Activo.
- Las filas cuyo nombre empieza con `EJEMPLO:` se ignoran.
- Si se informa **Código** y existe un producto con ese código, se actualizan sus
  datos básicos. Si no hay código, se busca por nombre.
- **El stock actual no se sobrescribe en productos existentes**; `Stock inicial`
  solo se usa al crear un producto nuevo. Para ajustar stock se deben usar los
  movimientos de inventario (así se mantiene la trazabilidad y el asiento
  contable).
- Si se indica un `Código proveedor`, debe existir en el catálogo de proveedores de la clínica. Los proveedores están aislados por sede y el código es único dentro de cada clínica.
- Se devuelve un resumen con filas procesadas, creadas, actualizadas y errores por
  fila; las filas con error no bloquean las demás.

## Importación de proveedores

En **Inventario → Proveedores → Importar Excel**:

- Columnas obligatorias: **Código** y **Nombre**.
- Opcionales: Teléfono, Correo, Dirección, Activo.
- Hace upsert por código de proveedor (crea o actualiza).
