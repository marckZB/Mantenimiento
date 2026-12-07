#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib.sh"

require_env DB_URL RESTORE_DB_URL RESTORE_DB_USERNAME RESTORE_DB_PASSWORD CONFIRM_TEST_RESTORE
require_backup_remote
[[ "$CONFIRM_TEST_RESTORE" == "YES" ]] \
    || maintenance_fail "La restauración solo se ejecuta si CONFIRM_TEST_RESTORE=YES."
require_command rclone
require_command gzip

if command -v mysql >/dev/null 2>&1; then
    MYSQL_CLIENT="$(command -v mysql)"
elif command -v mariadb >/dev/null 2>&1; then
    MYSQL_CLIENT="$(command -v mariadb)"
else
    maintenance_fail "No se encontró el cliente mysql ni mariadb."
fi

SOURCE_TARGET_TEXT="$(parse_mysql_jdbc_url "$DB_URL")"
RESTORE_TARGET_TEXT="$(parse_mysql_jdbc_url "$RESTORE_DB_URL")"
mapfile -t SOURCE_TARGET <<< "$SOURCE_TARGET_TEXT"
mapfile -t RESTORE_TARGET <<< "$RESTORE_TARGET_TEXT"
SOURCE_DB="${SOURCE_TARGET[2]}"
RESTORE_HOST="${RESTORE_TARGET[0]}"
RESTORE_PORT="${RESTORE_TARGET[1]}"
RESTORE_DB="${RESTORE_TARGET[2]}"

[[ "$RESTORE_DB" =~ (_test|_testing|_prueba)$ ]] \
    || maintenance_fail "RESTORE_DB_URL debe apuntar a una base de prueba terminada en _test, _testing o _prueba."
if [[ "${SOURCE_TARGET[0]}:${SOURCE_TARGET[1]}/${SOURCE_DB}" == "$RESTORE_HOST:$RESTORE_PORT/$RESTORE_DB" ]]; then
    maintenance_fail "La base de destino coincide con la base principal; se canceló la restauración."
fi

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
MYSQL_DEFAULTS_FILE="$TEMP_DIR/restore.cnf"
BACKUP_FILE="$TEMP_DIR/latest.sql.gz"
write_mysql_defaults_file "$MYSQL_DEFAULTS_FILE" "$RESTORE_HOST" "$RESTORE_PORT" \
    "$RESTORE_DB_USERNAME" "$RESTORE_DB_PASSWORD"

BACKUP_NAME="$(latest_backup_name)"
maintenance_log "INFO" "Descargando respaldo para restauración de prueba: $BACKUP_NAME"
rclone copyto "${BACKUP_REMOTE%/}/$BACKUP_NAME" "$BACKUP_FILE" \
    || maintenance_fail "No se pudo descargar el respaldo seleccionado."
gzip -t "$BACKUP_FILE" || maintenance_fail "El respaldo descargado está dañado."

TABLE_COUNT="$("$MYSQL_CLIENT" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" \
    --batch --skip-column-names "$RESTORE_DB" \
    -e 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE();')" \
    || maintenance_fail "No se pudo consultar la base de prueba. Créala antes de restaurar."
[[ "$TABLE_COUNT" =~ ^[0-9]+$ ]] || maintenance_fail "No se pudo determinar si la base de prueba está vacía."
[[ "$TABLE_COUNT" -eq 0 ]] \
    || maintenance_fail "La base de prueba debe estar vacía; no se modificó ningún dato."

maintenance_log "INFO" "Restaurando en una base de prueba vacía: $RESTORE_DB"
gzip -dc "$BACKUP_FILE" \
    | "$MYSQL_CLIENT" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" "$RESTORE_DB"

RESTORED_TABLE_COUNT="$("$MYSQL_CLIENT" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" \
    --batch --skip-column-names "$RESTORE_DB" \
    -e 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE();')"
[[ "$RESTORED_TABLE_COUNT" =~ ^[0-9]+$ && "$RESTORED_TABLE_COUNT" -gt 0 ]] \
    || maintenance_fail "La restauración terminó, pero no se encontraron tablas en la base de prueba."

maintenance_log "INFO" "Restauración de prueba correcta; tablas disponibles: $RESTORED_TABLE_COUNT"
