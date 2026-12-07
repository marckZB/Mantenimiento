#!/usr/bin/env bash
set -Eeuo pipefail

maintenance_log() {
    printf '%s [%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$1" "$2"
}

maintenance_fail() {
    maintenance_log "ERROR" "$1"
    exit 1
}

require_command() {
    command -v "$1" >/dev/null 2>&1 || maintenance_fail "No se encontró el comando requerido: $1"
}

require_env() {
    local name
    for name in "$@"; do
        [[ -n "${!name:-}" ]] || maintenance_fail "Falta configurar la variable $name."
    done
}

parse_mysql_jdbc_url() {
    local url="$1"
    local rest authority path host port database

    [[ "$url" == jdbc:mysql://* ]] || maintenance_fail "DB_URL debe tener el formato jdbc:mysql://host:puerto/base_de_datos."
    rest="${url#jdbc:mysql://}"
    [[ "$rest" == */* ]] || maintenance_fail "DB_URL no incluye el nombre de la base de datos."

    authority="${rest%%/*}"
    path="${rest#*/}"
    database="${path%%\?*}"
    host="$authority"
    port="3306"

    if [[ "$authority" == *:* ]]; then
        host="${authority%:*}"
        port="${authority##*:}"
    fi

    [[ -n "$host" && "$port" =~ ^[0-9]+$ && -n "$database" ]] \
        || maintenance_fail "No se pudo interpretar el host, puerto o base de datos de DB_URL."
    [[ "$database" =~ ^[A-Za-z0-9_-]+$ ]] \
        || maintenance_fail "El nombre de la base de datos contiene caracteres no admitidos por este script."

    printf '%s\n%s\n%s\n' "$host" "$port" "$database"
}

write_mysql_defaults_file() {
    local output="$1" host="$2" port="$3" username="$4" password="$5"
    local escaped_username escaped_password

    [[ "$username" != *$'\n'* && "$username" != *$'\r'* ]] \
        || maintenance_fail "El usuario MySQL no puede contener saltos de línea."
    [[ "$password" != *$'\n'* && "$password" != *$'\r'* ]] \
        || maintenance_fail "La contraseña MySQL no puede contener saltos de línea."

    escaped_username="${username//\\/\\\\}"
    escaped_username="${escaped_username//\"/\\\"}"
    escaped_password="${password//\\/\\\\}"
    escaped_password="${escaped_password//\"/\\\"}"

    {
        printf '[client]\n'
        printf 'protocol=tcp\n'
        printf 'host=%s\n' "$host"
        printf 'port=%s\n' "$port"
        printf 'user="%s"\n' "$escaped_username"
        printf 'password="%s"\n' "$escaped_password"
    } > "$output"
    chmod 0600 "$output"
}

require_backup_remote() {
    require_env BACKUP_REMOTE
    [[ "$BACKUP_REMOTE" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*:.+ ]] \
        || maintenance_fail "BACKUP_REMOTE debe apuntar a una carpeta de rclone, por ejemplo remoto:bucket/medina."
    [[ "$BACKUP_REMOTE" != *".."* ]] \
        || maintenance_fail "BACKUP_REMOTE no puede contener segmentos '..'."
}

latest_backup_name() {
    local listing latest
    listing="$(rclone lsf --files-only "$BACKUP_REMOTE")" \
        || maintenance_fail "No se pudo consultar el destino de respaldos. Revisa la configuración de rclone."
    latest="$(printf '%s\n' "$listing" \
        | grep -E '^medina-db-[0-9]{8}T[0-9]{6}Z\.sql\.gz$' \
        | sort \
        | tail -n 1 || true)"
    [[ -n "$latest" ]] || maintenance_fail "No se encontró ningún respaldo con el formato esperado en BACKUP_REMOTE."
    printf '%s\n' "$latest"
}
