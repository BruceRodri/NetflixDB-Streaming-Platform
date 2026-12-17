import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { AppError, errorHandler } from '../api/errors.js';
import { createRoutes } from '../api/routes.js';

const fakeAuthenticate = (request, response, next) => {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return next(new AppError(401, 'missing_token', 'Falta el token de acceso.'));
  if (!['reader-test-token', 'admin-test-token'].includes(token)) {
    return next(new AppError(401, 'invalid_token', 'El token no es válido.'));
  }
  request.auth = { payload: { permissions: token === 'admin-test-token'
    ? ['catalog:read', 'catalog:write'] : ['catalog:read'] } };
  next();
};

test('REST routes return the expected HTTP statuses with injected test authentication', async (context) => {
  const service = {
    catalog: () => [{ id: 12, type: 'movie', title: 'REST demo' }],
    adminMovies: async (...args) => ({ items: [{ id: 8, title: 'Most recent' }], total: 21,
      page: Number(args[1]), pageSize: Number(args[2]), totalPages: 2 }),
    createMovie: async (body) => ({ id: 73, ...body }),
    movie: async () => { throw new AppError(404, 'NOT_FOUND', 'No se encontró la película.'); },
  };
  const app = express();
  app.use(express.json());
  app.use('/api', createRoutes(service, { authenticate: fakeAuthenticate }));
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(`${base}${path}`, options);

  const noToken = await request('/api/catalog');
  assert.equal(noToken.status, 401);

  const invalid = await request('/api/catalog', { headers: { authorization: 'Bearer invalid-test-token' } });
  assert.equal(invalid.status, 401);

  const readerCatalog = await request('/api/catalog', { headers: { authorization: 'Bearer reader-test-token' } });
  assert.equal(readerCatalog.status, 200);
  assert.equal((await readerCatalog.json())[0].title, 'REST demo');

  const adminPage = await request('/api/admin/movies?q=recent&page=2&pageSize=20', {
    headers: { authorization: 'Bearer admin-test-token' },
  });
  assert.equal(adminPage.status, 200);
  assert.deepEqual(await adminPage.json(), {
    items: [{ id: 8, title: 'Most recent' }], total: 21, page: 2, pageSize: 20, totalPages: 2,
  });

  const readerAdminPage = await request('/api/admin/movies', {
    headers: { authorization: 'Bearer reader-test-token' },
  });
  assert.equal(readerAdminPage.status, 403);

  const forbiddenWrite = await request('/api/movies', {
    method: 'POST', headers: { authorization: 'Bearer reader-test-token', 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Must be denied' }),
  });
  assert.equal(forbiddenWrite.status, 403);

  const created = await request('/api/movies', {
    method: 'POST', headers: { authorization: 'Bearer admin-test-token', 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'REST-created' }),
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).id, 73);

  const missing = await request('/api/movies/999999999', { headers: { authorization: 'Bearer reader-test-token' } });
  assert.equal(missing.status, 404);

  const malformed = await request('/api/movies', {
    method: 'POST', headers: { authorization: 'Bearer admin-test-token', 'content-type': 'application/json' },
    body: '{"title":',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, 'INVALID_JSON');
});
