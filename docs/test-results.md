# Resultados técnicos verificados

Ejecución local del proyecto en diciembre de 2026. Separa las pruebas automatizadas de las demostraciones que requieren una cuenta Auth0.

## Ambiente

| Verificación | Resultado observado |
|---|---|
| MySQL 8.4 | Conectado por `127.0.0.1:33063`; `/api/health` responde `200` con `database: connected`. |
| Importación NetflixDB | `movie`: 12,226; `tv_show`: 4,875; `season`: 8,900; `view_summary`: 38,785. |
| Relaciones | 3 claves foráneas registradas en la base. |
| Loki | `/ready` responde `200`; la consulta `{service="netflixdb-api"}` devuelve registros generados por la API. |
| Grafana | El origen NetflixDB Loki y el tablero provisionado cargan; el tablero muestra registros HTTP con estado, hora y `requestId`. |
| Interfaz | `npm run build` concluye sin errores. |
| Error HTTP y observabilidad | `npm run test:http` recibió `400 INVALID_JSON` y localizó en Loki los registros de error y finalización con el mismo `requestId`. |

## Pruebas automatizadas

`npm test`: **9 aprobadas, 0 fallidas**.

| Caso | Resultado |
|---|---|
| Validación de título e identificador | Aprobado; produce error 400 para entradas inválidas. |
| Película inexistente | Aprobado; produce 404. |
| Evento Observer al crear película | Aprobado; registra entidad, acción, ID y `requestId`. |
| Permiso Consulta y denegación de escritura | Aprobado; lectura permitida y escritura rechazada con 403. |
| Rutas REST y códigos HTTP | Aprobado con autenticación de prueba inyectada: `401` sin token/malformado, `200` lectura, `403` escritura por lector, `201` alta por administrador, `404` inexistente y `400` JSON inválido. No sustituye la validación real de JWT de Auth0. |
| Auth0 no configurado | Aprobado; middleware devuelve `503 AUTH_NOT_CONFIGURED` sin intentar validar JWT. |
| Respuestas controladas 400/401/403/404/409/500 | Aprobado con dobles de respuesta HTTP; errores 500 no revelan el mensaje interno. |
| Límites de consulta | Aprobado; acepta límites dentro del rango y rechaza valores fuera de él. |
| Rollback ante fallo del segundo insert | Aprobado mediante doble de conexión; verifica orden begin/rollback/release. |

`npm run test:integration`: **4 aprobadas, 0 fallidas**, conectado a MySQL real.

| Caso | Resultado |
|---|---|
| CRUD de películas | Aprobado; creación, consulta, edición y eliminación verificadas en MySQL. |
| CRUD de series y temporadas | Aprobado; las temporadas conservan la relación con la serie; la base impide eliminar la serie mientras conserve una temporada. |
| Commit de serie y primera temporada | Aprobado; ambos registros aparecen persistidos después de la transacción. |
| Rollback de serie y primera temporada | Aprobado; un fallo `NOT NULL` en la temporada revierte la serie insertada y una consulta posterior no encuentra el registro parcial. |

`npm run test:http`: **aprobado** contra la API y Loki activos; genera un `requestId` único, comprueba el `400 INVALID_JSON` y espera hasta encontrar ambos registros correspondientes en Loki.

## Pendiente de Auth0

Todavía no se ha creado el tenant del estudiante. Por esa razón, los endpoints protegidos responden `503 AUTH_NOT_CONFIGURED` hasta completar su configuración. Aún no se han demostrado mediante un proveedor real:

- inicio y cierre de sesión OAuth 2.0 / OpenID Connect;
- aceptación de un JWT válido y rechazo real de un token inválido o expirado;
- permisos efectivos de los roles Consulta y Administrador en solicitudes HTTP;
- CRUD desde la interfaz con dichos roles;
- logs de inicio de sesión y accesos denegados emitidos durante esas sesiones.

La matriz de pasos y resultados esperados está en [auth-test-plan.md](auth-test-plan.md). No se deben reportar como ejecutados hasta completar Auth0 y guardar sus evidencias.
