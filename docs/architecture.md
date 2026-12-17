# Arquitectura y decisiones de diseño

## Componentes

```mermaid
flowchart LR
  Browser[Interfaz Vite / Auth0 SPA SDK] -->|Bearer JWT| Routes[Express: rutas y autorización]
  Routes --> Service[ContentService: validación y negocio]
  Service --> Repository[ContentRepository: SQL parametrizado]
  Repository --> MySQL[(NetflixDB / MySQL 8.4)]
  Service -->|content.changed| Observer[EventEmitter Observer]
  Routes -->|solicitudes, estados, duración| Logger[Pino JSON]
  Observer -->|auditoría de cambios| Logger
  Logger -->|Pino Loki transport| Loki[(Loki)]
  Grafana[Grafana Explore] --> Loki
  Routes -. valida firma, issuer y audience .-> Auth0[Auth0 / OAuth 2.0 + OIDC]
```

## Principios SOLID

- **Responsabilidad única (SRP):** `api/routes.js` interpreta HTTP y aplica middleware; `api/content.service.js` valida entradas y coordina reglas de negocio; `api/content.repository.js` contiene consultas SQL y persistencia; `api/auth.js` protege solicitudes y verifica permisos. Los cambios de una capa no obligan a mezclar HTTP, reglas y SQL en una sola función.
- **Inversión de dependencias (DIP):** `ContentService` recibe `repository` y `events` por el constructor. No instancia el pool MySQL ni un logger concreto, por lo que se pueden sustituir por dobles en pruebas o adaptadores distintos.

## Patrón Observer

Cuando una operación crea, modifica o elimina un contenido, `ContentService` emite `content.changed` por el canal `domainEvents`. En `api/server.js`, el observador registra el evento con entidad, acción, ID y `requestId`. La regla de negocio no necesita conocer la herramienta de observabilidad, y los eventos del dominio quedan correlacionados con la solicitud.

## Transacción

`ContentRepository.createSerieWithFirstSeason` obtiene una conexión dedicada, ejecuta `beginTransaction`, inserta la serie y su primera temporada, confirma con `commit` y libera la conexión. Cualquier excepción antes de confirmar llama a `rollback` y se vuelve a propagar. Las pruebas de integración comprueban tanto el commit como que un error de clave `NOT NULL` durante el segundo insert no deje la serie parcial.

## Decisión de esquema

Se eligió MySQL 8.4, una de las versiones permitidas por la actividad. La copia local elimina solamente la unicidad de `tv_show.title`, porque hay títulos de serie repetidos en los datos entregados. La migración [001_drop_tv_show_title_unique.sql](../database/migrations/001_drop_tv_show_title_unique.sql) aplica el mismo cambio a una base importada desde el SQL MySQL original. Las claves foráneas permanecen activas y las pruebas confirman el rechazo al eliminar una serie que conserva una temporada relacionada. La explicación y las instrucciones de inicialización están en [database/README.md](../database/README.md).

## Pruebas automatizadas

- `npm test`: validaciones, límites, permisos, observador, respuestas HTTP y rutas REST con un autenticador de prueba inyectado. La validación JWT real se confirma después de configurar Auth0.
- `npm run test:integration`: pruebas que escriben filas temporales en MySQL real para los tres CRUD, integridad referencial, commit y rollback. Antes de ejecutarlas, inicia Compose y configura `.env`.
- `npm run test:http`: envía JSON mal formado a la API y confirma que la respuesta 400 y sus registros correlacionados aparecen en Loki; requiere que API, Loki y `.env` estén activos.
- `npm run build`: verifica la compilación de la interfaz.
