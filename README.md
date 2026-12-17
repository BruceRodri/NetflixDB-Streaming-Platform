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
3. Ejecuta `npm install`.
4. Ejecuta `npm run dev` y abre `http://127.0.0.1:5173`.
5. Completa las variables de Auth0 en `.env` antes de iniciar sesión.

La guía de alta del cliente, la API, los permisos, los roles y Google/GitHub está en [docs/auth0-setup.md](docs/auth0-setup.md).
La matriz reproducible de respuestas HTTP está en [docs/auth-test-plan.md](docs/auth-test-plan.md).
Los resultados observados y los casos pendientes se registran en [docs/test-results.md](docs/test-results.md).

La API está disponible en `http://127.0.0.1:3000/api`. El contenedor publica MySQL en el puerto local `33063` para evitar conflictos con otros proyectos.

Ejecuta `npm test` para validar reglas, permisos y errores; `npm run test:integration` verifica el CRUD y las transacciones contra MySQL real (inicia Compose primero); `npm run build` comprueba la compilación web. Los detalles están en [docs/architecture.md](docs/architecture.md).
Con la API y Loki levantados, `npm run test:http` verifica que un JSON inválido reciba `400` y que tanto el error como la finalización lleguen a Loki.
`npm run db:summary` muestra los recuentos reales de las cuatro tablas y las claves foráneas para comprobar la importación.

Grafana queda en `http://127.0.0.1:3001` y Loki en `http://127.0.0.1:3100`. Grafana permite consulta local en modo Viewer; sus credenciales de administración se definen en `.env`. Las consultas LogQL están en [docs/observability.md](docs/observability.md).

El script `database/netflixdb-mysql.sql` es una copia de la versión del curso. Se quitó la restricción `UNIQUE` de `tv_show.title`, ya que el conjunto incluye títulos repetidos. El motivo y la conservación de las claves foráneas se documentan en `database/README.md`.

## Estado de implementación

La API separa rutas, servicios y repositorio de datos. Al configurar Auth0, la API valida el JWT y aplica `catalog:read` y `catalog:write` para separar consulta de administración. La operación para crear una serie junto con su primera temporada usa una transacción. Los cambios emiten eventos observados por el logger estructurado. Pasos, decisiones y límites actuales se describen en la guía de arquitectura.

La guía progresiva de capturas para el informe está en [docs/evidence-capture-checklist.md](docs/evidence-capture-checklist.md).
