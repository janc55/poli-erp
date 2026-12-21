# Identidad visual — Policonsultorio UNIOR

## Paleta

| Uso | Color |
| :--- | :--- |
| Rojo oscuro (inicio del degradado) | `#911A1C` |
| Rojo principal | `#C82022` |
| Rojo brillante (fin del degradado) | `#EE312E` |
| Gris de acento | `#58595B` |
| Fondo claro | `#F5F5F5` |
| Superficie oscura | `#151518` |

El degradado de marca se usa en botones principales y en el panel del login:

```css
background-image: linear-gradient(135deg, #911A1C, #EE312E);
```

## Recursos

```text
apps/web/public/brand/
  logo.webp                    # horizontal a color
  logo-blanco.webp             # icono blanco
  logo-vertical.webp           # vertical a color
  logo-vertical-blanco.webp    # vertical blanco
  icon.webp                    # icono / favicon

apps/api/src/assets/brand/
  logo.png                     # PNG horizontal para PDFs
```

Los archivos WebP se usan en la web. Para PDFKit se mantiene una versión PNG porque no soporta WebP.

## Uso

- Login: panel rojo con `logo-vertical-blanco.webp`.
- Sidebar claro: `logo.webp`.
- Sidebar oscuro: `logo-blanco.webp` + texto UNIOR.
- PDFs: `logo.png` en cabecera A4 y ticket 80 mm.
- Metadatos: `/brand/icon.webp`.

## Sitio público

El sitio público (`apps/site`) usa una lectura diurna de la marca: superficies blancas y `#F5F5F5`, rojo de marca como acento/energía y fotografía real como material principal. En ese sitio el gris `#58595B` es el tono más oscuro permitido y se usa como texto, acento o superficie secundaria; no se emplea `#151518` como campo dominante. Ver `apps/site/DESIGN.md` e `apps/site/IMAGES.md`.

## Modo oscuro

- Tokens en `apps/web/tailwind.config.ts` y `apps/web/src/styles/globals.css`.
- Toggle en login y header.
- Persistencia en `localStorage` (`poli-theme`).
- Respeta `prefers-color-scheme` en la primera visita.
- Los estados semánticos (error, éxito, advertencia) conservan su color e incluyen texto/icono.
