# Diseño — Sitio público Policonsultorio UNIOR

## Direction contract

**THESIS:** El sitio es un pase de atención UNIOR en un policonsultorio luminoso: señalética roja de marca sobre muros blancos y gris claro, con fotografía real de la atención como material principal. El pase, los folios y el pulso ECG ordenan la experiencia sin oscurecerla.

**OWN-WORLD:** Blanco `#FFFFFF` y gris claro `#F5F5F5` como campos dominantes; rojo de marca `#911A1C → #C82022 → #EE312E` como energía y acento; gris `#58595B` como tono más oscuro permitido, usado en texto, bordes y detalles, nunca como campo dominante. Sin negro `#151518` en el sitio público. Tipografía display Bricolage Grotesque + Archivo para lectura. Tarjetas de radio moderado (12–16 px), bordes finos, tickets perforados, códigos de barras y fotografías enmarcadas en blanco.

**STORY:** La persona entiende en segundos qué ofrece el Policonsultorio UNIOR, ve caras y espacios reales, comprende que su reserva web es una solicitud revisada por recepción y empieza su solicitud desde el primer viewport. Después explora especialidades y diagnóstico con fotografías, conoce el trato humano, revisa promociones y noticias, y vuelve a agendar.

**FIRST VIEWPORT:** Fondo blanco con un lavado superior gris claro. Titular grande en gris `#58595B` con la palabra “tecnología” en rojo; formulario real de inicio de solicitud (selector de especialidad + “Ver horarios”) debajo. A la derecha, composición fotográfica: consulta médico-paciente en formato vertical, tomógrafo propio en un recuadro pequeño, tarjeta roja de “Atención integral” y un pase de atención blanco superpuesto sobre la foto. La línea de pulso ECG recorre el borde inferior de las páginas internas y desemboca en una banda roja con servicios en movimiento.

**FORM:** Dirección fundamentada en el pase de atención y la señalética hospitalaria, ahora en clave diurna y fotográfica. El rojo de marca solo aparece en acentos, estados activos, CTA, tickets y bandas; el gris `#58595B` es el límite máximo de oscuridad.

**FINISH:** “unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.”

## Sistema visual

### Color

| Rol | Token | Valor |
| --- | --- | --- |
| Campo principal | `paper` | `#FFFFFF` |
| Campo alterno / superficie suave | `mist` | `#F5F5F5` |
| Superficie de imagen / placeholder | `cloud` | `#ECEDEF` |
| Texto principal y máximo gris permitido | `ink` | `#58595B` |
| Texto secundario | `ink-500` | `#646567` |
| Rojo profundo (inicio de degradado) | `brand-800` | `#911A1C` |
| Rojo principal (texto y botones) | `brand-600` | `#C82022` |
| Rojo señal (fin de degradado / acentos) | `brand-500` | `#EE312E` |
| Rojo claro (fondos de aviso) | `brand-50` | `#FFF1F0` |
| Blanco sobre rojo | `white` | `#FFFFFF` |

- Campos dominantes: `paper` y `mist` alternados. Ninguna sección usa un campo oscuro; no se usa `#151518`.
- El rojo de marca se reserva para CTA, banda de servicios, encabezados de pase, acentos de estado activo, etiquetas y cifras. No se usa como fondo de secciones completas salvo la banda del ticker y el pase de solicitud.
- El degradado de marca se reserva para CTA principales, pases y acentos. En botones y paneles con texto blanco se usa `linear-gradient(135deg, #911A1C, #C82022)` para mantener contraste AA; el rojo brillante `#EE312E` queda para acentos gráficos, la banda de servicios y estados hover.
- Texto sobre rojo: blanco puro; los textos secundarios sobre rojo usan `white/80` o más.
- El gris `#58595B` y sus derivados más claros se usan para texto, bordes, líneas, iconos y fondos secundarios (`mist`).

### Fotografía

- La fotografía es material estructural, no decorativa: portada, explorador de especialidades, diagnóstico, Nosotros, contacto y noticias.
- Registro central en `apps/site/src/content/images.ts`; archivos en `apps/site/public/images/`.
- Todas las fotos se muestran limpias y luminosas, sin filtros oscuros ni superposiciones negras. Las etiquetas sobre foto usan fondos blancos con texto rojo.
- Las fotos temporales de banco están documentadas en `IMAGES.md` y deben reemplazarse por fotos propias del policonsultorio.
- Noticias y promociones aceptan imagen desde el ERP; si no hay imagen, usan una foto de respaldo del sitio o el bloque rojo de marca.

### Tipografía

- Display: **Bricolage Grotesque** (600–700), tracking entre `-0.02em` y `-0.04em`, escala hasta `5.5rem`.
- Cuerpo/UI: **Archivo** (400–700).
- Sin etiquetas pequeñas en mayúsculas encima de cada titular; la jerarquía la sostienen tamaño, peso, color y reglas. Las etiquetas en mayúsculas se reservan para rótulos de pase, categorías y campos de datos.

### Movimiento

- Momento focal: entrada del hero (titular enmascarado, composición fotográfica que se asienta, sello circular) y pulso ECG en páginas internas.
- Ritmo: marquesina de servicios en bucle pausable; fila de especialidades con estado activo que responde a foco/click; sello circular en rotación lenta; revelados por intersección solo cuando el JS está disponible.
- `prefers-reduced-motion`: sin rotación ni marquesina en movimiento; los revelados y transiciones de estado se mantienen instantáneos o por color, sin desplazamiento.

### Voz de interfaz

- La reserva web se llama **solicitud de cita**; el estado visible es **pendiente de confirmación** hasta que recepción valida.
- Botones nombran la acción: “Ver horarios”, “Enviar solicitud de cita”, “Consultar por WhatsApp”, “Confirmar cita” (ERP).
- Errores indican causa y siguiente paso.

## Restricciones de marca aprendidas

- El negro `#151518` queda fuera del sitio público. El tono más oscuro permitido es el gris `#58595B`, y siempre como texto, acento o superficie secundaria.
- La marca se reconoce por el rojo UNIOR, la tipografía expresiva y la señalética del pase, no por fondos oscuros.
- Cualquier propuesta futura debe apoyarse en fotografía real del policonsultorio antes que en bloques de color.
