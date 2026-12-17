# Lista de capturas para el informe

Guarda las imágenes en una carpeta local `evidencias/` con estos nombres. Toma cada captura cuando la pantalla se muestre durante el desarrollo; evita incluir contraseñas, tokens o el archivo `.env`.

| N.º | Nombre sugerido | Qué debe verse |
|---:|---|---|
| 01 | `01-mysql-en-ejecucion.png` | Docker Desktop con `netflixdb-mysql` activo y el puerto local `33063`. |
| 02 | `02-esquema-y-datos.png` | Ejecuta `npm run db:summary` y captura en pantalla los recuentos de movie, tv_show, season y view_summary, y las 3 claves foráneas. |
| 03 | `03-interfaz-inicial.png` | Página inicial cargada localmente en Brave. |
| 04 | `04-arquitectura-proyecto.png` | Estructura de carpetas, rutas, servicios y repositorio. |
| 05 | `05-inicio-catalogo.png` | Página principal con catálogo cargado después de iniciar sesión. |
| 06 | `06-busqueda-filtros.png` | Búsqueda por título y filtro de películas/series. |
| 07 | `07-detalle-temporadas.png` | Detalle de serie y temporadas asociadas. |
| 08 | `08-estadisticas.png` | Sección de más vistos obtenida de view_summary. |
| 09 | `09-crud-peliculas.png` | Crear, consultar, editar y eliminar una película. |
| 10 | `10-crud-series.png` | Crear, consultar, editar y eliminar una serie. |
| 11 | `11-crud-temporadas.png` | Crear, consultar, editar y eliminar una temporada vinculada. |
| 12 | `12-transaccion-commit.png` | Serie y primera temporada creadas juntas y visibles en la base. |
| 13 | `13-transaccion-rollback.png` | Fallo inducido, rollback y ausencia de la serie parcial. |
| 14 | `14-auth-consulta.png` | Sesión válida con permisos de consulta. |
| 15 | `15-auth-admin.png` | Sesión válida con permisos de administración. |
| 16 | `16-auth-401-403.png` | Respuesta 401 sin token/inválido y 403 sin permiso suficiente. |
| 17 | `17-grafana-loki.png` | Tablero provisionado de Grafana abierto en `http://127.0.0.1:3001/d/netflixdb-api-logs/netflixdb-observabilidad`, con registros de solicitudes y errores consultables. |
| 18 | `18-pruebas-resultados.png` | Resultados de `npm test` (9 pruebas unitarias/de rutas REST), `npm run test:integration` (4 de integración) y `npm run test:http` (HTTP 400 visible en Loki). |
| 19 | `19-repositorio-publico.png` | Repositorio público con README, código y scripts, sin secretos. |

El asistente irá indicando las capturas al llegar a cada estado verificable. Las imágenes no se guardan automáticamente: confirma que cada archivo exista en `evidencias/` antes de incorporarlo al informe.
