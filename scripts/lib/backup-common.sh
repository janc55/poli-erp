#!/bin/sh
# Funciones compartidas por los scripts de respaldo y restauración.
# Compatible con /bin/sh (Alpine/BusyBox y Debian/Ubuntu).

log() {
  printf '%s\n' "$*"
}

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Falta el comando '$1' en el PATH."
}

# Prisma usa ?schema=public en DATABASE_URL, pero las herramientas de
# PostgreSQL (pg_dump/pg_restore) no reconocen ese parámetro. Se elimina antes
# de pasarla a libpq, conservando otros parámetros como sslmode.
sanitize_database_url() {
  printf '%s' "$1" | sed -E 's/([?&])schema=[^&]*&?/\1/; s/\?&/?/; s/[?&]$//'
}

# Lista de archivos temporales a borrar al salir.
BACKUP_TEMP_FILES="${BACKUP_TEMP_FILES:-}"

add_temp_file() {
  BACKUP_TEMP_FILES="${BACKUP_TEMP_FILES}
$1"
}

cleanup_temp_files() {
  OLD_IFS=$IFS
  IFS='
'
  for file in $BACKUP_TEMP_FILES; do
    [ -n "$file" ] && rm -f "$file"
  done
  IFS=$OLD_IFS
}

acquire_backup_lock() {
  lock_dir="$1/.backup.lock"
  if ! mkdir "$lock_dir" 2>/dev/null; then
    die "Ya hay un respaldo en ejecución (lock: $lock_dir). Si es un proceso colgado, elimina ese directorio manualmente."
  fi
  BACKUP_LOCK_DIR="$lock_dir"
  trap 'release_backup_lock; cleanup_temp_files' EXIT INT TERM HUP
}

release_backup_lock() {
  if [ -n "${BACKUP_LOCK_DIR:-}" ]; then
    rmdir "$BACKUP_LOCK_DIR" 2>/dev/null || true
    BACKUP_LOCK_DIR=""
  fi
}

sha256_file() {
  file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$file" | sed 's/^.*= //'
  else
    die "No se encontró sha256sum, shasum ni openssl para calcular el checksum."
  fi
}

write_checksum() {
  file="$1"
  hash="$(sha256_file "$file")" || die "No se pudo calcular el checksum de $file"
  printf '%s  %s\n' "$hash" "$(basename "$file")" > "${file}.sha256"
  chmod 600 "${file}.sha256"
}

verify_checksum() {
  file="$1"
  checksum="${file}.sha256"
  if [ ! -f "$checksum" ]; then
    log "ADVERTENCIA: no existe $checksum; se omite la verificación de integridad."
    return 0
  fi
  expected="$(awk 'NR==1 {print $1}' "$checksum")"
  [ -n "$expected" ] || die "Checksum inválido: $checksum"
  actual="$(sha256_file "$file")" || die "No se pudo calcular el checksum de $file"
  [ "$expected" = "$actual" ] || die "Checksum no coincide para $file. El archivo está corrupto o fue alterado."
  log "Checksum verificado: $(basename "$file")"
}

encryption_enabled() {
  [ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ] || [ -n "${BACKUP_ENCRYPTION_KEY_FILE:-}" ]
}

encryption_pass_arg() {
  if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
    printf '%s' "env:BACKUP_ENCRYPTION_PASSPHRASE"
  elif [ -n "${BACKUP_ENCRYPTION_KEY_FILE:-}" ]; then
    [ -f "$BACKUP_ENCRYPTION_KEY_FILE" ] || die "No existe BACKUP_ENCRYPTION_KEY_FILE: $BACKUP_ENCRYPTION_KEY_FILE"
    printf '%s' "file:$BACKUP_ENCRYPTION_KEY_FILE"
  else
    die "Configura BACKUP_ENCRYPTION_PASSPHRASE o BACKUP_ENCRYPTION_KEY_FILE."
  fi
}

encrypt_file() {
  input="$1"
  output="$2"
  require_cmd openssl
  pass_arg="$(encryption_pass_arg)"
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
    -in "$input" -out "$output" -pass "$pass_arg"
}

decrypt_file() {
  input="$1"
  output="$2"
  require_cmd openssl
  pass_arg="$(encryption_pass_arg)"
  if ! openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
    -in "$input" -out "$output" -pass "$pass_arg" 2>/dev/null; then
    die "No se pudo descifrar $(basename "$input"). Verifica la clave de cifrado."
  fi
}

upload_backup_file() {
  file="$1"
  [ -n "${BACKUP_S3_URI:-}" ] || return 0
  [ -f "$file" ] || die "No existe el archivo a subir: $file"
  basename_file="$(basename "$file")"
  if command -v aws >/dev/null 2>&1; then
    log "Subiendo a S3: ${BACKUP_S3_URI%/}/$basename_file"
    aws s3 cp "$file" "${BACKUP_S3_URI%/}/$basename_file" >/dev/null
  elif command -v rclone >/dev/null 2>&1; then
    log "Subiendo con rclone a $BACKUP_S3_URI/$basename_file"
    rclone copy "$file" "$BACKUP_S3_URI" >/dev/null
  else
    die "BACKUP_S3_URI está definido pero no hay aws ni rclone instalados."
  fi
}

apply_local_retention() {
  dir="$1"
  pattern="$2"
  days="${RETENTION_DAYS:-30}"
  log "Aplicando retención de $days días en $dir"
  find "$dir" -type f -name "$pattern" -mtime "+$days" -delete
}
