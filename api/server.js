import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { pool } from './database.js';
import { ContentRepository } from './content.repository.js';
import { ContentService } from './content.service.js';
import { domainEvents } from './events.js';
import { createRoutes } from './routes.js';
import { errorHandler } from './errors.js';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const loggerStreams = [{ stream: process.stdout }];
if (process.env.LOKI_ENABLED === 'true' && process.env.LOKI_HOST) {
  loggerStreams.push({ stream: pino.transport({
    target: 'pino-loki',
    options: {
      host: process.env.LOKI_HOST,
      labels: { service: 'netflixdb-api', environment: process.env.NODE_ENV ?? 'local' },
      batching: { interval: 2, maxBufferSize: 5000 },
    },
  }) });
}
const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token'],
}, pino.multistream(loggerStreams));
const here = path.dirname(fileURLToPath(import.meta.url));
const webDirectory = path.resolve(here, '../web/dist');

app.disable('x-powered-by');
const auth0Domain = process.env.AUTH0_DOMAIN;
const auth0Origin = auth0Domain
  ? `https://${auth0Domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}`
  : null;
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      connectSrc: ["'self'", ...(auth0Origin ? [auth0Origin] : [])],
      frameSrc: ["'self'", ...(auth0Origin ? [auth0Origin] : [])],
    },
  },
}));
app.use(pinoHttp({
  logger,
  genReqId(request, response) {
    const candidate = request.headers['x-request-id'];
    const id = typeof candidate === 'string' && /^[\w.-]{1,100}$/.test(candidate) ? candidate : randomUUID();
    response.setHeader('x-request-id', id);
    return id;
  },
  serializers: {
    req(request) { return { id: request.id, method: request.method, url: request.url }; },
    res(response) { return { statusCode: response.statusCode }; },
  },
}));
// SE REGISTRAN LAS SOLICITUDES ANTES DE ANALIZAR EL CUERPO PARA CAPTURAR TAMBIÉN EL JSON INVÁLIDO.
app.use(express.json({ limit: '1mb' }));

const repository = new ContentRepository(pool);
const contentService = new ContentService(repository, domainEvents);

domainEvents.on('content.changed', (event) => {
  logger.info({ event: 'content.changed', ...event }, 'content mutation');
});

app.get('/api/health', async (request, response, next) => {
  try {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: 'connected', requestId: request.id });
  } catch (error) {
    next(error);
  }
});
app.use('/api', createRoutes(contentService));
app.use(express.static(webDirectory));
app.use((request, response) => {
  response.status(404).json({ error: { code: 'NOT_FOUND', message: 'No existe esa ruta.', requestId: request.id } });
});
app.use(errorHandler);

try {
  await pool.query('SELECT 1');
  app.listen(port, () => logger.info({ port }, 'streaming platform API listening'));
} catch (error) {
  logger.fatal({ errorType: error.name, errorCode: error.code }, 'database connection failed at startup');
  process.exitCode = 1;
}
