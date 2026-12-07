#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib.sh"

require_env DB_URL DB_USERNAME DB_PASSWORD
require_backup_remote
require_command gzip
require_command rclone

if command -v mysqldump >/dev/null 2>&1; then
    MYSQLDUMP="$(command -v mysqldump)"
elif command -v mariadb-dump >/dev/null 2>&1; then
    MYSQLDUMP="$(command -v mariadb-dump)"
else
    maintenance_fail "No se encontró mysqldump ni mariadb-dump."
fi

DB_TARGET_TEXT="$(parse_mysql_jdbc_url "$DB_URL")"
mapfile -t DB_TARGET <<< "$DB_TARGET_TEXT"
DB_HOST="${DB_TARGET[0]}"
DB_PORT="${DB_TARGET[1]}"
DB_NAME="${DB_TARGET[2]}"

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
MYSQL_DEFAULTS_FILE="$TEMP_DIR/mysql.cnf"
BACKUP_FILE="$TEMP_DIR/medina-db-$(date -u '+%Y%m%dT%H%M%SZ').sql.gz"
write_mysql_defaults_file "$MYSQL_DEFAULTS_FILE" "$DB_HOST" "$DB_PORT" "$DB_USERNAME" "$DB_PASSWORD"

maintenance_log "INFO" "Iniciando respaldo comprimido de la base de datos configurada."
"$MYSQLDUMP" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" \
    --single-transaction --quick --skip-lock-tables "$DB_NAME" \
    | gzip -c > "$BACKUP_FILE"
gzip -t "$BACKUP_FILE" || maintenance_fail "El archivo comprimido no pasó la verificación gzip."
[[ -s "$BACKUP_FILE" ]] || maintenance_fail "El archivo de respaldo está vacío."

BACKUP_NAME="$(basename -- "$BACKUP_FILE")"
REMOTE_FILE="${BACKUP_REMOTE%/}/$BACKUP_NAME"
rclone copyto "$BACKUP_FILE" "$REMOTE_FILE" \
    || maintenance_fail "No se pudo enviar el respaldo al almacenamiento remoto."
rclone cat "$REMOTE_FILE" | gzip -t \
    || maintenance_fail "El respaldo remoto no pasó la verificación gzip."

maintenance_log "INFO" "Respaldo creado y verificado: $BACKUP_NAME"
