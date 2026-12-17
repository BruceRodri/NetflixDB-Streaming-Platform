# Observabilidad con Grafana y Loki

Los registros estructurados de Express se envían a Loki con la etiqueta `service="netflixdb-api"`. Grafana obtiene los datos del origen `NetflixDB Loki`, provisionado por Compose. El tablero **NetflixDB · Observabilidad** ya está provisionado y abre directamente en `http://127.0.0.1:3001/d/netflixdb-api-logs/netflixdb-observabilidad`.

## Consultar los registros

1. Abre `http://127.0.0.1:3001`.
2. En Grafana, entra en **Explore** y selecciona **NetflixDB Loki**.
3. En el editor LogQL, consulta todas las solicitudes con:

   ```logql
   {service="netflixdb-api"}
   ```

4. Para ver fallos HTTP y errores:

   ```logql
   {service="netflixdb-api"} | json | statusCode >= 400
   ```

5. Para buscar cambios de catálogo registrados por el Observer:

   ```logql
   {service="netflixdb-api"} | json | event="content.changed"
   ```

6. Para buscar un identificador de solicitud, agrega una expresión de texto, por ejemplo:

   ```logql
   {service="netflixdb-api"} |= "requestId"
   ```

La API genera registros de inicio, solicitudes, fallos de autenticación/autorización, errores HTTP y eventos de cambios. Loki usa almacenamiento local y retención de siete días. Los puertos de MySQL, Loki y Grafana están enlazados a `127.0.0.1`.
