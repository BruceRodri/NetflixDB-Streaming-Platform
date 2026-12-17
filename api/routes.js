import { Router } from 'express';
import { requireAuth, requirePermission } from './auth.js';
import { AppError } from './errors.js';

function searchText(value) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 100) throw new AppError(400, 'VALIDATION_ERROR', 'La búsqueda admite hasta 100 caracteres.');
  return value.trim();
}

export function createRoutes(service, { authenticate = requireAuth, authorize = requirePermission } = {}) {
  const router = Router();
  const read = [authenticate, authorize('catalog:read')];
  const write = [authenticate, authorize('catalog:write')];
  router.get('/catalog', ...read, async (req, res) => res.json(await service.catalog(searchText(req.query.q), req.query.limit)));
  router.get('/stats/top', ...read, async (req, res) => res.json(await service.topViewed(req.query.limit)));

  router.get('/admin/movies', ...write, async (req, res) => res.json(await service.adminMovies(
    searchText(req.query.q), req.query.page, req.query.pageSize)));
  router.get('/admin/series', ...write, async (req, res) => res.json(await service.adminSeries(
    searchText(req.query.q), req.query.page, req.query.pageSize)));
  router.get('/admin/seasons', ...write, async (req, res) => res.json(await service.adminSeasons(
    searchText(req.query.q), req.query.page, req.query.pageSize)));

  router.get('/movies', ...read, async (req, res) => res.json(await service.movies(searchText(req.query.q), req.query.limit)));
  router.get('/movies/:id', ...read, async (req, res) => res.json(await service.movie(req.params.id)));
  router.post('/movies', ...write, async (req, res) => res.status(201).json(await service.createMovie(req.body, req.id)));
  router.put('/movies/:id', ...write, async (req, res) => res.json(await service.updateMovie(req.params.id, req.body, req.id)));
  router.delete('/movies/:id', ...write, async (req, res) => { await service.deleteMovie(req.params.id, req.id); res.status(204).end(); });

  router.get('/series', ...read, async (req, res) => res.json(await service.series(searchText(req.query.q), req.query.limit)));
  router.get('/series/:id/seasons', ...read, async (req, res) => res.json(await service.seasons(req.params.id)));
  router.get('/series/:id', ...read, async (req, res) => res.json(await service.serie(req.params.id)));
  router.post('/series', ...write, async (req, res) => res.status(201).json(await service.createSerie(req.body, req.id)));
  router.post('/series/with-first-season', ...write, async (req, res) => res.status(201).json(await service.createSerieWithFirstSeason(req.body, req.id)));
  router.put('/series/:id', ...write, async (req, res) => res.json(await service.updateSerie(req.params.id, req.body, req.id)));
  router.delete('/series/:id', ...write, async (req, res) => { await service.deleteSerie(req.params.id, req.id); res.status(204).end(); });

  router.get('/seasons', ...read, async (req, res) => res.json(await service.allSeasons(searchText(req.query.q), req.query.limit)));
  router.get('/seasons/:id', ...read, async (req, res) => res.json(await service.season(req.params.id)));
  router.post('/seasons', ...write, async (req, res) => res.status(201).json(await service.createSeason(req.body, req.id)));
  router.put('/seasons/:id', ...write, async (req, res) => res.json(await service.updateSeason(req.params.id, req.body, req.id)));
  router.delete('/seasons/:id', ...write, async (req, res) => { await service.deleteSeason(req.params.id, req.id); res.status(204).end(); });

  return router;
}
