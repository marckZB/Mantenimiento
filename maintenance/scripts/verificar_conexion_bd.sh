#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib.sh"

require_env DB_URL DB_USERNAME DB_PASSWORD

if command -v mysql >/dev/null 2>&1; then
    MYSQL_CLIENT="$(command -v mysql)"
elif command -v mariadb >/dev/null 2>&1; then
    MYSQL_CLIENT="$(command -v mariadb)"
else
    maintenance_fail "No se encontró el cliente mysql ni mariadb."
fi

DB_TARGET_TEXT="$(parse_mysql_jdbc_url "$DB_URL")"
mapfile -t DB_TARGET <<< "$DB_TARGET_TEXT"
DB_HOST="${DB_TARGET[0]}"
DB_PORT="${DB_TARGET[1]}"
DB_NAME="${DB_TARGET[2]}"

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
MYSQL_DEFAULTS_FILE="$TEMP_DIR/mysql.cnf"
write_mysql_defaults_file "$MYSQL_DEFAULTS_FILE" "$DB_HOST" "$DB_PORT" "$DB_USERNAME" "$DB_PASSWORD"

maintenance_log "INFO" "Comprobando la conexión con MySQL mediante SELECT 1."
RESULT="$("$MYSQL_CLIENT" --defaults-extra-file="$MYSQL_DEFAULTS_FILE" \
    --connect-timeout=10 --batch --skip-column-names "$DB_NAME" \
    -e 'SELECT 1;')" \
    || maintenance_fail "No se pudo conectar con MySQL o ejecutar la consulta de comprobación."

[[ "$RESULT" == "1" ]] \
    || maintenance_fail "MySQL respondió, pero el resultado de SELECT 1 no fue el esperado."

maintenance_log "INFO" "Conexión con MySQL verificada correctamente; SELECT 1 respondió 1."
