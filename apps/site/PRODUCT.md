# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Pacientes y familias de la comunidad de la UNIOR y su entorno que necesitan consultar servicios médicos, reservar una cita en línea o pedir información. Personal de recepción, administración y profesionales médicos del Policonsultorio UNIOR administran las citas y el contenido del sitio desde Poli-ERP.

## Product Purpose

Sitio público oficial del Policonsultorio UNIOR. Presenta las especialidades y servicios de apoyo diagnóstico (laboratorio clínico, ecografía, tomografía y rayos X), explica cómo llegar y reservar, publica noticias y promociones vigentes administradas desde el ERP, y permite enviar una solicitud de cita desde el móvil o escritorio. El éxito es que una persona entienda la oferta en segundos, confíe en la institución y consiga solicitar una cita sin fricción; cada solicitud queda pendiente de revisión y confirmación por personal de la clínica.

## Positioning

Atención médica integral, laboratorio clínico e imagenología en un mismo lugar, con procesos organizados, tecnología de diagnóstico y trato humano. La reserva web es una solicitud responsable: el equipo de recepción confirma la cita antes de darla por válida.

## Operating Context

Sitio público independiente dentro del monorepo Poli-ERP (`apps/site`, Next.js App Router, puerto local 3002). Consume la API NestJS (`apps/api`): contenido público, especialidades y disponibilidad real, y creación de solicitudes de cita. El contenido institucional estable vive versionado en `apps/site/src/content`; noticias, promociones y solicitudes son dinámicos. Se usa principalmente desde teléfonos móviles en Bolivia, en español (es-BO).

## Capabilities and Constraints

- Páginas: Inicio, Servicios y detalle, Nosotros, Noticias y detalle, Promociones, Citas, Contacto y Privacidad.
- Reserva en línea con especialidad, médico, fecha, horario y datos del paciente; valida disponibilidad real, feriados, límite de 60 días y evita duplicados.
- La solicitud web se crea en estado `SCHEDULED` (pendiente de confirmación); el personal del ERP la confirma o rechaza. No se muestra como cita confirmada al paciente.
- Permisos `site-content:read` y `site-content:write` para administrar noticias y promociones desde el ERP.
- Contactos oficiales: WhatsApp 71847037, teléfono 252-71110, correo policonsultoriounior@gmail.com, Calle Potosí entre Bolívar y Sucre.
- Horario de atención publicado: lunes a viernes, 8:00 a 19:00.
- No inventar precios, resultados, testimonios, ratings ni especialistas adicionales.
- Stack y operación: Next.js, TypeScript, Tailwind, SSR/SSG; despliegue Docker/Dokploy.

## Brand Commitments

- Nombre: Policonsultorio UNIOR / UNIOR.
- Paleta de marca (`docs/BRAND.md`): rojo oscuro `#911A1C`, rojo principal `#C82022`, rojo brillante `#EE312E`, gris `#58595B`, claro `#F5F5F5`.
- En el sitio público el fondo es blanco/gris claro y el gris `#58595B` es el tono más oscuro permitido, usado como texto/acento/secundario; no se usa negro `#151518` como campo dominante.
- Logos WebP existentes en `apps/site/public/brand`, fotografía propia del tomógrafo en `apps/site/public/images/tomografo.jpeg` y set fotográfico del sitio registrado en `apps/site/src/content/images.ts`.
- Tono: claro, humano, profesional y cercano; sin tecnicismos innecesarios.
- La web debe sentirse propia del sector salud y de la marca; no copiar el diseño Blade anterior.

## Evidence on Hand

- `docs/BRAND.md` (paleta y usos de marca).
- `apps/site/public/brand/*` (logos oficiales) y `apps/site/public/images/` (fotografía propia del tomógrafo y fotos de apoyo temporales documentadas en `apps/site/IMAGES.md`).
- `apps/site/IMAGES.md`: ubicación, nombres, tamaños y tipos de foto que necesita el sitio, además de cómo cargar imágenes de noticias y promociones desde el ERP.
- Contenido validado de servicios, contacto y preguntas frecuentes en `apps/site/src/content`.
- Seed demo local de 3 noticias y 2 promociones; en producción el contenido debe cargarse desde el ERP.
- Especialista demo local de Traumatología para probar reservas; no usar nombres demo como profesionales reales en producción.

## Product Principles

1. La acción principal es reservar una cita; debe ser visible y comprensible desde el primer vistazo.
2. La claridad clínica manda: qué se ofrece, dónde, cuándo y qué sigue después.
3. Cada solicitud de cita muestra con honestidad que queda pendiente de confirmación del personal.
4. El contenido institucional debe ser fácil de escanear, leer y actualizar desde el ERP.
5. La identidad UNIOR se hace presente en composición, tipografía, color y movimiento, no en adornos genéricos.

## Accessibility & Inclusion

Estándar AA: contraste suficiente, navegación por teclado, foco visible, etiquetas de formulario, mensajes de estado con `aria-live`, jerarquía de encabezados, HTML semántico y respeto por `prefers-reduced-motion`. El idioma principal es `es-BO`.
