# Respaldos y restauración

Los scripts de `scripts/` respaldan los dos datos que no viven en Git y que son
necesarios para recuperar el sistema:

1. **PostgreSQL (`poli_erp`)**: pacientes, historia clínica, citas, laboratorio,
   imagenología, recetas, facturación, caja, contabilidad, inventario, usuarios,
   roles, auditoría, contenido del sitio y notificaciones.
2. **Archivos subidos (`UPLOADS_DIR`, por defecto `/app/uploads`)**: documentos de
   pacientes y adjuntos de imagenología referenciados por la base de datos.
3. **Secretos y configuración** (fuera de los scripts): variables de Dokploy
   (`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RESEND_API_KEY`, claves
   S3, etc.), guardarlas en un gestor de contraseñas. El código y las migraciones
   ya están en Git.

## Scripts disponibles

| Script | Qué hace |
| --- | --- |
| `scripts/backup-postgres.sh` | `pg_dump` en formato custom, cifrado opcional, checksum SHA-256, subida opcional a S3/R2/B2 y retención local. |
| `scripts/backup-uploads.sh` | Empaqueta `UPLOADS_DIR` en `.tar.gz`, cifrado opcional, checksum, subida opcional y retención local. |
| `scripts/backup-all.sh` | Ejecuta los dos respaldos anteriores con la misma marca de tiempo (`BACKUP_STAMP`). |
| `scripts/restore-postgres.sh` | Verifica checksum, descifra si aplica y restaura con `pg_restore` en la base destino. Exige `CONFIRM_RESTORE=yes`. |
| `scripts/restore-uploads.sh` | Verifica checksum, descifra si aplica y extrae los uploads en `UPLOADS_DIR`. Exige `CONFIRM_RESTORE=yes`. |
| `scripts/lib/backup-common.sh` | Funciones compartidas (lock, checksum, cifrado, subida y retención). |

## Cómo funcionan

### 1. Backup de PostgreSQL

```sh
export DATABASE_URL='postgresql://usuario:clave@host:5432/poli_erp?schema=public'
export BACKUP_DIR=/backups
export RETENTION_DAYS=30
# Opcional:
# export BACKUP_S3_URI=s3://poli-erp-backups/diario
# export BACKUP_ENCRYPTION_PASSPHRASE='frase larga y aleatoria'

sh scripts/backup-postgres.sh
```

Pasos internos:

- Crea un lock en `$BACKUP_DIR/.backup.lock` para evitar dos ejecuciones simultáneas.
- Genera el dump en un archivo temporal y solo lo renombra cuando termina bien.
- Si hay clave de cifrado, cifra con AES-256 (`openssl enc -pbkdf2`) y elimina el
  archivo plano; el resultado queda como `poli-erp-<timestamp>.dump.enc`.
- Escribe `poli-erp-<timestamp>.dump[.enc].sha256`.
- Si `BACKUP_S3_URI` está definido, sube el respaldo y su checksum con `aws` o
  `rclone`. Si no hay ninguna herramienta, **falla** en lugar de continuar.
- Borra archivos locales más antiguos que `RETENTION_DAYS`.

> Requisito de versión: `pg_dump`/`pg_restore` deben ser iguales o mayores que el
> servidor. Con PostgreSQL 18 usa un entorno con cliente 18 (por ejemplo el
> contenedor `postgres:18-alpine`). La imagen de la API no incluye `pg_dump`.

### 2. Backup de uploads

```sh
export UPLOADS_DIR=/app/uploads
export BACKUP_DIR=/backups
sh scripts/backup-uploads.sh
```

Genera `poli-erp-uploads-<timestamp>.tar.gz` (o `.tar.gz.enc`), su `.sha256`, lo
sube opcionalmente y aplica la misma retención local.

### 3. Backup completo coordinado

```sh
export DATABASE_URL='...'
export UPLOADS_DIR=/app/uploads
export BACKUP_DIR=/backups
sh scripts/backup-all.sh
```

Ambos archivos comparten el mismo `BACKUP_STAMP`, por lo que se pueden restaurar
como un conjunto consistente. Si no se quiere respaldar uno de los dos:

```sh
SKIP_UPLOADS=true sh scripts/backup-all.sh
SKIP_POSTGRES=true sh scripts/backup-all.sh
```

### 4. Ejecución automática diaria

En el VPS, con un archivo `/etc/poli-erp/backup.env` (ver `.env.backup.example`)
y un cron a las 03:00 hora local (baja actividad):

```cron
0 3 * * * cd /opt/poli-erp && set -a && . /etc/poli-erp/backup.env && set +a && sh scripts/backup-all.sh >> /var/log/poli-erp-backup.log 2>&1
```

Si el host no tiene cliente PostgreSQL 18, ejecutar el script dentro de un
contenedor con esa imagen (con `scripts/` y el volumen de uploads montados) o
instalar `postgresql-client-18` en el host. En Dokploy se puede programar como
tarea/cron del proyecto; solo hay que asegurar que `BACKUP_DIR` sea persistente o
que `BACKUP_S3_URI` esté configurado.

### 5. Dónde guardar los respaldos

Regla 3-2-1:

- **3 copias**: producción, copia local reciente y copia externa.
- **2 medios**: disco del VPS y almacenamiento de objetos externo.
- **1 fuera del VPS**: bucket S3-compatible privado (Cloudflare R2, Backblaze B2,
  AWS S3) en una cuenta/proyecto separado del VPS.

Recomendaciones:

- Bucket privado, con **versionado** y, si el proveedor lo permite, **object lock**
  o retención inmutable.
- Configurar una regla de lifecycle remota (por ejemplo, borrar objetos con más de
  30–90 días) porque la retención local no borra el bucket.
- Cifrar del lado del cliente con `BACKUP_ENCRYPTION_PASSPHRASE` o
  `BACKUP_ENCRYPTION_KEY_FILE`. Guardar la clave fuera del bucket. El cifrado
  usa el comando `openssl`; si ejecutas los scripts dentro de
  `postgres:18-alpine` instálalo antes (`apk add --no-cache openssl`) o usa un
  host/imagen que lo incluya.
- Credenciales de backup con permisos mínimos y separadas de las de la aplicación.
- No guardar respaldos dentro del repositorio Git, en `public/` ni en el mismo
  disco sin copia externa.
- Retención sugerida: diarios 14–30 días, semanales 8–12 semanas y mensuales
  6–12 meses (ajustar a la exigencia de conservación de la clínica/Universidad).
  La primera versión de los scripts conserva solo la ventana diaria local; para
  copias mensuales se puede usar una segunda programación o lifecycle del bucket.

### 6. Restauración

Siempre restaurar primero en una base/carpeta temporal, nunca directo sobre
producción sin ventana de mantenimiento.

```sh
# Base de datos
export DATABASE_URL='postgresql://.../poli_erp_restore'
export CONFIRM_RESTORE=yes
sh scripts/restore-postgres.sh /backups/poli-erp-20261231T030000Z.dump

# Si está cifrado, exportar la misma clave antes de restaurar:
# export BACKUP_ENCRYPTION_PASSPHRASE='...'
# sh scripts/restore-postgres.sh /backups/poli-erp-20261231T030000Z.dump.enc

# Uploads
export UPLOADS_DIR=/tmp/uploads_restore
export CONFIRM_RESTORE=yes
sh scripts/restore-uploads.sh /backups/poli-erp-uploads-20261231T030000Z.tar.gz
```

El script de restauración verifica el `.sha256` si existe, descifra si el archivo
termina en `.enc` y luego restaura. Validar después:

```sh
pnpm --filter @poli-erp/database exec prisma migrate status
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM clinics;"
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM patients;"
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM medical_records;"
```

Además, verificar que existan los archivos referenciados por
`documents.file_url` y `imaging_study_attachments.file_key` dentro de los uploads
restaurados.

### 6.1 Alertas de respaldo

Opcionalmente define `BACKUP_ALERT_WEBHOOK_URL` en `/etc/poli-erp/backup.env`. Al terminar cada respaldo (éxito o fallo) se envía un `POST` JSON con `status`, `message`, `host` y `timestamp`, usando `curl` o `wget`. Si el webhook falla, el respaldo no se aborta, solo se registra advertencia. Ver `docs/OBSERVABILITY.md`.

### 7. Prueba de restauración recomendada

Un backup no está completo hasta que se restaura. El repositorio incluye un simulacro automático:

```sh
export DATABASE_ADMIN_URL='postgresql://postgres:clave@host:5432/postgres'
export BACKUP_DIR=/backups
sh scripts/verify-restore.sh

# O indicar un dump concreto:
sh scripts/verify-restore.sh /backups/poli-erp-20261231T030000Z.dump
```

El script crea una base temporal, restaura el último dump (verificando checksum y descifrando si aplica), valida que existan clínicas/pacientes, restaura los uploads correspondientes en una carpeta temporal si encuentra el archivo con la misma marca y finalmente borra la base y carpeta temporales. Requiere privilegios para `CREATE DATABASE`/`DROP DATABASE`.

Sugerencia: programarlo semanalmente con `scripts/backup-cron.example` (domingo 04:00) y hacer un simulacro manual mensual documentando fecha, responsable y resultado.

Además, validar manualmente:

1. Crear una base temporal vacía.
2. Restaurar el dump y validar `prisma migrate status` y conteos de tablas clave.
3. Restaurar uploads en carpeta temporal y comprobar archivos referenciados.
4. Medir tiempo total (RTO) y anotar fecha/responsable.
5. Frecuencia: prueba automática o manual semanal y simulacro completo mensual;
   también antes de migraciones riesgosas.

## Límites actuales

- Los scripts hacen respaldo lógico diario. No implementan PITR (recuperación a un
  punto en el tiempo) ni archivo continuo de WAL; con un dump diario la pérdida
  máxima puede ser de hasta ~24 horas. Si se requiere menor RPO, evaluar
  `pgBackRest`/WAL-G o backups nativos del proveedor de PostgreSQL.
- No se respaldan secretos automáticamente: gestionarlos en un vault/gestor de
  contraseñas.
- El archivo `.env.backup.example` documenta las variables; no contiene secretos.
