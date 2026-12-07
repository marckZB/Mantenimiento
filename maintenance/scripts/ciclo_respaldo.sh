#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

"$SCRIPT_DIR/backup_bd.sh"
"$SCRIPT_DIR/verificar_backup.sh"
"$SCRIPT_DIR/limpiar_respaldos.sh"
