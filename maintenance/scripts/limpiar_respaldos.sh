#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib.sh"

require_backup_remote
require_command rclone

RETENTION_DAYS="${RETENTION_DAYS:-7}"
CLEANUP_DRY_RUN="${CLEANUP_DRY_RUN:-true}"
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ && "$RETENTION_DAYS" -ge 7 ]] \
    || maintenance_fail "RETENTION_DAYS debe ser un número de 7 o más días."
[[ "$CLEANUP_DRY_RUN" == "true" || "$CLEANUP_DRY_RUN" == "false" ]] \
    || maintenance_fail "CLEANUP_DRY_RUN solo puede ser true o false."

if [[ "$CLEANUP_DRY_RUN" == "false" && "${CLEANUP_CONFIRM:-}" != "YES" ]]; then
    maintenance_fail "Para borrar copias, configura CLEANUP_CONFIRM=YES además de CLEANUP_DRY_RUN=false."
fi

maintenance_log "INFO" "Revisando respaldos con más de $RETENTION_DAYS días en el destino configurado."
if [[ "$CLEANUP_DRY_RUN" == "true" ]]; then
    rclone --dry-run --min-age "${RETENTION_DAYS}d" \
        --include 'medina-db-*.sql.gz' delete "$BACKUP_REMOTE"
    maintenance_log "INFO" "Simulación terminada; no se borraron archivos."
else
    rclone --min-age "${RETENTION_DAYS}d" \
        --include 'medina-db-*.sql.gz' delete "$BACKUP_REMOTE"
    maintenance_log "INFO" "Limpieza de respaldos antiguos terminada."
fi
