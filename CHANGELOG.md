# Changelog

## [Sin publicar] — 2026-12-21

### Imagenología

- Nuevo módulo de órdenes de imagenología (Tomografía, Ecografía, Rayos X): catálogo administrable, órdenes internas/externas/directas, bandeja de trabajo, realización con checklist de seguridad, informe narrativo, validación, corrección con trazabilidad, adjuntos y PDF.
- Nuevo rol `IMAGING` con permisos granulares `imaging:*`, acceso desde HCE, sidebar, Administración y Reportes.
- Integración con órdenes de servicio (`IMAGING_ORDER`), seguros, adelantos, inventario de insumos y notificación `IMAGING_REPORT_READY`.
- Estudios demo frecuentes de Tomografía, Ecografía y Rayos X en el seed.
- Importación masiva desde Excel `.xlsx` para catálogos de laboratorio e imagenología, con plantillas descargables, actualización por nombre y reporte de filas con error. Ver `docs/CATALOG_IMPORT.md`.

## [1.1.0] — 2026-12-04

### Branding y experiencia

- Rediseño visual con la línea gráfica de Policonsultorio UNIOR: rojo `#911A1C → #EE312E`, blanco y gris `#58595B`.
- Login en pantalla dividida con panel rojo, logo vertical blanco y formulario optimizado.
- Logo horizontal en el sidebar y versión blanca para modo oscuro.
- Nuevos tokens de color y componentes compartidos (botones, inputs, tablas, modales, tabs y alertas).
- Modo oscuro con persistencia local, detección de preferencia del sistema y toggle en login/header.
- Logo integrado en PDFs (A4 y 80 mm), favicon/metadatos y recursos de marca centralizados.

## [1.0.0] — 2026-12-04

### Añadido

- ERP de policonsultorio: pacientes, citas, cola OPD, HCE, recetas, laboratorio, inventario, seguros, caja, recibos y reportes.
- RBAC con permisos por módulo, auditoría y aislamiento multi-sede.
- Órdenes de servicio, pagos mixtos, vales de caja, arqueo y cierre.
- PDFs A4/80 mm y almacenamiento local/S3.
- Contabilidad de partida doble: plan de cuentas, períodos, asientos CI/CE/CT, reversión, CxC/CxP y bancos.
- Integración contable automática desde recibos, caja, inventario y pagos.
- Libro Mayor, Balance de Sumas y Saldos, Estado de Resultados y Balance General con exportación PDF/XLSX.
- UI `/accounting` con resumen, diario, mayor, plan/mapeo, estados financieros y finanzas.
- Dockerfiles multi-stage, Docker Compose, Nixpacks de respaldo y guía Dokploy.
- Seed de producción con SUPER_ADMIN desde variables de entorno.

### Seguridad

- Next.js 15.5.29, React 19.3.1 y overrides para dependencias transitivas vulnerables.
- `pnpm audit --prod`: 0 críticas y 0 altas.
- Rate limiting global y específico en login/recuperación.
- Helmet, CORS multi-origen, WebSocket autenticado y uploads validados.
- Pruebas E2E de RBAC, IDOR, cabeceras, CORS y throttling.

### Calidad

- 139 pruebas unitarias API, 10 pruebas web y 13 pruebas E2E.
- Documentación: despliegue, migraciones, roles, seguridad y performance.
