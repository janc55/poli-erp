# Manual breve por rol

## SUPER_ADMIN

- Acceso transversal a todos los módulos.
- Exporta el padrón completo de pacientes en Excel (`GET /api/patients/export`); esta acción está reservada a este rol.
- Gestiona usuarios, roles, configuración de clínica, contabilidad y cierres fiscales.
- Puede reabrir períodos contables.
- No debe usarse para operación diaria; crear usuarios con roles específicos.

## ADMIN

- Operación completa de la clínica.
- Pacientes, citas, HCE, caja, recibos, inventario, reportes y contabilidad.
- No puede reabrir períodos contables (solo SUPER_ADMIN/ACCOUNTING).

## DOCTOR

- Consulta pacientes, citas e historias clínicas.
- Crea/edita HCE, recetas y órdenes de laboratorio.
- Consulta recibos y reportes clínicos.
- No accede a caja, inventario ni contabilidad.

## NURSE

- Consulta pacientes y documentos.
- Apoya en cola OPD, signos vitales y órdenes de servicio.
- No administra usuarios, contabilidad ni inventario sensible.

## RECEPTION

- Registra pacientes y agenda/reprograma citas.
- Check-in, cola OPD, órdenes de servicio, recibos y caja.
- No accede a usuarios, contabilidad ni inventario.
- Atiende el buzón de contactos del sitio (`contacts:read`, `contacts:write`).

## ACCOUNTING

- Plan de cuentas, mapeos, asientos, CxC/CxP, bancos y reportes.
- Cierra y reabre períodos fiscales.
- Accede a recibos y caja en modo consulta.
- No administra usuarios ni configuraciones clínicas.

## PHARMACY

- Inventario, productos, lotes, movimientos y recetas para dispensación.
- No accede a contabilidad ni configuración.

## LAB

- Órdenes de laboratorio, resultados y consulta de HCE/documentos.
- No accede a caja ni contabilidad.

## IMAGING

- Órdenes de imagenología: realiza estudios, registra y valida informes, adjunta archivos y marca entrega.
- Consulta HCE, pacientes, documentos, órdenes de servicio y reportes en modo lectura.
- No crea órdenes (las solicita recepción o el médico), no administra catálogos ni accede a caja o contabilidad.
- Los informes en borrador solo son visibles para administración e imagenología; los médicos ven únicamente informes validados de sus pacientes.

## PATIENT

- Rol reservado para portal del paciente (fuera del MVP operativo).

## Reglas transversales

- Toda operación queda auditada con usuario, acción, entidad e IP cuando aplica.
- El aislamiento por clínica se aplica siempre; un ID de otra sede responde `404`.
- Los cierres de caja y períodos contables son irreversibles sin el rol adecuado.
