# Plataforma de catálogo NetflixDB

Aplicación académica para consultar y administrar películas, series y temporadas de NetflixDB.

Repositorio público: [github.com/BruceRodri/NetflixDB-Streaming-Platform](https://github.com/BruceRodri/NetflixDB-Streaming-Platform).

## Tecnologías

- MySQL 8.4 en Docker para la base de datos.
- Node.js 24, Express 5 y `mysql2` para la API.
- Vite y Auth0 SPA SDK para la interfaz y el inicio de sesión.
- Pino para logs JSON con identificador de solicitud, enviados a Loki y consultables en Grafana.

## Preparación local

1. Copia `.env.example` a `.env` y establece una contraseña segura para `MYSQL_ROOT_PASSWORD` y `DB_PASSWORD`.
2. Ejecuta `docker compose up -d` para iniciar MySQL, importar NetflixDB y crear el usuario limitado de la aplicación al crear el volumen.
3. Ejecuta `npm ci` para instalar las dependencias fijadas en `package-lock.json`.
4. Ejecuta `npm run dev` y abre `http://127.0.0.1:5173`.
5. Completa las variables de Auth0 en `.env` antes de iniciar sesión.

La API está disponible en `http://127.0.0.1:3000/api`. El contenedor publica MySQL en el puerto local `33063` para evitar conflictos con otros proyectos.

En los formularios, las fechas se escriben y se muestran como `DD-MM-YYYY` (por ejemplo, `05-09-2024`). La API valida días reales, acepta también fechas ISO para clientes existentes y guarda el valor normalizado como `YYYY-MM-DD` en MySQL.

La sección de administración pagina películas, series y temporadas en bloques de hasta 20 registros. Permite buscar por título y ordena por fecha de modificación descendente para mostrar primero lo recién agregado o editado. La paginación se aplica en la API y en MySQL; las búsquedas devuelven el total de coincidencias y sus páginas.

Ejecuta `npm test` para validar reglas, permisos y errores; `npm run test:integration` verifica el CRUD y las transacciones contra MySQL real (inicia Compose primero); `npm run build` comprueba la compilación web.
Con la API y Loki levantados, `npm run test:http` verifica que un JSON inválido reciba `400` y que tanto el error como la finalización lleguen a Loki.
`npm run db:summary` muestra los recuentos reales de las cuatro tablas y las claves foráneas para comprobar la importación.

Grafana queda en `http://127.0.0.1:3001` y Loki en `http://127.0.0.1:3100`. El tablero de observabilidad se configura automáticamente al iniciar Compose; las credenciales locales de administración de Grafana se definen en `.env`.

El script `database/netflixdb-mysql.sql` inicializa la base y conserva las claves foráneas del conjunto de datos del curso.

## Estado de implementación

La API separa rutas, servicios y repositorio de datos. Al configurar Auth0, la API valida el JWT y aplica `catalog:read` y `catalog:write` para separar consulta de administración. La operación para crear una serie junto con su primera temporada usa una transacción. Los cambios emiten eventos observados por el logger estructurado.
