# Pruebas manuales de autenticación y permisos

Ejecuta esta matriz después de configurar la SPA, la API y los roles de Auth0 descritos en [auth0-setup.md](auth0-setup.md). Usa `http://127.0.0.1:3000` como base y no guardes tokens en capturas ni en archivos del repositorio.

| Caso | Solicitud | Resultado esperado |
|---|---|---|
| Sin credenciales | `GET /api/catalog` sin encabezado `Authorization` | `401 Unauthorized` |
| JWT malformado o caducado | `GET /api/catalog` con `Authorization: Bearer invalid.token` | `401 Unauthorized` |
| Usuario Consulta | `GET /api/catalog` con su access token | `200 OK` y catálogo JSON |
| Consulta intenta escribir | `POST /api/movies` con token Consulta | `403 Forbidden` |
| Administrador | `POST /api/movies` con token Administrador | `201 Created`; el elemento queda en MySQL |
| Recurso inexistente | `GET /api/movies/999999999` con token Consulta | `404 Not Found` |
| Asociación inexistente | `POST /api/seasons` con `tv_show_id` que no existe, token Administrador | `409 Conflict` |

Los tokens se obtienen con los botones de inicio/cierre de sesión de la web. Para verificar los casos HTTP se puede usar Postman o `curl`; configura allí el encabezado `Authorization: Bearer <access_token>` de forma temporal. La respuesta incluye un `requestId`; busca ese valor en Grafana/Loki para correlacionar la solicitud. El logger elimina `Authorization` y cookies de los logs.

Si no se ha configurado Auth0, los endpoints protegidos responden `503 AUTH_NOT_CONFIGURED`. Ese estado es deliberado: permite distinguir una configuración faltante de una credencial inválida.
