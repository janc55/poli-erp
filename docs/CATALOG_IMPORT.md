# Importación de catálogos desde Excel

Administración permite cargar masivamente el catálogo de **Laboratorio** y **Imagenología** desde archivos Excel `.xlsx` con datos básicos. La importación crea registros nuevos y actualiza los existentes por nombre (sin distinguir mayúsculas), sin borrar analitos ni insumos ya configurados.

## Dónde se usa

- **Administración → Exámenes de laboratorio → Importar Excel**
- **Administración → Estudios de imagenología → Importar Excel**

Cada pestaña incluye el botón **Descargar plantilla**, que genera un `.xlsx` con las columnas oficiales, filas de ejemplo y una hoja de instrucciones. Las filas cuyo nombre empieza con `EJEMPLO:` se ignoran automáticamente, por lo que se puede subir la plantilla sin editar sin crear registros.

Endpoints (requieren `laboratory:manage` o `imaging:manage`):

```text
GET  /api/lab-orders/exam-types/import-template
POST /api/lab-orders/exam-types/import          (multipart campo file)
GET  /api/imaging-orders/study-types/import-template
POST /api/imaging-orders/study-types/import     (multipart campo file)
```

## Plantilla de Laboratorio

| Columna | Obligatoria | Notas |
| --- | --- | --- |
| `Nombre` | Sí | Clave para crear o actualizar el examen. |
| `Categoría` | No | Ej. Hematología, Química sanguínea. |
| `Tipo de muestra` | No | Ej. SUERO, SANGRE_ENTERA. |
| `Método` | No | Ej. Automatizado, Enzimático. |
| `Precio (Bs)` | Sí | Acepta `80`, `80.50`, `1.234,56` o `Bs 80`. |
| `Tiempo de entrega (horas)` | No | Entero mayor o igual a 0. |
| `Requiere orden médica` | No | `Sí`/`No`. Vacío = Sí. |
| `Código LOINC` | No | Formato `12345-6`; si se informa, se valida. |

Los exámenes nuevos se crean con un analito genérico `RES` / `Resultado` de tipo texto para poder usarse de inmediato. Si necesitas analitos específicos, edítalos en Administración antes de registrar órdenes del examen. Los exámenes existentes conservan sus analitos e insumos.

## Plantilla de Imagenología

| Columna | Obligatoria | Notas |
| --- | --- | --- |
| `Nombre` | Sí | Clave para crear o actualizar el estudio. |
| `Modalidad` | No | Rayos X, Ecografía, Tomografía, Resonancia magnética, Mamografía, Fluoroscopía u Otro. Si está vacía se infiere por nombre/categoría. |
| `Categoría` | No | Ej. Tomografía, Ecografía, Rayos X. |
| `Región / parte del cuerpo` | No | Ej. Abdomen, Tórax, Rodilla. |
| `Precio (Bs)` | Sí | Mismo formato que laboratorio. |
| `Duración (min)` | No | Entero mayor o igual a 0. |
| `Tiempo de entrega (horas)` | No | Entero mayor o igual a 0. |
| `Requiere orden médica` | No | `Sí`/`No`. Vacío = Sí. |
| `Requiere contraste` | No | `Sí`/`No`. Vacío = No. |
| `Control de embarazo` | No | `Sí`/`No`. Vacío = No. |
| `Preparación` | No | Indicaciones para el paciente. |
| `Descripción` | No | Descripción del estudio. |

Los estudios existentes conservan sus insumos configurados.

## Comportamiento y resultados

- Tamaño máximo del archivo: **5 MB**. Formato soportado: `.xlsx`.
- Se procesa la **primera hoja** del libro; no se deben cambiar los nombres de las columnas.
- Si una fila tiene error, las demás continúan importándose. Al finalizar se muestra un resumen con:
  - filas procesadas,
  - creados,
  - actualizados,
  - filas con error (número de fila, nombre y motivo).
- Nombres duplicados dentro del mismo archivo se reportan como error en la segunda aparición.
- Cada alta/actualización sincroniza el ítem correspondiente en el catálogo de servicios (`LABORATORY` o `IMAGING`) y queda auditada.
- No se importan precios históricos, resultados, órdenes, pacientes ni insumos; solo datos básicos del catálogo.
