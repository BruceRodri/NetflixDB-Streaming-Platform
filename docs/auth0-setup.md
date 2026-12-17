# Configuración de Auth0

La aplicación usa Auth0 Universal Login mediante Authorization Code con PKCE. El navegador conserva el token de acceso solo en memoria y la API valida su firma, emisor y audiencia.

## 1. Crear la aplicación web

En Auth0 Dashboard, crea una aplicación de tipo **Single Page Application**. Para trabajar con la interfaz compilada (puerto 3000) y con Vite en desarrollo (puerto 5173), agrega ambas direcciones en sus URLs locales:

- Allowed Callback URLs: `http://127.0.0.1:3000, http://127.0.0.1:5173`
- Allowed Logout URLs: `http://127.0.0.1:3000, http://127.0.0.1:5173`
- Allowed Web Origins: `http://127.0.0.1:3000, http://127.0.0.1:5173`

Guarda el **Domain** y el **Client ID**. No copies el Client Secret al frontend ni al repositorio.

## 2. Crear la API

En **Applications → APIs**, crea una API con un identificador, por ejemplo `https://netflixdb-api`, y firma JWT con **RS256**. Declara estos permisos:

- `catalog:read`
- `catalog:write`

En la configuración de la API activa **Enable RBAC** y **Add Permissions in the Access Token**. Auth0 incluye los permisos efectivos en el access token cuando estas opciones están habilitadas.

## 3. Definir roles y proveedor externo

Crea el rol `Consulta` con `catalog:read` y el rol `Administrador` con `catalog:read` y `catalog:write`. Asigna los roles a los usuarios de prueba.

En **Authentication → Social**, habilita Google o GitHub y activa esa conexión para la aplicación SPA. Auth0 Universal Login realiza la redirección al proveedor social y regresa a la aplicación; sigue la configuración de credenciales que presente tu tenant.

## 4. Guardar la configuración local

En `.env`, establece los valores del tenant y de la API. Las tres variables `VITE_...` son configuración pública del cliente; las variables `AUTH0_...` las usa la API:

```dotenv
AUTH0_DOMAIN=tu-tenant.us.auth0.com
AUTH0_AUDIENCE=https://netflixdb-api
VITE_AUTH0_DOMAIN=tu-tenant.us.auth0.com
VITE_AUTH0_CLIENT_ID=client-id-de-la-aplicacion
VITE_AUTH0_AUDIENCE=https://netflixdb-api
```

Al modificar `VITE_...`, ejecuta `npm run build` para incluir la configuración pública en la interfaz. Después, reinicia `npm run start` si trabajas en `http://127.0.0.1:3000`; con `npm run dev`, Vite toma los cambios al reiniciarse. El token del rol Consulta permite leer; el rol Administrador también permite cambios. La API rechaza tokens inválidos o expirados y responde `403` cuando el token válido no contiene el permiso requerido.

## Referencias

- [Auth0 Universal Login y conexiones sociales](https://dev.auth0.com/docs/universal-login)
- [Habilitar RBAC y permisos en access tokens](https://auth0.com/blog/auth0-authorization-guide-scopes-roles-client-grants/)
- [Auth0 SPA SDK y Allowed Web Origins](https://support.auth0.com/center/s/article/What-is-the-difference-between-Allowed-Origins-CORS-and-Allowed-Web-Origins)
