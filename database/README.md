# Base de datos NetflixDB

Se utiliza el script `netflixdb-mysql.sql` proporcionado para MySQL 8. Se retiró únicamente la restricción `UNIQUE` sobre `tv_show.title`: el conjunto de datos contiene títulos de series repetidos y el script SQL Server del curso ya contempla esa corrección. Se mantienen la clave primaria y las claves foráneas.

Para iniciar el contenedor: `docker compose up -d`. MySQL inicializa la base `netflixdb` y ejecuta el script solo al crear el volumen por primera vez. Puerto local: `33063`.
