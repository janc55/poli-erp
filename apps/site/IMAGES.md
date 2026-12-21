# Imágenes del sitio público

Las fotos del diseño fijo se cargan en `apps/site/public/images/`. El sitio las consume desde un registro central en `apps/site/src/content/images.ts`; si reemplazas un archivo manteniendo el mismo nombre y ruta, no hace falta tocar código.

## Dónde cargar cada tipo de imagen

| Tipo de imagen | Dónde se carga | Cómo se publica |
| --- | --- | --- |
| Fotos del diseño del sitio (portada, especialidades, diagnóstico, nosotros, contacto) | `apps/site/public/images/` respetando las subcarpetas y nombres de la tabla siguiente | Reemplaza el archivo y vuelve a desplegar el sitio (el `Dockerfile` copia `public/` dentro de la imagen). En local basta con refrescar. |
| Portada de una noticia | Archivo nuevo en `apps/site/public/images/noticias/` | En el ERP, entra a **Administración → Noticias**, edita o crea la noticia y pega la ruta pública en **URL de imagen de portada**, por ejemplo `/images/noticias/nombre-descriptivo.jpg` (o una URL https completa). |
| Imagen de una promoción | Archivo nuevo en `apps/site/public/images/promociones/` | En el ERP, entra a **Administración → Promociones**, edita o crea la promoción y pega la ruta pública en **URL de imagen**, por ejemplo `/images/promociones/nombre-descriptivo.jpg`. |

Las noticias y promociones también aceptan una URL externa (`https://...`), pero para el sitio final se recomienda alojar las fotos en el propio dominio para controlar peso, disponibilidad y derechos de uso.

## Imágenes actuales

Las fotos marcadas como **temporal** son fotografías de apoyo de Pexels usadas solo para validar la dirección visual y la composición. La foto del tomógrafo (`tomografo.jpeg`) es propia del Policonsultorio UNIOR. Antes de publicar, reemplaza las temporales por fotos propias del policonsultorio o por imágenes de banco con licencia verificada.

| Archivo en `apps/site/public/images/` | Uso en el sitio | Tamaño recomendado | Origen actual | Qué foto conviene poner |
| --- | --- | --- | --- | --- |
| `hero-consulta.jpg` | Portada de inicio, contacto y respaldo de noticias | 1600 × 1100 px (horizontal 3:2) | Temporal · Pexels 7579831 | Consulta o recepción real con luz natural, profesional y paciente conversando. |
| `tomografo.jpeg` | Portada (recuadro), imagenología y visión | 1600 × 900 px (horizontal 16:9) | Propia | Ya es del policonsultorio. Conservar o actualizar por una foto nítida del equipo. |
| `equipo/consulta-cercana.jpg` | Portada (Nosotros) y sección Nosotros | 1400 × 1900 px (vertical 3:4) | Temporal · Pexels 4266939 | Profesional del policonsultorio con paciente, o el equipo en una consulta. |
| `especialidades/pediatria.jpg` | Pediatría | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 5998450 | Consulta pediátrica con acompañante; preferentemente sin rostro de menor identificable. |
| `especialidades/ginecologia.jpg` | Ginecología y obstetricia | 1200 × 1600 px (vertical 3:4) | Temporal · Pexels 7089394 | Control prenatal o ecografía obstétrica. |
| `especialidades/medicina-interna.jpg` | Medicina interna | 1200 × 1600 px (vertical 3:4) | Temporal · Pexels 4266939 | Consulta médica con adulto. |
| `especialidades/medicina-preventiva.jpg` | Medicina preventiva y general | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 7579831 | Control preventivo o consulta general. |
| `especialidades/cardiologia.jpg` | Cardiología | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 5214992 | Auscultación o control cardiovascular. |
| `especialidades/dermatologia.jpg` | Dermatología | 1200 × 1600 px (vertical 3:4) | Temporal · Pexels 7446672 | Evaluación dermatológica de la piel. |
| `especialidades/traumatologia.jpg` | Traumatología | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 6094047 | Evaluación de rodilla, vendaje o rehabilitación. |
| `diagnostico/laboratorio.jpg` | Laboratorio clínico | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 8442574 | Toma de muestra o microscopio en el laboratorio. |
| `diagnostico/ecografia.jpg` | Ecografía | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 7108402 | Ecógrafo o ecografía en consulta. |
| `diagnostico/rayos-x.jpg` | Rayos X | 1200 × 900 px (horizontal 4:3) | Temporal · Pexels 7446985 | Sala de rayos X o revisión de una radiografía. |

### Fotos prioritarias para el policonsultorio

Si se consiguen fotos propias, este es el orden sugerido por impacto:

1. **Fachada o ingreso** y **recepción** (dan confianza y ayudan a llegar).
2. **Consulta real** médico-paciente (portada y Nosotros).
3. **Sala de imagenología**: tomógrafo, ecógrafo y rayos X.
4. **Laboratorio clínico** en funcionamiento.
5. **Especialidades** con profesional y paciente, una por servicio.
6. **Equipo humano** (recepción, médicos, técnicos) para noticias y redes.

## Criterios para elegir fotos

- **Luz y color:** claras, naturales y limpias; blancos, grises y tonos de piel. Evitar filtros oscuros, dominantes amarillas o fondos negros.
- **Encuadre:** horizontal (3:2 o 4:3) para tarjetas y secciones; vertical (3:4) para Nosotros y las especialidades verticales. Deja aire en los bordes porque las imágenes se recortan con `object-cover`.
- **Personas:** momentos reales de atención, sin poses rígidas de banco de imágenes. Evitar rostros de menores identificables sin autorización escrita.
- **Sin texto ni marcas:** no usar fotos con marcas de agua, logos de otras clínicas, texto impreso ni uniformes de otras instituciones.
- **Consentimiento:** si aparecen pacientes o personal real, contar con autorización para uso en la web.
- **Formato y peso:** JPG o WebP. Idealmente menos de 250 KB por imagen (hasta 400 KB en portadas). El sitio usa `next/image`, pero los archivos de `public/` se sirven tal cual, así que conviene comprimirlos antes de subirlos.
- **Nombres:** mantener exactamente los nombres de la tabla. Si agregas una imagen nueva, regístrala en `apps/site/src/content/images.ts` o súbela a `public/images/noticias/` o `public/images/promociones/` y referénciala desde el ERP.

## Cómo reemplazar una foto

1. Copia la foto nueva sobre el archivo existente en `apps/site/public/images/...` con el mismo nombre.
2. Revisa que el recorte se vea bien en escritorio y móvil.
3. Vuelve a construir y desplegar el sitio (`pnpm --filter @poli-erp/site build` y el flujo de Dokploy).
4. Si la foto es de una noticia o promoción, actualízala desde el ERP como se indica arriba; no requiere tocar el código.

La procedencia y los derechos de cada imagen deben mantenerse actualizados en la tabla anterior.
