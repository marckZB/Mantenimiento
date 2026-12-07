# Mantenimiento automatizado

Estos scripts preparan un respaldo comprimido de MySQL, verifican que el archivo remoto se pueda leer, permiten simular la eliminación de copias antiguas y restauran una copia únicamente en una base de prueba vacía.

## Antes de usarlo

- El repositorio no incluye credenciales. Configúralas como variables privadas en Render.
- El Cron Job de Render no conserva sus archivos locales al finalizar. `BACKUP_REMOTE` debe apuntar a un almacenamiento remoto duradero configurado en rclone. Sin ese destino, el script de respaldo se detiene.
- El proveedor de almacenamiento remoto aún debe elegirse y configurarse. No agregues credenciales ni archivos de configuración con secretos al repositorio.
- El respaldo puede contener información personal. Usa un destino privado y cifrado (por ejemplo, una capa `crypt` de rclone) antes de enviar datos reales.
- El `Dockerfile` de la tienda inicia Spring Boot. Para las tareas de mantenimiento, selecciona `Dockerfile.maintenance` al crear el Cron Job.
- Render programa los Cron Jobs usando UTC. Para ejecutarlo a las 2:00 a. m. en Colombia o Perú, utiliza `0 7 * * *`.
- Los Cron Jobs son servicios aparte y pueden generar cargos. Revisa el costo en Render antes de crearlos.

## Variables necesarias en Render

Para el ciclo de respaldo, configura:

- `DB_URL`: URL JDBC de MySQL que ya utiliza la aplicación.
- `DB_USERNAME`: usuario de MySQL.
- `DB_PASSWORD`: contraseña de MySQL.
- `BACKUP_REMOTE`: destino rclone, con formato `nombre-remoto:ruta/carpeta`.
- Variables privadas `RCLONE_CONFIG_<NOMBRE_REMOTO>_*` requeridas por el proveedor elegido. Consulta la documentación de rclone para el backend seleccionado.
- `RETENTION_DAYS`: opcional; por defecto conserva siete días y no acepta menos de siete.
- `CLEANUP_DRY_RUN`: opcional; por defecto `true`, por lo que la limpieza solo simula el borrado.

No guardes estos valores en este archivo ni en GitHub.

## Tareas

### Ciclo diario de respaldo

Configura el comando del Cron Job como:

```text
/opt/medina-maintenance/scripts/ciclo_respaldo.sh
```

Programa el Cron Job para la hora deseada. El ciclo crea el `.sql.gz`, lo envía al destino remoto, comprueba que se pueda descomprimir y simula la limpieza de copias antiguas. Los mensajes se escriben en la salida del proceso y se consultan en los registros de ejecución del Cron Job.

La limpieza queda en modo de simulación por seguridad. Primero revisa en los registros cuáles archivos propone eliminar. Para activar borrados reales, configura `CLEANUP_DRY_RUN=false` y `CLEANUP_CONFIRM=YES` solo después de comprobar el destino y la política de retención.

### Prueba de restauración

La restauración no forma parte del ciclo automático. Configura estas variables solo para una ejecución manual:

- `RESTORE_DB_URL`: URL JDBC de una base de prueba vacía, distinta de la principal y con nombre terminado en `_test`, `_testing` o `_prueba`.
- `RESTORE_DB_USERNAME` y `RESTORE_DB_PASSWORD`: credenciales de esa base de prueba.
- `CONFIRM_TEST_RESTORE=YES`: confirmación explícita requerida por el script.

Ejecuta `/opt/medina-maintenance/scripts/restaurar_prueba.sh` desde el Cron Job en una ejecución manual. El script se niega a restaurar sobre la base principal o sobre una base de prueba que ya tenga tablas. Protege el respaldo descargado, ya que puede contener datos personales.

### Comprobación de conexión con MySQL

El script `/opt/medina-maintenance/scripts/verificar_conexion_bd.sh` reutiliza `DB_URL`, `DB_USERNAME` y `DB_PASSWORD` y ejecuta `SELECT 1`. Si la conexión y la consulta funcionan, registra un mensaje de éxito sin mostrar credenciales ni datos de las tablas.

Para ejecutarlo semanalmente como una tarea separada, configura un Cron Job en Render con `Dockerfile.maintenance` y establece este comando:

```text
/opt/medina-maintenance/scripts/verificar_conexion_bd.sh
```

Un Cron Job adicional puede generar un cargo adicional en Render. Si se reutiliza el ciclo diario de respaldos en vez de crear otro servicio, la comprobación ocurrirá diariamente y la frecuencia de la tabla debe reflejarlo.

## Scripts incluidos

- `backup_bd.sh`: crea, comprime y carga una copia de la base MySQL.
- `verificar_backup.sh`: comprueba el respaldo remoto más reciente con `gzip -t`.
- `limpiar_respaldos.sh`: elimina solo archivos que coincidan con el nombre de respaldo y superen la retención; funciona en simulación por defecto.
- `restaurar_prueba.sh`: restaura una copia en una base de prueba vacía, con confirmación explícita.
- `verificar_conexion_bd.sh`: comprueba la conexión con MySQL mediante `SELECT 1`.
- `ciclo_respaldo.sh`: ejecuta respaldo, verificación y simulación de limpieza en orden.
