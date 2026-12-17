# Base de datos NetflixDB

La copia importada es `netflixdb-mysql.sql`, compatible con MySQL 8. Se retiró únicamente el índice único `idx_tv_show_title` de `tv_show.title`: el conjunto contiene títulos de series repetidos y el script SQL Server del curso ya contempla esa corrección. Para aplicar el mismo cambio a una base creada desde el archivo MySQL original, ejecuta una vez `migrations/001_drop_tv_show_title_unique.sql`. Esta modificación no elimina la clave primaria ni las claves foráneas.

Para iniciar el contenedor: `docker compose up -d`. MySQL inicializa la base `netflixdb` y ejecuta el script solo al crear el volumen por primera vez. Puerto local: `33063`.
