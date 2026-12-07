#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib.sh"

require_backup_remote
require_command rclone
require_command gzip

BACKUP_NAME="$(latest_backup_name)"
maintenance_log "INFO" "Verificando el respaldo más reciente: $BACKUP_NAME"
rclone cat "${BACKUP_REMOTE%/}/$BACKUP_NAME" | gzip -t \
    || maintenance_fail "El respaldo más reciente no se puede leer o está dañado."
maintenance_log "INFO" "La verificación del respaldo terminó correctamente."
