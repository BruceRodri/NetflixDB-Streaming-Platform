import test from 'node:test';
import assert from 'node:assert/strict';
import { ContentService } from '../api/content.service.js';
import { ContentRepository } from '../api/content.repository.js';
import { AppError, errorHandler } from '../api/errors.js';
import { requireAuth, requirePermission } from '../api/auth.js';

function makeService(repository = {}) {
  const emitted = [];
  const events = { emit: (...event) => emitted.push(event) };
  return { service: new ContentService(repository, events), emitted };
}

test('rejects invalid titles and identifiers with a 400 validation error', async () => {
  const { service } = makeService();
  await assert.rejects(service.createMovie({ title: '   ' }), (error) =>
    error instanceof AppError && error.status === 400 && error.code === 'VALIDATION_ERROR');
  await assert.rejects(service.createMovie({ title: 'Demo', release_date: '2026-02-30' }), (error) =>
    error instanceof AppError && error.status === 400 && error.code === 'VALIDATION_ERROR');
  await assert.rejects(service.movie('not-an-id'), (error) =>
    error instanceof AppError && error.status === 400 && error.code === 'VALIDATION_ERROR');
});

test('returns 404 when a requested movie is absent', async () => {
  const { service } = makeService({ getMovie: async () => null });
  await assert.rejects(service.movie(404), (error) =>
    error instanceof AppError && error.status === 404 && error.code === 'NOT_FOUND');
});

test('publishes an observer event after creating a movie', async () => {
  const { service, emitted } = makeService({ createMovie: async (movie) => ({ id: 27, ...movie }) });
  const created = await service.createMovie({ title: 'Demo', runtime: '95' }, 'request-1');
  assert.equal(created.title, 'Demo');
  assert.equal(created.runtime, 95);
  assert.deepEqual(emitted, [['content.changed', {
    entity: 'movie', action: 'created', id: 27, requestId: 'request-1',
  }]]);
});

test('allows read permission and rejects write permission for a reader token', () => {
  const nextAllowed = [];
  requirePermission('catalog:read')({ auth: { payload: { permissions: ['catalog:read'] } } }, {}, (error) => nextAllowed.push(error));
  assert.deepEqual(nextAllowed, [undefined]);

  const denied = [];
  requirePermission('catalog:write')({ auth: { payload: { permissions: ['catalog:read'] } } }, {}, (error) => denied.push(error));
  assert.equal(denied[0].status, 403);
  assert.equal(denied[0].code, 'FORBIDDEN');
});

test('reports missing Auth0 configuration without attempting token validation', () => {
  const previousDomain = process.env.AUTH0_DOMAIN;
  const previousAudience = process.env.AUTH0_AUDIENCE;
  delete process.env.AUTH0_DOMAIN;
  delete process.env.AUTH0_AUDIENCE;
  let received;
  try {
    requireAuth({}, {}, (error) => { received = error; });
  } finally {
    if (previousDomain === undefined) delete process.env.AUTH0_DOMAIN;
    else process.env.AUTH0_DOMAIN = previousDomain;
    if (previousAudience === undefined) delete process.env.AUTH0_AUDIENCE;
    else process.env.AUTH0_AUDIENCE = previousAudience;
  }
  assert.equal(received.status, 503);
  assert.equal(received.code, 'AUTH_NOT_CONFIGURED');
});

test('maps API failures to safe 400, 401, 403, 404, 409, and 500 responses', () => {
  const cases = [
    [new AppError(400, 'VALIDATION_ERROR', 'Dato inválido.'), 400, 'VALIDATION_ERROR', 'Dato inválido.'],
    [new AppError(401, 'invalid_token', 'Token inválido.'), 401, 'invalid_token', 'Token inválido.'],
    [new AppError(403, 'FORBIDDEN', 'Sin permiso.'), 403, 'FORBIDDEN', 'Sin permiso.'],
    [new AppError(404, 'NOT_FOUND', 'No existe.'), 404, 'NOT_FOUND', 'No existe.'],
    [Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' }), 409, 'CONFLICT', 'Ya existe un registro con esos datos.'],
    [Object.assign(new Error('related row'), { code: 'ER_ROW_IS_REFERENCED_2' }), 409, 'RELATED_RECORDS', 'No se puede eliminar: existen registros relacionados.'],
    [Object.assign(new Error('missing parent'), { code: 'ER_NO_REFERENCED_ROW_2' }), 409, 'INVALID_RELATION', 'La relación indicada no existe.'],
    [Object.assign(new Error('check constraint'), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' }), 400, 'INVALID_DATA', 'Los datos no cumplen las restricciones de la base.'],
    [Object.assign(new Error('secret database connection'), { code: 'ECONNREFUSED' }), 500, 'INTERNAL_ERROR', 'Ocurrió un error interno.'],
  ];
  for (const [error, status, code, message] of cases) {
    const response = {
      headersSent: false,
      status(value) { this.statusCode = value; return this; },
      json(value) { this.payload = value; return this; },
    };
    errorHandler(error, { id: 'test-request', log: { error() {} } }, response, () => {});
    assert.equal(response.statusCode, status);
    assert.equal(response.payload.error.code, code);
    assert.equal(response.payload.error.message, message);
    assert.equal(JSON.stringify(response.payload).includes('secret database connection'), false);
  }
});

test('enforces bounded list limits', async () => {
  let receivedLimit;
  const { service } = makeService({ listCatalog: async (_query, limit) => { receivedLimit = limit; return []; } });
  await service.catalog('', '75');
  assert.equal(receivedLimit, 75);
  assert.throws(() => service.catalog('', '1000'), (error) => error.status === 400);
});

test('admin pagination enforces a maximum of 20 and validates the page number', async () => {
  let received;
  const { service } = makeService({ getMoviesPage: async (...args) => { received = args; return { items: [], total: 0 }; } });
  const page = await service.adminMovies('recent', '2', '20');
  assert.deepEqual(received, ['recent', 20, 20]);
  assert.deepEqual(page, { items: [], total: 0, page: 2, pageSize: 20, totalPages: 0 });
  await assert.rejects(service.adminMovies('', 1, 21), (error) => error.status === 400);
  await assert.rejects(service.adminMovies('', 0, 20), (error) => error.status === 400);
});

test('rolls back a series insert if its first season insert fails', async () => {
  const calls = [];
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    execute: async (sql) => {
      if (sql.includes('INSERT INTO tv_show')) { calls.push('insert-series'); return [{ insertId: 123 }]; }
      if (sql.includes('INSERT INTO season')) { calls.push('insert-season'); throw new Error('simulated database constraint'); }
      throw new Error('unexpected query');
    },
    commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'),
    release: () => calls.push('release'),
  };
  const repository = new ContentRepository({ getConnection: async () => connection });

  await assert.rejects(repository.createSerieWithFirstSeason(
    { title: 'Transactional demo' }, { title: 'Season 1', season_number: 1 },
  ), /simulated database constraint/);
  assert.deepEqual(calls, ['begin', 'insert-series', 'insert-season', 'rollback', 'release']);
});
